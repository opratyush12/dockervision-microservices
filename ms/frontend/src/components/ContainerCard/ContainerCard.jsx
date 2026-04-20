import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, Square, RotateCcw, Trash2, Terminal, FileText, Pause, MoreHorizontal } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useContainerAction } from '../../hooks/useContainers'
import { formatBytes, formatCpu, formatBytesPerSec, formatUptime, getStatusDot } from '../../utils/format'

const SPARK_W = 60
const SPARK_H = 24

function Sparkline({ data, color = '#3b82f6', max = 100 }) {
  if (!data || data.length < 2) return <div style={{ width: SPARK_W, height: SPARK_H }} />
  const pts = data.slice(-SPARK_W)
  const step = SPARK_W / (pts.length - 1)
  const peak = Math.max(...pts, 1)
  const scale = SPARK_H / peak
  const points = pts.map((v, i) => `${i * step},${SPARK_H - v * scale}`).join(' ')
  return (
    <svg width={SPARK_W} height={SPARK_H} style={{ overflow: 'visible' }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default function ContainerCard({ container, liveStats }) {
  const [hovered, setHovered] = useState(false)
  const navigate = useNavigate()
  const { mutate: doAction, isPending } = useContainerAction()

  const state = container.state || 'unknown'
  const isRunning = state === 'running'
  const isPaused = state === 'paused'
  const dotColor = getStatusDot(state)

  const stats = liveStats?.[container.id]
  const cpuHistory = stats ? [stats.cpu_pct] : []
  const memPct = stats?.mem_pct || 0

  const act = (action, opts = {}) => (e) => {
    e.stopPropagation()
    doAction({ action, id: container.full_id || container.id, opts })
  }

  return (
    <div
      style={{ position: 'relative', cursor: 'pointer' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => navigate(`/containers/${container.full_id || container.id}`)}
    >
      <motion.div
        whileHover={{ y: -2, borderColor: '#2d3a50' }}
        transition={{ duration: 0.15 }}
        style={{
          background: '#141820', border: '1px solid #1e2530',
          borderRadius: 10, padding: '14px 16px',
          userSelect: 'none',
        }}
      >
        {/* Top row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: dotColor, flexShrink: 0,
              boxShadow: isRunning ? `0 0 6px ${dotColor}60` : 'none' }} />
            <span style={{ fontSize: 11, color: dotColor, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {state}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 2 }} onClick={e => e.stopPropagation()}>
            {!isRunning && !isPaused && (
              <button className="btn-icon" style={{ padding: 4 }} onClick={act('start')} title="Start">
                <Play size={13} color="#22c55e" />
              </button>
            )}
            {isRunning && (
              <button className="btn-icon" style={{ padding: 4 }} onClick={act('pause')} title="Pause">
                <Pause size={13} />
              </button>
            )}
            {isPaused && (
              <button className="btn-icon" style={{ padding: 4 }} onClick={act('unpause')} title="Unpause">
                <Play size={13} color="#f59e0b" />
              </button>
            )}
            {(isRunning || isPaused) && (
              <button className="btn-icon" style={{ padding: 4 }} onClick={act('stop')} title="Stop">
                <Square size={13} color="#ef4444" />
              </button>
            )}
            <button className="btn-icon" style={{ padding: 4 }} onClick={act('restart')} title="Restart">
              <RotateCcw size={13} />
            </button>
            <button className="btn-icon" style={{ padding: 4 }} onClick={act('remove', { force: true })} title="Remove">
              <Trash2 size={13} color="#6b7280" />
            </button>
          </div>
        </div>

        {/* Name */}
        <div style={{ fontWeight: 600, fontSize: 14, color: '#e5e7eb', marginBottom: 3,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {container.name}
        </div>
        <div style={{ fontSize: 11, color: '#4b5563', fontFamily: 'monospace',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 12 }}>
          {container.image}
        </div>

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
          {[
            { label: 'CPU', value: stats ? formatCpu(stats.cpu_pct) : '—', color: '#3b82f6' },
            { label: 'MEM', value: stats ? `${memPct.toFixed(0)}%` : '—', color: '#a855f7' },
            { label: 'NET↑', value: stats ? formatBytes(stats.net_tx) : '—', color: '#06b6d4' },
            { label: 'NET↓', value: stats ? formatBytes(stats.net_rx) : '—', color: '#22c55e' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: '#4b5563', marginBottom: 2 }}>{label}</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 500, color }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Ports */}
        {container.ports?.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {container.ports.slice(0, 3).map((p, i) => (
              <span key={i} style={{ fontSize: 10, fontFamily: 'monospace', color: '#6b7280',
                background: '#0f1117', border: '1px solid #1e2530', borderRadius: 3, padding: '1px 5px' }}>
                {p.host_port}:{p.container_port}
              </span>
            ))}
            {container.ports.length > 3 && (
              <span style={{ fontSize: 10, color: '#4b5563' }}>+{container.ports.length - 3}</span>
            )}
          </div>
        )}
      </motion.div>

      {/* Hover overlay */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            onClick={e => e.stopPropagation()}
            style={{
              position: 'absolute', left: 0, right: 0, top: '100%', marginTop: 4,
              background: '#141820', border: '1px solid #2d3a50',
              borderRadius: 10, padding: '14px 16px', zIndex: 50,
              boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
            }}
          >
            <HoverDetail container={container} stats={stats} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function HoverDetail({ container, stats }) {
  const navigate = useNavigate()
  const rows = [
    ['ID', container.id],
    ['Uptime', container.started_at ? formatUptime(container.started_at) : '—'],
    stats && ['CPU', `${stats.cpu_pct?.toFixed(2)}%`],
    stats && ['Memory', `${formatBytes(stats.mem_usage)} / ${formatBytes(stats.mem_limit)}`],
    container.networks && ['Networks', Object.keys(container.networks).join(', ') || '—'],
    container.restart_policy?.name !== 'no' && ['Restart', container.restart_policy?.name],
    stats && ['PIDs', stats.pids],
  ].filter(Boolean)

  return (
    <>
      <div style={{ marginBottom: 10 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span style={{ fontSize: 11, color: '#4b5563' }}>{k}</span>
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#9ca3af', maxWidth: 160,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, borderTop: '1px solid #1e2530', paddingTop: 10 }}>
        <button className="btn btn-ghost btn-sm" style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => navigate(`/containers/${container.full_id || container.id}`)}>
          <FileText size={12} /> Inspect
        </button>
        <button className="btn btn-ghost btn-sm" style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => navigate(`/containers/${container.full_id || container.id}?tab=terminal`)}>
          <Terminal size={12} /> Shell
        </button>
      </div>
    </>
  )
}
