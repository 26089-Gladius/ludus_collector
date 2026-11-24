import { app, dialog, shell } from 'electron'
import type { BrowserWindow } from 'electron'
import { decode } from '@msgpack/msgpack'
import fs from 'fs'
import path from 'path'
import * as store from './store'

export interface ExportResult {
  success: boolean
  canceled?: boolean
  path?: string
  error?: string
}

/** JSON-shape of one decoded frame as written to the export file. */
interface ExportedFrame {
  seq: number
  ts_ms: number
  tick?: number
  channels?: Record<string, number[]>
  events?: unknown[]
  segments?: unknown[]
  /** Base64 msgpack, written only when the frame could not be decoded. */
  raw?: string
}

/** Strip the robot's API key out of the stored register message. */
function sanitizeRegister(registerMsg: string): unknown {
  try {
    const parsed = JSON.parse(registerMsg) as Record<string, unknown>
    delete parsed.api_key
    return parsed
  } catch {
    return null
  }
}

function suggestedFileName(sessionId: string): string {
  // Session ids are already date-opmode-nnnn, but keep the name filesystem-safe.
  return `${sessionId.replace(/[^A-Za-z0-9._-]/g, '_')}.ludus.json`
}

/** Carries the first stream error so a write can fail fast on it. */
interface StreamState {
  error: Error | null
}

/** Write `chunk`, waiting for the stream to drain when its buffer is full. */
function write(
  stream: fs.WriteStream,
  state: StreamState,
  chunk: string
): Promise<void> {
  if (state.error) return Promise.reject(state.error)
  if (stream.write(chunk)) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const done = (err?: Error): void => {
      stream.off('drain', onDrain)
      stream.off('error', onError)
      if (err) reject(err)
      else resolve()
    }
    const onDrain = (): void => done()
    const onError = (err: Error): void => done(err)
    stream.on('drain', onDrain)
    stream.on('error', onError)
  })
}

/**
 * Save one session to a JSON file of the user's choosing — the offline
 * counterpart to uploading it to the server.
 */
export async function exportSession(
  sessionId: string,
  mainWindow: BrowserWindow | null
): Promise<ExportResult> {
  const session = store.listSessions().find((s) => s.id === sessionId)
  if (!session) {
    return { success: false, error: 'Session not found' }
  }

  const lastDir = store.getConfig('lastExportDir')
  const defaultDir = lastDir && fs.existsSync(lastDir) ? lastDir : app.getPath('downloads')

  const result = mainWindow
    ? await dialog.showSaveDialog(mainWindow, {
        title: 'Save Run',
        defaultPath: path.join(defaultDir, suggestedFileName(sessionId)),
        filters: [
          { name: 'Ludus Run', extensions: ['json'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      })
    : await dialog.showSaveDialog({
        title: 'Save Run',
        defaultPath: path.join(defaultDir, suggestedFileName(sessionId)),
      })

  if (result.canceled || !result.filePath) {
    return { success: false, canceled: true }
  }

  const filePath = result.filePath
  const stream = fs.createWriteStream(filePath, { encoding: 'utf-8' })
  const state: StreamState = { error: null }
  // Always listen, so a stream error is never an unhandled 'error' event.
  stream.on('error', (err: Error) => {
    state.error = state.error ?? err
  })

  try {
    await writeExport(stream, state, session)
    await new Promise<void>((resolve, reject) => {
      stream.end((err?: Error | null) => (err ? reject(err) : resolve()))
    })
    if (state.error) throw state.error
    store.setConfig('lastExportDir', path.dirname(filePath))
    return { success: true, path: filePath }
  } catch (err) {
    stream.destroy()
    // Don't leave a half-written file behind.
    try {
      fs.unlinkSync(filePath)
    } catch {
      // Nothing to clean up.
    }
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Save failed',
    }
  }
}

async function writeExport(
  stream: fs.WriteStream,
  state: StreamState,
  session: store.SessionInfo
): Promise<void> {
  const header = {
    format: 'ludus.session',
    format_version: 1,
    collector_version: app.getVersion(),
    exported_at: new Date().toISOString(),
    session: {
      id: session.id,
      team_number: session.team_number,
      opmode: session.opmode,
      challenge: session.challenge,
      started_at: session.started_at,
      ended_at: session.ended_at,
      frame_count: session.frame_count,
      uploaded: !!session.uploaded,
    },
    register: sanitizeRegister(session.register_msg),
  }

  // Open the object with everything but the two big arrays.
  const headerJson = JSON.stringify(header, null, 2)
  await write(stream, state, `${headerJson.slice(0, headerJson.length - 2)},\n  "frames": [`)

  let first = true
  for (const frame of store.iterateSessionFrames(session.id)) {
    const exported: ExportedFrame = { seq: frame.seq, ts_ms: frame.ts_ms }
    try {
      const decoded = decode(frame.data) as Record<string, unknown>
      if (typeof decoded.tick === 'number') exported.tick = decoded.tick
      if (decoded.channels) exported.channels = decoded.channels as Record<string, number[]>
      if (Array.isArray(decoded.events) && decoded.events.length > 0) {
        exported.events = decoded.events
      }
      if (Array.isArray(decoded.segments) && decoded.segments.length > 0) {
        exported.segments = decoded.segments
      }
    } catch {
      // Keep the undecodable frame verbatim rather than dropping it.
      exported.raw = frame.data.toString('base64')
    }
    await write(stream, state, `${first ? '\n    ' : ',\n    '}${JSON.stringify(exported)}`)
    first = false
  }

  await write(stream, state, `${first ? '' : '\n  '}],\n  "logs": [`)

  first = true
  for (const entry of store.getSessionLogs(session.id)) {
    await write(stream, state, `${first ? '\n    ' : ',\n    '}${JSON.stringify(entry)}`)
    first = false
  }

  await write(stream, state, `${first ? '' : '\n  '}]\n}\n`)
}

export function revealExport(filePath: string): void {
  shell.showItemInFolder(filePath)
}
