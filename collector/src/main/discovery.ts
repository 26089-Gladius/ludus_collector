import dgram from 'dgram'
import type { BrowserWindow } from 'electron'

/**
 * ROBOT DISCOVERY (UDP) — the robot finds this laptop on the robot WiFi.
 *
 * The robot only searches during INIT, and only after a driver turns Ludus on
 * with a button press, so nothing is sent unless someone asks for it.
 *
 *   robot  -> broadcast  {"ludus":"find","v":1,"team":26089,"robot":"...","opmode":"..."}
 *   laptop -> robot      {"ludus":"here","v":1,"team":26089,"port":8080}
 *   robot  -> laptop     {"ludus":"linked",...}   every second while the robot waits in INIT
 *   robot  -> laptop     {"ludus":"bye",...}      search cancelled / INIT stopped without START
 *
 * The robot then opens the normal WebSocket session (port 8080) at START.
 * Any robot is answered: a laptop is only ever on one robot's WiFi, and the robot
 * checks that the reply carries its own team number. The status shows the team.
 */

export const DISCOVERY_PORT = 8091
const WS_PORT = 8080
const LINK_TIMEOUT_MS = 3000   // no "linked" for this long = robot gone (unless a session is recording)

export interface RobotLink {
  state: 'none' | 'linked'
  team?: number
  robot?: string
  opmode?: string
  address?: string
}

let socket: dgram.Socket | null = null
let timer: ReturnType<typeof setInterval> | null = null
let link: RobotLink = { state: 'none' }
let lastLinkedMs = 0
let recording = false
let win: BrowserWindow | null = null

function publish(next: RobotLink): void {
  const changed = JSON.stringify(next) !== JSON.stringify(link)
  link = next
  if (changed) win?.webContents.send('robot-link', link)
}

/** The WebSocket session started / ended (keeps the light green while recording). */
export function setRecording(on: boolean): void {
  recording = on
  if (on) lastLinkedMs = Date.now()
}

export function getRobotLink(): RobotLink {
  return link
}

function parse(buf: Buffer): Record<string, unknown> | null {
  try {
    const m = JSON.parse(buf.toString('utf8'))
    return m && typeof m === 'object' && typeof m.ludus === 'string' ? m : null
  } catch {
    return null
  }
}

export function startDiscovery(mainWindow: BrowserWindow | null): void {
  win = mainWindow
  if (socket) return
  socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })

  socket.on('message', (buf, rinfo) => {
    const m = parse(buf)
    if (!m) return
    const who: RobotLink = {
      state: 'linked',
      team: m.team as number,
      robot: String(m.robot ?? ''),
      opmode: String(m.opmode ?? ''),
      address: rinfo.address,
    }
    if (m.ludus === 'find') {
      const reply = Buffer.from(JSON.stringify({ ludus: 'here', v: 1, team: m.team, port: WS_PORT }))
      socket?.send(reply, rinfo.port, rinfo.address)
    } else if (m.ludus === 'linked') {
      lastLinkedMs = Date.now()
      publish(who)
    } else if (m.ludus === 'bye') {
      lastLinkedMs = 0
      if (!recording) publish({ state: 'none' })
    }
  })

  socket.on('error', (err) => {
    console.error('Discovery socket error:', err)
  })

  socket.bind(DISCOVERY_PORT, () => {
    console.log(`Collector discovery listening on udp ${DISCOVERY_PORT}`)
  })

  timer = setInterval(() => {
    if (link.state === 'linked' && !recording && Date.now() - lastLinkedMs > LINK_TIMEOUT_MS) {
      publish({ state: 'none' })
    }
  }, 500)
}

export function stopDiscovery(): void {
  if (timer) clearInterval(timer)
  timer = null
  socket?.close()
  socket = null
}
