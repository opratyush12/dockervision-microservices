import { useEffect, useRef, useCallback, useState } from 'react'

export const useStatsStream = () => {
  const [stats, setStats] = useState({})
  const wsRef = useRef(null)

  useEffect(() => {
    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/stats`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)
        if (data.id) {
          setStats(prev => ({ ...prev, [data.id]: data }))
        }
      } catch {}
    }

    ws.onerror = () => {}
    ws.onclose = () => {}

    return () => ws.close()
  }, [])

  return stats
}

export const useContainerStatsStream = (containerId) => {
  const [stats, setStats] = useState(null)
  const [history, setHistory] = useState([])
  const wsRef = useRef(null)
  const MAX_HISTORY = 60

  useEffect(() => {
    if (!containerId) return
    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/stats/${containerId}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data)
        setStats(data)
        setHistory(prev => [...prev.slice(-MAX_HISTORY + 1), data])
      } catch {}
    }

    return () => ws.close()
  }, [containerId])

  return { stats, history }
}
