import { contextBridge, ipcRenderer } from 'electron'

export interface FrameInfo {
  sessionId: string
  seq: number
  tsMs: number
  tick: number
  channelCount: number
  bytes: number
}

export interface SessionInfo {
  id: string
  team_number: number
  opmode: string | null
  started_at: string
  ended_at: string | null
  frame_count: number
  uploaded: number
}

export interface ConnectionStatus {
  connected: boolean
  team?: number
  opmode?: string
}

export interface UploadProgress {
  sessionId: string
  current: number
  total: number
}

export interface LogEntry {
  type: 'session_start' | 'tick' | 'event' | 'segment' | 'session_end'
  ts: number
  text: string
}

export interface RobotLink {
  state: 'none' | 'linked'
  team?: number
  robot?: string
  opmode?: string
  address?: string
}

export interface CollectorConfig {
  serverUrl: string
  teamNumber: string
  apiKey: string
}

contextBridge.exposeInMainWorld('collector', {
  onFrame(cb: (info: FrameInfo) => void): () => void {
    const handler = (_: unknown, info: FrameInfo) => cb(info)
    ipcRenderer.on('frame', handler)
    return () => ipcRenderer.removeListener('frame', handler)
  },

  onSessionUpdate(cb: () => void): () => void {
    const handler = () => cb()
    ipcRenderer.on('session-update', handler)
    return () => ipcRenderer.removeListener('session-update', handler)
  },

  onConnectionStatus(cb: (status: ConnectionStatus) => void): () => void {
    const handler = (_: unknown, status: ConnectionStatus) => cb(status)
    ipcRenderer.on('connection-status', handler)
    return () => ipcRenderer.removeListener('connection-status', handler)
  },

  onLogEntry(cb: (entry: LogEntry) => void): () => void {
    const handler = (_: unknown, entry: LogEntry) => cb(entry)
    ipcRenderer.on('log-entry', handler)
    return () => ipcRenderer.removeListener('log-entry', handler)
  },

  onUploadProgress(cb: (progress: UploadProgress) => void): () => void {
    const handler = (_: unknown, progress: UploadProgress) => cb(progress)
    ipcRenderer.on('upload-progress', handler)
    return () => ipcRenderer.removeListener('upload-progress', handler)
  },

  getSessions(): Promise<SessionInfo[]> {
    return ipcRenderer.invoke('get-sessions')
  },

  deleteSession(id: string): Promise<void> {
    return ipcRenderer.invoke('delete-session', id)
  },

  uploadSession(
    id: string
  ): Promise<{ success: boolean; error?: string }> {
    return ipcRenderer.invoke('upload-session', id)
  },

  exportSession(
    id: string
  ): Promise<{ success: boolean; canceled?: boolean; path?: string; error?: string }> {
    return ipcRenderer.invoke('export-session', id)
  },

  revealExport(filePath: string): Promise<void> {
    return ipcRenderer.invoke('reveal-export', filePath)
  },

  getConfig(): Promise<CollectorConfig> {
    return ipcRenderer.invoke('get-config')
  },

  setConfig(config: CollectorConfig): Promise<void> {
    return ipcRenderer.invoke('set-config', config)
  },

  testConnection(): Promise<{ success: boolean; error?: string }> {
    return ipcRenderer.invoke('test-connection')
  },

  getSessionLogs(
    id: string
  ): Promise<{ type: string; ts: number; text: string }[]> {
    return ipcRenderer.invoke('get-session-logs', id)
  },

  onRobotLink(cb: (link: RobotLink) => void): () => void {
    const handler = (_: unknown, link: RobotLink) => cb(link)
    ipcRenderer.on('robot-link', handler)
    return () => ipcRenderer.removeListener('robot-link', handler)
  },

  getRobotLink(): Promise<RobotLink> {
    return ipcRenderer.invoke('get-robot-link')
  },

  getAppVersion(): Promise<string> {
    return ipcRenderer.invoke('get-app-version')
  },
})
