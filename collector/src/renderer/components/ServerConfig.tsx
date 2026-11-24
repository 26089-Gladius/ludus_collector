import { useState, useEffect, useCallback } from 'react'

interface ConfigState {
  serverUrl: string
  teamNumber: string
  apiKey: string
}

export function ServerConfig() {
  const [config, setConfig] = useState<ConfigState>({
    serverUrl: '',
    teamNumber: '',
    apiKey: '',
  })
  const [showKey, setShowKey] = useState(false)
  const [testResult, setTestResult] = useState<{
    success: boolean
    error?: string
  } | null>(null)
  const [testing, setTesting] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    window.collector.getConfig().then(setConfig)
  }, [])

  const handleChange = useCallback(
    (field: keyof ConfigState, value: string) => {
      setConfig((prev) => ({ ...prev, [field]: value }))
      setSaved(false)
      setTestResult(null)
    },
    []
  )

  const handleSave = useCallback(async () => {
    await window.collector.setConfig(config)
    setSaved(true)
  }, [config])

  const handleTest = useCallback(async () => {
    setTesting(true)
    setTestResult(null)
    const result = await window.collector.testConnection()
    setTestResult(result)
    setTesting(false)
  }, [])

  const incomplete = !config.serverUrl || !config.teamNumber || !config.apiKey

  return (
    <div className="config-form">
      <div className="field">
        <label>Server URL</label>
        <input
          type="text"
          value={config.serverUrl}
          onChange={(e) => handleChange('serverUrl', e.target.value)}
          placeholder="https://ludus.example.com"
        />
      </div>

      <div className="field">
        <label>Team Number</label>
        <input
          type="text"
          value={config.teamNumber}
          onChange={(e) => handleChange('teamNumber', e.target.value)}
          placeholder="4567"
        />
      </div>

      <div className="field">
        <label>API Key</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type={showKey ? 'text' : 'password'}
            value={config.apiKey}
            onChange={(e) => handleChange('apiKey', e.target.value)}
            placeholder="tk_4567_..."
            style={{ flex: 1 }}
          />
          <button className="btn" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {incomplete && (
        <div className="warning-text">
          All fields are required for uploading sessions.
        </div>
      )}

      <div className="actions">
        <button className="btn primary" onClick={handleSave}>
          {saved ? 'Saved' : 'Save'}
        </button>
        <button
          className="btn"
          onClick={handleTest}
          disabled={incomplete || testing}
        >
          {testing ? 'Testing...' : 'Test Connection'}
        </button>
      </div>

      {testResult && (
        <div
          className={`test-result ${testResult.success ? 'success' : 'error'}`}
        >
          {testResult.success
            ? 'Connection successful!'
            : `Failed: ${testResult.error}`}
        </div>
      )}
    </div>
  )
}
