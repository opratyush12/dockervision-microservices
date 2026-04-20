import React, { useRef, useEffect, useState } from 'react'
import { Search, Download, Trash2, PauseCircle, PlayCircle } from 'lucide-react'
import { useLogStream } from '../../hooks/useLogStream'

export default function LogViewer({ containerId }) {
  const [paused, setPaused] = useState(false)
  const [search, setSearch] = useState('')
  const { lines, connected, clear } = useLogStream(containerId, { tail: 300 })
  const bottomRef = useRef(null)

  const displayed = search ? lines.filter(l => l.toLowerCase().includes(search.toLowerCase())) : lines

  useEffect(() => {
    if (!paused) bottomRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [displayed.length, paused])

  const download = () => {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${containerId}-logs.txt` }).click()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#090b0e', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#0f1117', borderBottom: '1px solid #1e2530', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, maxWidth: 280, background: '#141820', border: '1px solid #1e2530', borderRadius: 6, padding: '4px 10px' }}>
          <Search size={12} color="#4b5563" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter logs..." style={{ background: 'transparent', border: 'none', outline: 'none', fontSize: 12, color: '#e5e7eb', fontFamily: 'monospace', width: '100%' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 4 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: connected ? '#22c55e' : '#ef4444' }} />
          <span style={{ fontSize: 11, color: '#6b7280' }}>{connected ? 'Live' : 'Off'}</span>
          <span style={{ fontSize: 11, color: '#374151', margin: '0 2px' }}>·</span>
          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#4b5563' }}>{displayed.length} lines</span>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          <button className="btn-icon" onClick={() => setPaused(!paused)}>{paused ? <PlayCircle size={15} color="#22c55e" /> : <PauseCircle size={15} />}</button>
          <button className="btn-icon" onClick={clear}><Trash2 size={14} /></button>
          <button className="btn-icon" onClick={download}><Download size={14} /></button>
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '8px 0' }}>
        {displayed.map((line, i) => (
          <div key={i} style={{ display: 'flex', padding: '1px 16px', lineHeight: '18px' }}>
            <span style={{ fontSize: 10, color: '#2d3748', fontFamily: 'monospace', minWidth: 36, paddingRight: 12, paddingTop: 1 }}>{i + 1}</span>
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: line.includes('ERROR') || line.includes('error') ? '#f87171' : line.includes('WARN') || line.includes('warn') ? '#fbbf24' : '#6b7280', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{line}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
