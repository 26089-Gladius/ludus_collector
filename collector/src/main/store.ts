import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'

export interface SessionInfo {
  id: string
  team_number: number
  opmode: string | null
  challenge: string | null
  started_at: string
  ended_at: string | null
  frame_count: number
  uploaded: number
  register_msg: string
}

export interface FrameRow {
  id: number
  session_id: string
  seq: number
  ts_ms: number
  data: Buffer
}

let db: Database.Database

export function initStore(): void {
  const dbPath = path.join(app.getPath('userData'), 'ludus-collector.db')
  db = new Database(dbPath)

  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS config (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id           TEXT PRIMARY KEY,
      team_number  INTEGER NOT NULL,
      opmode       TEXT,
      started_at   TEXT NOT NULL,
      ended_at     TEXT,
      frame_count  INTEGER DEFAULT 0,
      uploaded     INTEGER DEFAULT 0,
      register_msg TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS frames (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      seq        INTEGER NOT NULL,
      ts_ms      INTEGER NOT NULL,
      data       BLOB NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_frames_session ON frames(session_id, seq);

    CREATE TABLE IF NOT EXISTS log_entries (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      type       TEXT NOT NULL,
      ts         INTEGER NOT NULL,
      text       TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_log_entries_session ON log_entries(session_id);
  `)

  // Migration: add challenge column (idempotent)
  try {
    db.exec('ALTER TABLE sessions ADD COLUMN challenge TEXT')
  } catch {
    // Column already exists
  }
}

export function getConfig(key: string): string | undefined {
  const row = db.prepare('SELECT value FROM config WHERE key = ?').get(key) as
    | { value: string }
    | undefined
  return row?.value
}

export function setConfig(key: string, value: string): void {
  db.prepare(
    'INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value)
}

export function createSession(
  id: string,
  teamNumber: number,
  opmode: string | null,
  challenge: string | null,
  registerMsg: string
): void {
  db.prepare(
    'INSERT INTO sessions (id, team_number, opmode, challenge, started_at, register_msg) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, teamNumber, opmode, challenge, new Date().toISOString(), registerMsg)
}

const appendFrameStmt = (): Database.Statement =>
  db.prepare(
    'INSERT INTO frames (session_id, seq, ts_ms, data) VALUES (?, ?, ?, ?)'
  )
const incrementFrameCountStmt = (): Database.Statement =>
  db.prepare('UPDATE sessions SET frame_count = frame_count + 1 WHERE id = ?')

export function appendFrame(
  sessionId: string,
  seq: number,
  tsMs: number,
  data: Buffer
): void {
  appendFrameStmt().run(sessionId, seq, tsMs, data)
  incrementFrameCountStmt().run(sessionId)
}

export function endSession(sessionId: string): void {
  db.prepare('UPDATE sessions SET ended_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    sessionId
  )
}

export function listSessions(): SessionInfo[] {
  return db
    .prepare('SELECT * FROM sessions ORDER BY started_at DESC')
    .all() as SessionInfo[]
}

export function deleteSession(sessionId: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId)
}

export function getSessionFrames(
  sessionId: string
): { seq: number; ts_ms: number; data: Buffer }[] {
  return db
    .prepare(
      'SELECT seq, ts_ms, data FROM frames WHERE session_id = ? ORDER BY seq'
    )
    .all(sessionId) as { seq: number; ts_ms: number; data: Buffer }[]
}

export function iterateSessionFrames(
  sessionId: string
): IterableIterator<{ seq: number; ts_ms: number; data: Buffer }> {
  return db
    .prepare(
      'SELECT seq, ts_ms, data FROM frames WHERE session_id = ? ORDER BY seq'
    )
    .iterate(sessionId) as IterableIterator<{
    seq: number
    ts_ms: number
    data: Buffer
  }>
}

export function markUploaded(sessionId: string): void {
  db.prepare('UPDATE sessions SET uploaded = 1 WHERE id = ?').run(sessionId)
}

export function appendLogEntry(
  sessionId: string,
  type: string,
  ts: number,
  text: string
): void {
  db.prepare(
    'INSERT INTO log_entries (session_id, type, ts, text) VALUES (?, ?, ?, ?)'
  ).run(sessionId, type, ts, text)
}

export function getSessionLogs(
  sessionId: string
): { type: string; ts: number; text: string }[] {
  return db
    .prepare(
      'SELECT type, ts, text FROM log_entries WHERE session_id = ? ORDER BY id'
    )
    .all(sessionId) as { type: string; ts: number; text: string }[]
}
