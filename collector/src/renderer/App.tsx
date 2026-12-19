import { useState, useEffect } from 'react'
import { SessionList } from './components/SessionList'
import { SessionDetail } from './components/SessionDetail'
import { StatusBar } from './components/StatusBar'
import { SettingsModal } from './components/SettingsModal'
import logoSrc from './logo.png'

interface ConnectionStatus {
  connected: boolean
  team?: number
  opmode?: string
}

export default function App() {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [status, setStatus] = useState<ConnectionStatus>({ connected: false })
  const [robot, setRobot] = useState<RobotLink>({ state: 'none' })

  // the robot found this laptop during INIT (Triangle on the robot)
  useEffect(() => {
    window.collector.getRobotLink().then(setRobot)
    return window.collector.onRobotLink(setRobot)
  }, [])

  useEffect(() => {
    const unsub = window.collector.onConnectionStatus((s: ConnectionStatus) => {
      setStatus(s)
    })
    return unsub
  }, [])

  // Auto-select live session when it appears
  useEffect(() => {
    const unsub = window.collector.onSessionUpdate(async () => {
      const sessions = await window.collector.getSessions()
      const live = sessions.find((s) => !s.ended_at)
      if (live) {
        setLiveSessionId(live.id)
        setSelectedSessionId(live.id)
      } else {
        setLiveSessionId(null)
      }
    })
    return unsub
  }, [])

  // On mount, check for existing live session
  useEffect(() => {
    window.collector.getSessions().then((sessions) => {
      const live = sessions.find((s) => !s.ended_at)
      if (live) {
        setLiveSessionId(live.id)
        setSelectedSessionId(live.id)
      }
    })
  }, [])

  return (
    <div className="app-layout">
      <div className="app-top-bar">
        <img src={logoSrc} alt="Ludus" className="app-top-logo" />

        <div className="app-top-right">
          <div className="app-status-row">
            <div className="app-status-info">
              <span className={`dot big ${status.connected || robot.state === 'linked' ? 'connected' : ''}`} />
              <span className="app-status-text">
                {status.connected
                  ? `Recording: team ${status.team} \u2014 ${status.opmode}`
                  : robot.state === 'linked'
                    ? `Robot ${robot.team ?? ''} linked \u2014 ${robot.opmode} (${robot.address}). Press START on the Driver Hub.`
                    : 'Waiting for the robot: press Triangle on gamepad 1 during INIT'}
              </span>
            </div>
            <button
              className="settings-btn"
              onClick={() => setSettingsOpen(true)}
              title="Settings"
            >
              &#9881;
            </button>
          </div>

          <SessionList
            selectedId={selectedSessionId}
            onSelect={setSelectedSessionId}
          />
        </div>
      </div>

      <div className="main-content">
        <SessionDetail
          sessionId={selectedSessionId}
          liveSessionId={liveSessionId}
        />
      </div>

      <StatusBar />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
