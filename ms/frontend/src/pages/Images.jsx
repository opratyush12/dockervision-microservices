import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Trash2, Download, Search, AlertCircle, CheckCircle, Loader, X, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { formatBytes, formatDate } from '../utils/format'

export default function Images() {
  const [search, setSearch] = useState('')
  const [pullOpen, setPullOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const qc = useQueryClient()

  const { data: images = [], isLoading, refetch } = useQuery({
    queryKey: ['images'],
    queryFn: () => api.get('/api/images').then(r => r.data),
    refetchInterval: 30000,
  })

  const filtered = images.filter(img => {
    if (!search) return true
    const q = search.toLowerCase()
    return img.tags?.some(t => t.toLowerCase().includes(q)) || img.id.includes(q)
  })

  const totalSize = images.reduce((a, i) => a + (i.size || 0), 0)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Images</h1>
          <p style={{ fontSize: 12, color: '#4b5563', marginTop: 3 }}>
            {images.length} images · {formatBytes(totalSize)} total
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={() => setPullOpen(true)}>
            <Download size={14} /> Pull Image
          </button>
          <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14} /></button>
        </div>
      </div>

      {/* Search */}
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#141820', border: '1px solid #1e2530', borderRadius: 6, padding: '6px 12px', maxWidth: 300 }}>
          <Search size={13} color="#4b5563" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search images…"
            style={{ background: 'transparent', border: 'none', outline: 'none', fontSize: 13, color: '#e5e7eb', width: '100%' }} />
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <div style={{ color: '#4b5563', padding: '60px 0', textAlign: 'center' }}>Loading images…</div>
      ) : (
        <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{
            display: 'grid', gridTemplateColumns: '1fr 130px 90px 160px 80px', padding: '10px 20px',
            borderBottom: '1px solid #1e2530', fontSize: 11, color: '#4b5563', fontWeight: 500,
            textTransform: 'uppercase', letterSpacing: '0.05em'
          }}>
            {['Repository:Tag', 'ID', 'Size', 'Created', ''].map(h => <span key={h}>{h}</span>)}
          </div>

          {filtered.map(img => (
            <div key={img.full_id}
              style={{
                display: 'grid', gridTemplateColumns: '1fr 130px 90px 160px 80px', padding: '12px 20px',
                borderBottom: '1px solid #1e2530', alignItems: 'center'
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#1a2035'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
              <div>
                {img.tags?.length > 0 ? img.tags.map((t, i) => (
                  <div key={i} style={{ fontSize: 13, fontFamily: 'monospace', color: i === 0 ? '#e5e7eb' : '#6b7280' }}>{t}</div>
                )) : <span style={{ fontSize: 13, color: '#374151', fontFamily: 'monospace' }}>&lt;none&gt;:&lt;none&gt;</span>}
              </div>
              <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#4b5563' }}>{img.id}</span>
              <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#9ca3af' }}>{formatBytes(img.size)}</span>
              <span style={{ fontSize: 12, color: '#6b7280' }}>{img.created ? formatDate(img.created * 1000) : '—'}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="btn-icon" onClick={() => setDeleteTarget(img)} title="Remove image">
                  <Trash2 size={14} color="#6b7280" />
                </button>
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#374151' }}>
              {search ? 'No images match your search' : 'No images found'}
            </div>
          )}
        </div>
      )}

      {pullOpen && <PullModal onClose={() => setPullOpen(false)} onDone={() => { refetch(); setPullOpen(false) }} />}
      {deleteTarget && <DeleteModal image={deleteTarget} onClose={() => setDeleteTarget(null)} onDone={() => { refetch(); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── Delete Modal — loads usage info automatically ────────────────────────────
function DeleteModal({ image, onClose, onDone }) {
  const [force, setForce] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  // Fetch which containers are using this image
  const { data: usage, isLoading: usageLoading } = useQuery({
    queryKey: ['image-usage', image.full_id],
    queryFn: () => api.get(`/api/images/${encodeURIComponent(image.full_id)}/usage`).then(r => r.data),
  })

  // Auto-check force if image is in use
  React.useEffect(() => {
    if (usage?.in_use) setForce(true)
  }, [usage?.in_use])

  const doDelete = async () => {
    setDeleting(true)
    setError('')
    try {
      await api.delete(`/api/images/${encodeURIComponent(image.full_id)}?force=${force}`)
      toast.success('Image removed')
      onDone()
    } catch (e) {
      const msg = e.response?.data?.detail || e.message || 'Delete failed'
      setError(msg)
      setDeleting(false)
    }
  }

  const mainTag = image.tags?.[0] || image.id

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}>
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 32px', width: 440 }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 20 }}>
          <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(127,29,29,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Trash2 size={18} color="#f87171" />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#e5e7eb' }}>Remove image</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#6b7280', marginTop: 3 }}>{mainTag}</div>
          </div>
          <button className="btn-icon" style={{ marginLeft: 'auto' }} onClick={onClose}><X size={16} /></button>
        </div>

        {/* Usage warning */}
        {usageLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#0f1117', borderRadius: 8, marginBottom: 16 }}>
            <Loader size={13} color="#4b5563" />
            <span style={{ fontSize: 12, color: '#6b7280' }}>Checking container usage…</span>
          </div>
        ) : usage?.in_use ? (
          <div style={{ padding: '12px 14px', background: 'rgba(120,53,15,0.3)', border: '1px solid rgba(146,64,14,0.5)', borderRadius: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
              <AlertTriangle size={14} color="#fbbf24" />
              <span style={{ fontSize: 13, fontWeight: 500, color: '#fbbf24' }}>
                Used by {usage.containers.length} stopped container{usage.containers.length > 1 ? 's' : ''}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {usage.containers.map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', background: '#0f1117', borderRadius: 5 }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#9ca3af' }}>{c.name}</span>
                  <span style={{ fontSize: 11, color: '#374151', marginLeft: 'auto' }}>{c.state}</span>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 11, color: '#92400e', marginTop: 8, marginBottom: 0 }}>
              Force remove will delete the image even though these containers reference it. The containers will still exist but won't be able to restart.
            </p>
          </div>
        ) : (
          <p style={{ fontSize: 13, color: '#9ca3af', marginBottom: 16, lineHeight: 1.6 }}>
            This image is not used by any containers. It will be permanently removed from your system.
          </p>
        )}

        {/* Force checkbox */}
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 20, cursor: 'pointer', padding: '10px 12px', background: '#0f1117', borderRadius: 8, border: `1px solid ${force ? 'rgba(153,27,27,0.5)' : '#1e2530'}` }}>
          <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)}
            style={{ accentColor: '#ef4444', marginTop: 1, flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 500 }}>Force remove</div>
            <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2 }}>
              Required when image is used by stopped containers. Equivalent to <code style={{ fontSize: 10, background: '#1e2530', padding: '1px 4px', borderRadius: 3 }}>docker rmi -f</code>
            </div>
          </div>
        </label>

        {/* Error */}
        {error && (
          <div style={{ padding: '10px 14px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.4)', borderRadius: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
              <AlertCircle size={13} color="#f87171" />
              <span style={{ fontSize: 12, fontWeight: 500, color: '#f87171' }}>Remove failed</span>
            </div>
            <p style={{ fontSize: 11, fontFamily: 'monospace', color: '#fca5a5', margin: 0, lineHeight: 1.5 }}>{error}</p>
            {!force && error.includes('container') && (
              <button onClick={() => setForce(true)} style={{ marginTop: 8, fontSize: 11, color: '#fbbf24', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
                Try again with force enabled →
              </button>
            )}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose} disabled={deleting}>Cancel</button>
          <button onClick={doDelete} disabled={deleting || usageLoading}
            style={{
              padding: '8px 20px', borderRadius: 6, fontSize: 13, fontWeight: 500,
              cursor: deleting ? 'not-allowed' : 'pointer', border: 'none',
              background: force ? '#7f1d1d' : '#991b1b', color: '#fca5a5',
              opacity: deleting ? 0.6 : 1, transition: 'background 0.15s',
            }}
            onMouseEnter={e => { if (!deleting) e.currentTarget.style.background = '#b91c1c' }}
            onMouseLeave={e => { e.currentTarget.style.background = force ? '#7f1d1d' : '#991b1b' }}>
            {deleting ? 'Removing…' : force ? '⚡ Force remove' : 'Remove image'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Pull Modal ───────────────────────────────────────────────────────────────
function PullModal({ onClose, onDone }) {
  const [image, setImage] = useState('')
  const [tag, setTag] = useState('latest')
  const [status, setStatus] = useState('idle')
  const [errorMsg, setErrorMsg] = useState('')

  const pull = async () => {
    if (!image.trim()) { toast.error('Enter an image name'); return }
    setStatus('pulling')
    setErrorMsg('')
    try {
      await api.post('/api/images/pull/simple', {
        image: image.trim(),
        tag: tag.trim() || 'latest',
        platform: '',
      })
      setStatus('done')
      toast.success(`Pulled ${image.trim()}:${tag.trim() || 'latest'}`)
      setTimeout(() => onDone(), 1200)
    } catch (e) {
      const msg = e.response?.data?.detail || e.message || 'Pull failed'
      setStatus('error')
      setErrorMsg(msg)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}>
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 32px', width: 420 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Pull Image</h3>
          <button className="btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label className="label">Image name</label>
          <input className="input" value={image} onChange={e => setImage(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && status === 'idle' && pull()}
            placeholder="nginx, postgres, redis:7-alpine…" autoFocus />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label className="label">Tag</label>
          <input className="input" value={tag} onChange={e => setTag(e.target.value)} placeholder="latest" />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label className="label">Quick pick</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {['nginx:latest', 'redis:alpine', 'postgres:16', 'node:20-alpine', 'python:3.12-slim', 'alpine:latest', 'ubuntu:22.04', 'mysql:8'].map(img => {
              const [n, t] = img.split(':')
              return (
                <button key={img} onClick={() => { setImage(n); setTag(t) }}
                  style={{
                    padding: '3px 10px', borderRadius: 20, fontSize: 11, cursor: 'pointer',
                    border: '1px solid', borderColor: image === n ? '#2d4a7a' : '#1e2530',
                    background: image === n ? '#1e2d4a' : 'transparent',
                    color: image === n ? '#60a5fa' : '#6b7280'
                  }}>
                  {img}
                </button>
              )
            })}
          </div>
        </div>

        {status === 'pulling' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#0f1117', borderRadius: 8, marginBottom: 16 }}>
            <Loader size={14} color="#3b82f6" style={{ animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: 13, color: '#9ca3af' }}>Pulling {image}:{tag}… (may take a minute)</span>
          </div>
        )}
        {status === 'done' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'rgba(20,83,45,0.3)', border: '1px solid rgba(22,101,52,0.4)', borderRadius: 8, marginBottom: 16 }}>
            <CheckCircle size={14} color="#22c55e" />
            <span style={{ fontSize: 13, color: '#4ade80' }}>Pull complete!</span>
          </div>
        )}
        {status === 'error' && (
          <div style={{ padding: '10px 14px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.4)', borderRadius: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
              <AlertCircle size={13} color="#f87171" />
              <span style={{ fontSize: 12, fontWeight: 500, color: '#f87171' }}>Pull failed</span>
            </div>
            <p style={{ fontSize: 11, fontFamily: 'monospace', color: '#fca5a5', margin: 0 }}>{errorMsg}</p>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={pull} disabled={status === 'pulling' || !image.trim()}
            style={{ minWidth: 80, justifyContent: 'center' }}>
            {status === 'pulling' ? 'Pulling…' : 'Pull'}
          </button>
        </div>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}