import { useState, useEffect, useCallback, useRef } from 'react'
import type { SessionInfo } from './SessionList'
import { UPLOAD_ENABLED } from '../features'

interface LogEntryData {
  type: string
  ts: number
  text: string
}

const LINE_COLORS: Record<string, string> = {
  session_start: 'var(--text)',
  tick: 'var(--green)',
  event: 'var(--amber)',
  segment: 'var(--blue)',
  session_end: 'var(--red)',
}

function formatTime(tsMs: number): string {
  const d = new Date(tsMs)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${h}:${m}:${s}.${ms}`
}

function formatDuration(start: string, end: string | null): string {
  if (!end) return 'Live'
  const ms = new Date(end).getTime() - new Date(start).getTime()
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const MAX_LIVE_LINES = 500

interface Props {
  sessionId: string | null
  liveSessionId: string | null
}

export function SessionDetail({ sessionId, liveSessionId }: Props) {
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [storedLogs, setStoredLogs] = useState<LogEntryData[]>([])
  const [liveLines, setLiveLines] = useState<LogEntryData[]>([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const [configSet, setConfigSet] = useState(false)
  const logBodyRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  const isLive = sessionId != null && sessionId === liveSessionId

  // Load config status
  useEffect(() => {
    window.collector.getConfig().then((c) => {
      setConfigSet(!!c.serverUrl && !!c.teamNumber && !!c.apiKey)
    })
  }, [])

  // Load session info
  useEffect(() => {
    if (!sessionId) {
      setSession(null)
      return
    }
    async function load() {
      const list = await window.collector.getSessions()
      const found = list.find((s: SessionInfo) => s.id === sessionId)
      setSession(found ?? null)
    }
    load()
    const unsub = window.collector.onSessionUpdate(() => load())
    return unsub
  }, [sessionId])

  // Drop the "saved" note when the selection changes
  useEffect(() => {
    setSavedPath(null)
  }, [sessionId])

  // Load stored logs for past sessions
  useEffect(() => {
    if (!sessionId || isLive) {
      setStoredLogs([])
      return
    }
    window.collector.getSessionLogs(sessionId).then(setStoredLogs)
  }, [sessionId, isLive])

  // Subscribe to live log entries
  useEffect(() => {
    if (!isLive) {
      setLiveLines([])
      return
    }
    const unsub = window.collector.onLogEntry((entry) => {
      setLiveLines((prev) => {
        const next = [...prev, { type: entry.type, ts: entry.ts, text: entry.text }]
        return next.length > MAX_LIVE_LINES ? next.slice(-MAX_LIVE_LINES) : next
      })
    })
    // Clear on new connection
    const unsubConn = window.collector.onConnectionStatus((s) => {
      if (s.connected) setLiveLines([])
    })
    return () => {
      unsub()
      unsubConn()
    }
  }, [isLive])

  // Auto-scroll log body
  const handleScroll = useCallback(() => {
    const el = logBodyRef.current
    if (!el) return
    autoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
  }, [])

  const logEntries = isLive ? liveLines : storedLogs

  useEffect(() => {
    if (autoScrollRef.current && logBodyRef.current) {
      logBodyRef.current.scrollTop = logBodyRef.current.scrollHeight
    }
  }, [logEntries])

  const handleUpload = useCallback(async () => {
    if (!sessionId) return
    setUploading(true)
    const result = await window.collector.uploadSession(sessionId)
    setUploading(false)
    if (!result.success) {
      alert(`Upload failed: ${result.error}`)
    }
  }, [sessionId])

  const handleSaveAs = useCallback(async () => {
    if (!sessionId) return
    setSaving(true)
    const result = await window.collector.exportSession(sessionId)
    setSaving(false)
    if (result.success && result.path) {
      setSavedPath(result.path)
    } else if (!result.canceled) {
      alert(`Save failed: ${result.error}`)
    }
  }, [sessionId])

  const handleReveal = useCallback(() => {
    if (savedPath) window.collector.revealExport(savedPath)
  }, [savedPath])

  const handleDelete = useCallback(async () => {
    if (!sessionId) return
    if (!confirm(`Delete session ${sessionId}?`)) return
    await window.collector.deleteSession(sessionId)
  }, [sessionId])

  if (!sessionId) {
    return (
      <div className="session-detail-empty">
        Select a session to view details
      </div>
    )
  }

  if (!session) {
    return (
      <div className="session-detail-empty">Loading...</div>
    )
  }

  const canUpload = configSet && !!session.ended_at && !session.uploaded && !uploading
  const canSave = session.frame_count > 0 && !saving
  const isUploaded = !!session.uploaded

  return (
    <div className="session-detail-panel">
      <div className="session-summary">
        <div className="session-summary-fields">
          <div className="session-summary-field">
            <span className="summary-label">OpMode</span>
            <span className="summary-value mono">{session.opmode ?? 'unknown'}</span>
          </div>
          <div className="session-summary-field">
            <span className="summary-label">Date</span>
            <span className="summary-value">{formatDate(session.started_at)}</span>
          </div>
          <div className="session-summary-field">
            <span className="summary-label">Duration</span>
            <span className="summary-value mono">
              {formatDuration(session.started_at, session.ended_at)}
            </span>
          </div>
          <div className="session-summary-field">
            <span className="summary-label">Frames</span>
            <span className="summary-value mono">{session.frame_count}</span>
          </div>
          <div className="session-summary-field">
            <span className="summary-label">Status</span>
            <span
              className={`status-badge ${
                uploading
                  ? 'uploading'
                  : !session.ended_at
                    ? 'live'
                    : session.uploaded
                      ? 'uploaded'
                      : 'ready'
              }`}
            >
              {uploading
                ? 'Uploading...'
                : !session.ended_at
                  ? 'Live'
                  : session.uploaded
                    ? 'Uploaded'
                    : 'Ready'}
            </span>
          </div>
        </div>
        <div className="session-summary-actions">
          {savedPath && (
            <span className="saved-note" title={savedPath}>
              <span className="saved-name">
                Saved {savedPath.split(/[/\\]/).pop()}
              </span>
              <button className="link-btn" onClick={handleReveal}>
                Show
              </button>
            </span>
          )}
          {UPLOAD_ENABLED && (
            <button
              className="btn primary"
              onClick={handleUpload}
              disabled={!canUpload || isUploaded}
            >
              {uploading ? 'Uploading...' : isUploaded ? 'Uploaded' : 'Upload'}
            </button>
          )}
          <button className="btn" onClick={handleSaveAs} disabled={!canSave}>
            {saving ? 'Saving...' : 'Save As...'}
          </button>
          <button className="btn danger" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </div>

      <div className="session-log" ref={logBodyRef} onScroll={handleScroll}>
        {logEntries.length === 0 ? (
          <div className="empty-log-msg">
            {isLive ? 'Waiting for data...' : 'No log entries for this session.'}
          </div>
        ) : (
          logEntries.map((line, i) => (
            <div
              key={i}
              className="line"
              style={{ color: LINE_COLORS[line.type] ?? 'var(--text)' }}
            >
              <span className="line-ts">{formatTime(line.ts)}</span> {line.text}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
