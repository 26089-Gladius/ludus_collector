import type WebSocket from 'ws'
import { decode } from '@msgpack/msgpack'
import * as store from './store'
import { BrowserWindow, app } from 'electron'
import fs from 'fs'
import path from 'path'
import { setRecording } from './discovery'

interface RegisterMessage {
  type: string
  team_number: number
  api_key: string
  robot_id: string
  role?: string
  session?: {
    opmode?: string
    alliance?: string
    challenge?: string
    started_at?: string | null
  }
  channels?: Array<{ label: string; kind: string }>
}

interface DecodedFrame {
  tick?: number
  ts_ms?: number
  channels?: Record<string, number[]>
  events?: Array<{ name: string; success?: number; payload?: Record<string, unknown> }>
  segments?: Array<{ action: string; name: string; aborted?: boolean; metrics?: Record<string, number> }>
}

/** Sent to renderer for every frame */
export interface FrameInfo {
  sessionId: string
  seq: number
  tsMs: number
  tick: number
  channelCount: number
  bytes: number
}

/** Sent to renderer for log display */
export interface LogEntry {
  type: 'session_start' | 'tick' | 'event' | 'segment' | 'session_end'
  ts: number
  text: string
}

function generateSessionId(opmode: string): string {
  const date = new Date().toISOString().slice(0, 10)
  const suffix = Math.floor(1000 + Math.random() * 9000)
  return `${date}-${opmode}-${suffix}`
}

function formatTs(tsMs: number): string {
  const d = new Date(tsMs)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${h}:${m}:${s}.${ms}`
}

function formatChannelValue(label: string, values: number[]): string {
  if (values.length === 3) {
    // Likely pose: x, y, heading
    return `${label}=(${values[0].toFixed(1)}, ${values[1].toFixed(1)}, ${values[2].toFixed(2)})`
  }
  if (values.length === 1) {
    return `${label}=${values[0].toFixed(2)}`
  }
  return `${label}=[${values.map((v) => v.toFixed(2)).join(', ')}]`
}

let logStream: fs.WriteStream | null = null

function getLogStream(sessionId: string): fs.WriteStream {
  if (logStream) return logStream
  const logDir = path.join(app.getPath('userData'), 'logs')
  fs.mkdirSync(logDir, { recursive: true })
  const logPath = path.join(logDir, `${sessionId}.log`)
  logStream = fs.createWriteStream(logPath, { flags: 'a' })
  return logStream
}

function writeLog(sessionId: string, line: string): void {
  const stream = getLogStream(sessionId)
  stream.write(line + '\n')
}

function closeLog(): void {
  if (logStream) {
    logStream.end()
    logStream = null
  }
}

export function handleConnection(ws: WebSocket, mainWindow: BrowserWindow | null): void {
  let sessionId: string | null = null
  let seq = 0
  let channelLabels: string[] = []

  function sendLog(entry: LogEntry): void {
    mainWindow?.webContents.send('log-entry', entry)
    if (sessionId) {
      store.appendLogEntry(sessionId, entry.type, entry.ts, entry.text)
    }
  }

  ws.once('message', (raw: Buffer) => {
    try {
      const msg: RegisterMessage = JSON.parse(raw.toString('utf-8'))

      if (msg.type !== 'register') {
        ws.send(JSON.stringify({ type: 'error', message: `Unexpected type: ${msg.type}` }))
        ws.close()
        return
      }

      const opmode = msg.session?.opmode ?? 'unknown'
      const challenge = msg.session?.challenge ?? null
      sessionId = generateSessionId(opmode)
      const registerJson = raw.toString('utf-8')
      channelLabels = (msg.channels ?? []).map((c) => c.label)

      store.createSession(sessionId, msg.team_number, opmode, challenge, registerJson)

      // Send registered ack
      ws.send(JSON.stringify({ type: 'registered', session_id: sessionId }))

      // Notify renderer
      setRecording(true)
      mainWindow?.webContents.send('connection-status', {
        connected: true,
        team: msg.team_number,
        opmode,
        challenge,
      })
      mainWindow?.webContents.send('session-update')

      // Log session start
      const startLine = `SESSION START  id=${sessionId}  team=${msg.team_number}  opmode=${opmode}  challenge=${challenge ?? 'unknown'}  channels=[${channelLabels.join(', ')}]`
      sendLog({ type: 'session_start', ts: Date.now(), text: startLine })
      writeLog(sessionId, `[${formatTs(Date.now())}] ${startLine}`)

      // Enter binary frame loop
      ws.on('message', (frameData: Buffer) => {
        if (!sessionId) return

        const tsMs = Date.now()
        store.appendFrame(sessionId, seq, tsMs, frameData)

        let decoded: DecodedFrame = {}
        try {
          decoded = decode(frameData) as DecodedFrame
        } catch {
          // If decode fails, still count the frame
        }

        const tick = decoded.tick ?? seq
        const channels = decoded.channels ?? {}
        const channelCount = Object.keys(channels).length

        // Send frame info (for StatusBar frame counter)
        const info: FrameInfo = { sessionId, seq, tsMs, tick, channelCount, bytes: frameData.length }
        mainWindow?.webContents.send('frame', info)

        // Build channel summary
        const chSummary = Object.entries(channels)
          .map(([label, values]) => formatChannelValue(label, values))
          .join('  ')
        const tickLine = `tick #${String(tick).padStart(5)}  ${chSummary}`
        sendLog({ type: 'tick', ts: tsMs, text: tickLine })
        writeLog(sessionId, `[${formatTs(tsMs)}] ${tickLine}`)

        // Events
        if (decoded.events && decoded.events.length > 0) {
          for (const ev of decoded.events) {
            const ok = ev.success ? 'OK' : 'FAIL'
            const payload = ev.payload ? `  ${JSON.stringify(ev.payload)}` : ''
            const evLine = `EVENT  ${ev.name}  [${ok}]${payload}`
            sendLog({ type: 'event', ts: tsMs, text: evLine })
            writeLog(sessionId, `[${formatTs(tsMs)}] ${evLine}`)
          }
        }

        // Segments
        if (decoded.segments && decoded.segments.length > 0) {
          for (const seg of decoded.segments) {
            const metrics = seg.metrics
              ? `  metrics=${JSON.stringify(seg.metrics)}`
              : ''
            const aborted = seg.aborted ? '  ABORTED' : ''
            const segLine = `SEGMENT  ${seg.action.toUpperCase()}  ${seg.name}${aborted}${metrics}`
            sendLog({ type: 'segment', ts: tsMs, text: segLine })
            writeLog(sessionId, `[${formatTs(tsMs)}] ${segLine}`)
          }
        }

        seq++
      })
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid register message' }))
      ws.close()
    }
  })

  ws.on('close', () => {
    if (sessionId) {
      const endLine = `SESSION END  id=${sessionId}  frames=${seq}`
      sendLog({ type: 'session_end', ts: Date.now(), text: endLine })
      writeLog(sessionId, `[${formatTs(Date.now())}] ${endLine}`)
      closeLog()
      store.endSession(sessionId)
      mainWindow?.webContents.send('session-update')
      setRecording(false)
      mainWindow?.webContents.send('connection-status', { connected: false })
    }
  })

  ws.on('error', () => {
    if (sessionId) {
      closeLog()
      store.endSession(sessionId)
      mainWindow?.webContents.send('session-update')
      setRecording(false)
      mainWindow?.webContents.send('connection-status', { connected: false })
    }
  })
}
