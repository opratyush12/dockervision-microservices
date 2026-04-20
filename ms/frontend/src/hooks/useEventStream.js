import { useEffect, useRef, useState } from 'react'
import { useUIStore } from '../stores/uiStore'

export const useEventStream = () => {
  const [events, setEvents] = useState([])
  const addNotification = useUIStore(s => s.addNotification)
  const wsRef = useRef(null)

  useEffect(() => {
    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/events`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (evt) => {
      try {
        const event = JSON.parse(evt.data)
        setEvents(prev => [event, ...prev].slice(0, 200))
        if (['die', 'kill', 'oom'].includes(event.Action)) {
          addNotification({ ...event, ts: Date.now() })
        }
      } catch {}
    }

    return () => ws.close()
  }, [])

  return events
}
