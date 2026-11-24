import { encode } from '@msgpack/msgpack'
import * as store from './store'
import type { BrowserWindow } from 'electron'

export interface UploadResult {
  success: boolean
  error?: string
}

export async function uploadSession(
  sessionId: string,
  mainWindow: BrowserWindow | null
): Promise<UploadResult> {
  const serverUrl = store.getConfig('serverUrl')
  const teamNumber = store.getConfig('teamNumber')
  const apiKey = store.getConfig('apiKey')

  if (!serverUrl || !teamNumber || !apiKey) {
    return { success: false, error: 'Server not configured' }
  }

  // Read session data
  const sessions = store.listSessions()
  const session = sessions.find((s) => s.id === sessionId)
  if (!session) {
    return { success: false, error: 'Session not found' }
  }

  const frames = store.getSessionFrames(sessionId)
  const totalFrames = frames.length

  // Build payload
  const registerMsg = JSON.parse(session.register_msg)
  const frameData = frames.map((f, i) => {
    // Emit progress
    if (mainWindow && i % 100 === 0) {
      mainWindow.webContents.send('upload-progress', {
        sessionId,
        current: i,
        total: totalFrames,
      })
    }
    return {
      seq: f.seq,
      ts_ms: f.ts_ms,
      data: f.data.toString('base64'),
    }
  })

  const payload = encode({ register: registerMsg, frames: frameData })

  try {
    const url = `${serverUrl.replace(/\/$/, '')}/api/team/${teamNumber}/ingest`
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/x-msgpack',
      },
      body: payload,
    })

    // Final progress
    mainWindow?.webContents.send('upload-progress', {
      sessionId,
      current: totalFrames,
      total: totalFrames,
    })

    if (response.ok) {
      store.markUploaded(sessionId)
      mainWindow?.webContents.send('session-update')
      return { success: true }
    }

    const text = await response.text()
    return { success: false, error: `${response.status}: ${text}` }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Upload failed',
    }
  }
}

export async function testConnection(): Promise<{
  success: boolean
  error?: string
}> {
  const serverUrl = store.getConfig('serverUrl')
  const teamNumber = store.getConfig('teamNumber')
  const apiKey = store.getConfig('apiKey')

  if (!serverUrl || !teamNumber || !apiKey) {
    return { success: false, error: 'Server not configured' }
  }

  try {
    const url = `${serverUrl.replace(/\/$/, '')}/api/team/${teamNumber}/info`
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })

    if (response.ok) {
      return { success: true }
    }

    return {
      success: false,
      error: `${response.status} ${response.statusText}`,
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Connection failed',
    }
  }
}
