import { useState, useEffect, useCallback, useRef } from 'react'
import { UPLOAD_ENABLED } from '../features'

export interface SessionInfo {
  id: string
  team_number: number
  opmode: string | null
  started_at: string
  ended_at: string | null
  frame_count: number
  uploaded: number
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getStatusLabel(s: SessionInfo): { label: string; cls: string } {
  if (!s.ended_at) return { label: 'Live', cls: 'live' }
  if (s.uploaded) return { label: 'Uploaded', cls: 'uploaded' }
  return { label: 'Ready', cls: 'ready' }
}

interface Props {
  selectedId: string | null
  onSelect: (id: string) => void
}

export function SessionList({ selectedId, onSelect }: Props) {
  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [open, setOpen] = useState(false)
  const [configSet, setConfigSet] = useState(false)
  const [uploadingIds, setUploadingIds] = useState<Set<string>>(new Set())
  const dropdownRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    const list = await window.collector.getSessions()
    setSessions(list)
  }, [])

  useEffect(() => {
    refresh()
    const unsub = window.collector.onSessionUpdate(() => refresh())
    return unsub
  }, [refresh])

  useEffect(() => {
    window.collector.getConfig().then((c) => {
      setConfigSet(!!c.serverUrl && !!c.teamNumber && !!c.apiKey)
    })
  }, [])

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [open])

  const handleUploadAll = useCallback(async () => {
    const ready = sessions.filter(
      (s) => s.ended_at && !s.uploaded && !uploadingIds.has(s.id)
    )
    for (const s of ready) {
      setUploadingIds((prev) => new Set(prev).add(s.id))
      const result = await window.collector.uploadSession(s.id)
      setUploadingIds((prev) => {
        const next = new Set(prev)
        next.delete(s.id)
        return next
      })
      if (!result.success) {
        alert(`Upload failed: ${result.error}`)
      }
    }
    refresh()
  }, [sessions, uploadingIds, refresh])

  const selected = sessions.find((s) => s.id === selectedId)
  const readyCount = sessions.filter((s) => s.ended_at && !s.uploaded).length

  const selectedLabel = selected
    ? `${selected.opmode ?? 'unknown'} — ${formatDate(selected.started_at)}`
    : 'Select Session'

  return (
    <div className="session-selector-row">
      <div className="session-dropdown" ref={dropdownRef}>
        <button
          className="session-dropdown-btn"
          onClick={() => setOpen(!open)}
        >
          <span className="session-dropdown-label">{selectedLabel}</span>
          <span className="session-dropdown-arrow">{open ? '\u25B4' : '\u25BE'}</span>
        </button>

        {open && (
          <div className="session-dropdown-menu">
            {sessions.length === 0 ? (
              <div className="session-dropdown-empty">No sessions yet</div>
            ) : (
              sessions.map((s) => {
                const status = getStatusLabel(s)
                return (
                  <button
                    key={s.id}
                    className={`session-dropdown-item ${s.id === selectedId ? 'selected' : ''}`}
                    onClick={() => {
                      onSelect(s.id)
                      setOpen(false)
                    }}
                  >
                    <span className="session-dropdown-item-name">
                      {s.opmode ?? 'unknown'}
                    </span>
                    <span className="session-dropdown-item-date">
                      {formatDate(s.started_at)}
                    </span>
                    <span className={`status-badge ${status.cls}`}>
                      {status.label}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>

      {UPLOAD_ENABLED && configSet && readyCount > 0 && (
        <button className="btn primary" onClick={handleUploadAll}>
          Upload All ({readyCount})
        </button>
      )}
    </div>
  )
}
