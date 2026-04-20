import { useEffect, useRef, useState, useCallback } from 'react'

const WS_BASE = (() => {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${proto}://${location.host}`
})()

// ─── Stats stream (all containers) ───────────────────────────────────────────
export function useStatsStream() {
  const [stats, setStats] = useState({}) // keyed by container id
  const ws = useRef(null)

  useEffect(() => {
    let reconnectTimer
    function connect() {
      ws.current = new WebSocket(`${WS_BASE}/ws/stats`)
      ws.current.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data)
          setStats(prev => ({ ...prev, [data.id]: data }))
        } catch {}
      }
      ws.current.onclose = () => {
        reconnectTimer = setTimeout(connect, 3000)
      }
      ws.current.onerror = () => ws.current?.close()
    }
    connect()
    return () => {
      clearTimeout(reconnectTimer)
      ws.current?.close()
    }
  }, [])

  return stats
}

// ─── Stats stream (single container) ─────────────────────────────────────────
export function useContainerStatsStream(containerId) {
  const [stats, setStats] = useState(null)
  const ws = useRef(null)

  useEffect(() => {
    if (!containerId) return
    ws.current = new WebSocket(`${WS_BASE}/ws/stats/${containerId}`)
    ws.current.onmessage = (e) => {
      try { setStats(JSON.parse(e.data)) } catch {}
    }
    ws.current.onerror = () => ws.current?.close()
    return () => ws.current?.close()
  }, [containerId])

  return stats
}

// ─── Log stream ───────────────────────────────────────────────────────────────
export function useLogStream(containerId, { tail = 100, timestamps = false, enabled = true } = {}) {
  const [lines, setLines] = useState([])
  const [connected, setConnected] = useState(false)
  const ws = useRef(null)

  const clear = useCallback(() => setLines([]), [])

  useEffect(() => {
    if (!containerId || !enabled) return
    setLines([])

    ws.current = new WebSocket(`${WS_BASE}/ws/logs/${containerId}`)
    ws.current.onopen = () => {
      setConnected(true)
      ws.current.send(JSON.stringify({ tail, timestamps }))
    }
    ws.current.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        if (data.line) {
          setLines(prev => {
            const next = [...prev, { text: data.line, id: Date.now() + Math.random() }]
            return next.length > 10000 ? next.slice(-8000) : next
          })
        }
      } catch {}
    }
    ws.current.onclose = () => setConnected(false)
    ws.current.onerror = () => ws.current?.close()

    return () => ws.current?.close()
  }, [containerId, enabled])

  return { lines, connected, clear }
}

// ─── Docker events stream ─────────────────────────────────────────────────────
export function useEventStream() {
  const [events, setEvents] = useState([])
  const ws = useRef(null)

  useEffect(() => {
    let reconnectTimer
    function connect() {
      ws.current = new WebSocket(`${WS_BASE}/ws/events`)
      ws.current.onmessage = (e) => {
        try {
          const event = JSON.parse(e.data)
          setEvents(prev => {
            const next = [{ ...event, _id: Date.now() }, ...prev]
            return next.slice(0, 200)
          })
        } catch {}
      }
      ws.current.onclose = () => {
        reconnectTimer = setTimeout(connect, 5000)
      }
    }
    connect()
    return () => {
      clearTimeout(reconnectTimer)
      ws.current?.close()
    }
  }, [])

  return events
}
