import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'path'
import * as store from './store'
import { startWsServer, stopWsServer } from './wsServer'
import { startDiscovery, stopDiscovery, getRobotLink } from './discovery'
import { uploadSession, testConnection } from './uploader'
import { exportSession, revealExport } from './exporter'

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#0d1117',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// Register IPC handlers early so they're available when renderer loads
ipcMain.handle('get-sessions', () => {
  return store.listSessions().map((s) => ({
    id: s.id,
    team_number: s.team_number,
    opmode: s.opmode,
    started_at: s.started_at,
    ended_at: s.ended_at,
    frame_count: s.frame_count,
    uploaded: s.uploaded,
  }))
})

ipcMain.handle('delete-session', (_, id: string) => {
  store.deleteSession(id)
  mainWindow?.webContents.send('session-update')
})

ipcMain.handle('upload-session', async (_, id: string) => {
  return uploadSession(id, mainWindow)
})

ipcMain.handle('export-session', async (_, id: string) => {
  return exportSession(id, mainWindow)
})

ipcMain.handle('reveal-export', (_, filePath: string) => {
  revealExport(filePath)
})

ipcMain.handle('get-config', () => {
  return {
    serverUrl: store.getConfig('serverUrl') ?? '',
    teamNumber: store.getConfig('teamNumber') ?? '',
    apiKey: store.getConfig('apiKey') ?? '',
  }
})

ipcMain.handle(
  'set-config',
  (_, config: { serverUrl: string; teamNumber: string; apiKey: string }) => {
    store.setConfig('serverUrl', config.serverUrl)
    store.setConfig('teamNumber', config.teamNumber)
    store.setConfig('apiKey', config.apiKey)
  }
)

ipcMain.handle('test-connection', () => {
  return testConnection()
})

ipcMain.handle('get-session-logs', (_, id: string) => {
  return store.getSessionLogs(id)
})

ipcMain.handle('get-app-version', () => app.getVersion())

ipcMain.handle('get-robot-link', () => getRobotLink())

app.whenReady().then(() => {
  store.initStore()
  createWindow()
  startWsServer(mainWindow)
  startDiscovery(mainWindow)
})

app.on('window-all-closed', () => {
  stopWsServer()
  stopDiscovery()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
    startWsServer(mainWindow)
    startDiscovery(mainWindow)
  }
})
