declare module '*.png' {
  const src: string
  export default src
}

interface FrameInfo {
  sessionId: string
  seq: number
  tsMs: number
  tick: number
  channelCount: number
  bytes: number
}

interface SessionInfo {
  id: string
  team_number: number
  opmode: string | null
  started_at: string
  ended_at: string | null
  frame_count: number
  uploaded: number
}

interface ConnectionStatus {
  connected: boolean
  team?: number
  opmode?: string
}

interface UploadProgress {
  sessionId: string
  current: number
  total: number
}

interface LogEntry {
  type: 'session_start' | 'tick' | 'event' | 'segment' | 'session_end'
  ts: number
  text: string
}

interface RobotLink {
  state: 'none' | 'linked'
  team?: number
  robot?: string
  opmode?: string
  address?: string
}

interface ExportResult {
  success: boolean
  canceled?: boolean
  path?: string
  error?: string
}

interface CollectorConfig {
  serverUrl: string
  teamNumber: string
  apiKey: string
}

interface CollectorAPI {
  onFrame(cb: (info: FrameInfo) => void): () => void
  onLogEntry(cb: (entry: LogEntry) => void): () => void
  onSessionUpdate(cb: () => void): () => void
  onConnectionStatus(cb: (status: ConnectionStatus) => void): () => void
  onUploadProgress(cb: (progress: UploadProgress) => void): () => void
  getSessions(): Promise<SessionInfo[]>
  deleteSession(id: string): Promise<void>
  uploadSession(id: string): Promise<{ success: boolean; error?: string }>
  exportSession(id: string): Promise<ExportResult>
  revealExport(filePath: string): Promise<void>
  getConfig(): Promise<CollectorConfig>
  setConfig(config: CollectorConfig): Promise<void>
  testConnection(): Promise<{ success: boolean; error?: string }>
  getSessionLogs(id: string): Promise<{ type: string; ts: number; text: string }[]>
  onRobotLink(cb: (link: RobotLink) => void): () => void
  getRobotLink(): Promise<RobotLink>
  getAppVersion(): Promise<string>
}

interface Window {
  collector: CollectorAPI
}
