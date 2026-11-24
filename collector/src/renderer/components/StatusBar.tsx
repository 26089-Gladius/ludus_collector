import { useState, useEffect, useRef } from 'react'

interface ConnectionStatus {
  connected: boolean
  team?: number
  opmode?: string
}

export function StatusBar() {
  const [status, setStatus] = useState<ConnectionStatus>({ connected: false })
  const [frameCount, setFrameCount] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [configStatus, setConfigStatus] = useState('Not configured')
  const [appVersion, setAppVersion] = useState('')
  const [robot, setRobot] = useState<RobotLink>({ state: 'none' })
  const startRef = useRef<number | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    const unsub = window.collector.onConnectionStatus(
      (s: ConnectionStatus) => {
        setStatus(s)
        if (s.connected) {
          setFrameCount(0)
          setElapsed(0)
          startRef.current = Date.now()
          timerRef.current = setInterval(() => {
            if (startRef.current) {
              setElapsed(Math.floor((Date.now() - startRef.current) / 1000))
            }
          }, 1000)
        } else {
          if (timerRef.current) {
            clearInterval(timerRef.current)
            timerRef.current = null
          }
          startRef.current = null
        }
      }
    )
    return () => {
      unsub()
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  useEffect(() => {
    const unsub = window.collector.onFrame(() => {
      setFrameCount((c) => c + 1)
    })
    return unsub
  }, [])

  useEffect(() => {
    window.collector.getAppVersion().then(setAppVersion)
  }, [])

  // robot found us on the WiFi during INIT (Ludus turned on with Triangle on the robot)
  useEffect(() => {
    window.collector.getRobotLink().then(setRobot)
    return window.collector.onRobotLink(setRobot)
  }, [])

  useEffect(() => {
    const checkConfig = () => {
      window.collector.getConfig().then((c) => {
        setConfigStatus(
          c.serverUrl && c.teamNumber && c.apiKey ? 'Configured' : 'Not configured'
        )
      })
    }
    checkConfig()
    // Re-check when config may have changed (settings saved)
    const interval = setInterval(checkConfig, 2000)
    return () => clearInterval(interval)
  }, [])

  const formatElapsed = (s: number): string => {
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${m}:${String(sec).padStart(2, '0')}`
  }

  return (
    <div className="status-bar">
      <div className="left">
        <span className={`dot ${status.connected || robot.state === 'linked' ? 'connected' : ''}`} />
        <span>
          {status.connected
            ? 'Recording'
            : robot.state === 'linked'
              ? `Robot ${robot.team ?? ''} linked (${robot.address}) - press START`
              : 'Waiting for robot (press Triangle in INIT)'}
        </span>
      </div>
      <div className="center">
        {status.connected && (
          <span>
            {status.opmode} | {frameCount} frames | {formatElapsed(elapsed)}
          </span>
        )}
      </div>
      <div className="right">
        <span>{appVersion && `v${appVersion} | `}Server: {configStatus}</span>
      </div>
    </div>
  )
}
