import { useEffect, useRef, useState, useCallback } from 'react'

export const useLogStream = (containerId, opts = {}) => {
  const [lines, setLines] = useState([])
  const [connected, setConnected] = useState(false)
  const wsRef = useRef(null)

  const connect = useCallback(() => {
    if (!containerId) return
    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/logs/${containerId}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      ws.send(JSON.stringify({ tail: opts.tail || 200, timestamps: opts.timestamps || false }))
    }
    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)
        if (data.line) setLines(prev => [...prev.slice(-4999), data.line])
        if (data.error) setLines(prev => [...prev, `[Error] ${data.error}`])
      } catch {}
    }
    ws.onclose = () => setConnected(false)
    ws.onerror = () => setConnected(false)
  }, [containerId])

  useEffect(() => {
    connect()
    return () => wsRef.current?.close()
  }, [connect])

  const clear = () => setLines([])

  return { lines, connected, clear }
}
