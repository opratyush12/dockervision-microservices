import React, { useEffect, useRef, useCallback } from 'react'
import { Terminal as XTerm } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { WebLinksAddon } from 'xterm-addon-web-links'

const THEMES = {
  dark: { background: '#0a0c10', foreground: '#e5e7eb', cursor: '#3b82f6', cursorAccent: '#0a0c10', selectionBackground: '#1e3a5f' },
  dracula: { background: '#282a36', foreground: '#f8f8f2', cursor: '#ff79c6', selectionBackground: '#44475a' },
  nord: { background: '#2e3440', foreground: '#d8dee9', cursor: '#88c0d0', selectionBackground: '#4c566a' },
}

export default function TerminalComponent({ containerId, theme = 'dark', fontSize = 13, onReady }) {
  const termRef = useRef(null)
  const xtermRef = useRef(null)
  const fitRef = useRef(null)
  const wsRef = useRef(null)
  const roRef = useRef(null)

  const connect = useCallback(() => {
    if (!containerId || !termRef.current) return

    // Clean up any previous instance
    xtermRef.current?.dispose()
    wsRef.current?.close()
    roRef.current?.disconnect()

    const term = new XTerm({
      theme: THEMES[theme] || THEMES.dark,
      fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", monospace',
      fontSize,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 10000,
      fastScrollModifier: 'shift',
      // Performance options
      rendererType: 'canvas',
      allowTransparency: false,
      convertEol: false,
    })

    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon())
    term.open(termRef.current)
    setTimeout(() => { try { fit.fit() } catch { } }, 30)

    xtermRef.current = term
    fitRef.current = fit

    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const url = containerId === '__host__'
      ? `${proto}://${location.host}/ws/host-terminal`
      : `${proto}://${location.host}/ws/terminal/${containerId}`

    const ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'  // critical: avoid Blob overhead
    wsRef.current = ws

    ws.onopen = () => {
      term.focus()
      onReady?.()
      // Send initial size
      const { cols, rows } = term
      ws.send(JSON.stringify({ action: 'resize', cols, rows }))
    }

    ws.onmessage = (evt) => {
      // ArrayBuffer path is fastest — no Blob conversion needed
      if (evt.data instanceof ArrayBuffer) {
        term.write(new Uint8Array(evt.data))
      } else if (typeof evt.data === 'string') {
        term.write(evt.data)
      }
    }

    ws.onclose = () => {
      term.write('\r\n\x1b[31m[Connection closed]\x1b[0m\r\n')
    }

    ws.onerror = () => {
      term.write('\r\n\x1b[31m[Connection error — is the container running?]\x1b[0m\r\n')
    }

    // Input: send immediately on each keystroke
    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data)
      }
    })

    // Resize: debounce to avoid flooding
    let resizeTimer
    term.onResize(({ cols, rows }) => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'resize', cols, rows }))
        }
      }, 50)
    })

    // ResizeObserver: refit when container dimensions change
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        try { fit.fit() } catch { }
      })
    })
    ro.observe(termRef.current)
    roRef.current = ro

    return () => {
      clearTimeout(resizeTimer)
      ws.close()
      term.dispose()
      ro.disconnect()
    }
  }, [containerId, theme, fontSize])

  useEffect(() => {
    const cleanup = connect()
    return () => {
      cleanup?.()
      xtermRef.current = null
      wsRef.current = null
    }
  }, [connect])

  return (
    <div
      ref={termRef}
      style={{
        width: '100%',
        height: '100%',
        background: THEMES[theme]?.background || '#0a0c10',
        padding: '4px',
      }}
    />
  )
}