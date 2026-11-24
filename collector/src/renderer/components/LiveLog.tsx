import { useState, useEffect, useRef, useCallback } from 'react'

export interface LogEntry {
  type: 'session_start' | 'tick' | 'event' | 'segment' | 'session_end'
  ts: number
  text: string
}

const MAX_LINES = 500

function formatTime(tsMs: number): string {
  const d = new Date(tsMs)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  const ms = String(d.getMilliseconds()).padStart(3, '0')
  return `${h}:${m}:${s}.${ms}`
}

const LINE_COLORS: Record<LogEntry['type'], string> = {
  session_start: 'var(--text)',
  tick: 'var(--green)',
  event: 'var(--amber)',
  segment: 'var(--blue)',
  session_end: 'var(--red)',
}

export function LiveLog() {
  const [lines, setLines] = useState<{ ts: number; type: LogEntry['type']; text: string }[]>([])
  const bodyRef = useRef<HTMLDivElement>(null)
  const autoScrollRef = useRef(true)

  const handleScroll = useCallback(() => {
    const el = bodyRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30
    autoScrollRef.current = atBottom
  }, [])

  useEffect(() => {
    const unsub = window.collector.onLogEntry((entry: LogEntry) => {
      setLines((prev) => {
        const next = [...prev, { ts: entry.ts, type: entry.type, text: entry.text }]
        return next.length > MAX_LINES ? next.slice(-MAX_LINES) : next
      })
    })
    return unsub
  }, [])

  useEffect(() => {
    const unsub = window.collector.onConnectionStatus((s) => {
      if (s.connected) {
        setLines([])
      }
    })
    return unsub
  }, [])

  useEffect(() => {
    if (autoScrollRef.current && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    }
  }, [lines])

  return (
    <div className="live-log-body" ref={bodyRef} onScroll={handleScroll}>
      {lines.map((line, i) => (
        <div key={i} className="line" style={{ color: LINE_COLORS[line.type] }}>
          <span className="line-ts">{formatTime(line.ts)}</span> {line.text}
        </div>
      ))}
      {lines.length === 0 && (
        <div className="empty-log-msg">
          Waiting for data...
        </div>
      )}
    </div>
  )
}
