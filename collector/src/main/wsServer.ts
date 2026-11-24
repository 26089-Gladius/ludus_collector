import { WebSocketServer } from 'ws'
import type { BrowserWindow } from 'electron'
import { handleConnection } from './protocol'

let wss: WebSocketServer | null = null

export function startWsServer(mainWindow: BrowserWindow | null): void {
  wss = new WebSocketServer({ port: 8080, path: '/ws' })

  wss.on('connection', (ws) => {
    handleConnection(ws, mainWindow)
  })

  wss.on('error', (err) => {
    console.error('WebSocket server error:', err)
  })

  console.log('Collector WS server listening on ws://0.0.0.0:8080/ws')
}

export function stopWsServer(): void {
  wss?.close()
  wss = null
}
