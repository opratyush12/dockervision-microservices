import React, { useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { useContainers, useContainerAction } from '../hooks/useContainers'
import { useStatsStream } from '../hooks/useStatsStream'
import ContainerCard from '../components/ContainerCard/ContainerCard'
import CreateContainerForm from '../components/Forms/CreateContainerForm'
import toast from 'react-hot-toast'
import * as containerApi from '../api/containers'

const STATES = ['all', 'running', 'exited', 'paused']

export default function Containers() {
  const [showAll, setShowAll] = useState(true)
  const [filterState, setFilterState] = useState('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [batchLoading, setBatchLoading] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  const { data: containers = [], isLoading, refetch } = useContainers({ all: showAll })
  const allStats = useStatsStream()

  const filtered = containers.filter(c => {
    if (filterState !== 'all' && c.state !== filterState) return false
    if (search && !c.name.toLowerCase().includes(search.toLowerCase()) &&
        !c.image.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const running = containers.filter(c => c.state === 'running').length

  const toggleSelect = (id) => {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  const doBatch = async (action) => {
    if (!selected.size) return
    setBatchLoading(true)
    try {
      const { data } = await containerApi.batchAction(action, [...selected])
      const failed = data.results.filter(r => !r.success)
      if (failed.length === 0) toast.success(`${action} applied to ${selected.size} containers`)
      else toast.error(`${failed.length} containers failed`)
      setSelected(new Set())
      refetch()
    } catch (e) { toast.error(e.message) }
    finally { setBatchLoading(false) }
  }

  return (
    <div>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Containers</h1>
          <p style={{ fontSize: 12, color: '#4b5563', marginTop: 3 }}>
            {running} running · {containers.length} total
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14} /> Refresh</button>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={14} /> New Container
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <input
          className="input" style={{ maxWidth: 240 }}
          placeholder="Search by name or image…"
          value={search} onChange={e => setSearch(e.target.value)}
        />
        <div style={{ display: 'flex', gap: 4 }}>
          {STATES.map(s => (
            <button key={s} onClick={() => setFilterState(s)}
              style={{
                padding: '5px 12px', borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                border: '1px solid', transition: 'all 0.1s',
                background: filterState === s ? '#1e2d4a' : 'transparent',
                color: filterState === s ? '#60a5fa' : '#6b7280',
                borderColor: filterState === s ? '#2d4a7a' : '#1e2530',
              }}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: '#6b7280', marginLeft: 'auto' }}>
          <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} style={{ accentColor: '#3b82f6' }} />
          Show stopped
        </label>
      </div>

      {/* Batch toolbar */}
      {selected.size > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, padding: '10px 16px', background: '#141820', border: '1px solid #2d3a50', borderRadius: 8 }}>
          <span style={{ fontSize: 12, color: '#9ca3af' }}>{selected.size} selected</span>
          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
            {['start', 'stop', 'restart', 'remove'].map(a => (
              <button key={a} className="btn btn-ghost btn-sm" onClick={() => doBatch(a)} disabled={batchLoading}
                style={{ color: a === 'remove' ? '#f87171' : undefined }}>
                {a.charAt(0).toUpperCase() + a.slice(1)} all
              </button>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>Cancel</button>
          </div>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div style={{ textAlign: 'center', color: '#4b5563', padding: '60px 0' }}>
          <div style={{ fontSize: 14 }}>Loading containers...</div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 0' }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>📦</div>
          <div style={{ fontSize: 15, color: '#6b7280', marginBottom: 8 }}>
            {containers.length === 0 ? 'No containers yet' : 'No containers match your filter'}
          </div>
          {containers.length === 0 && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)} style={{ marginTop: 8 }}>
              <Plus size={14} /> Create your first container
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
          {filtered.map(c => (
            <div key={c.full_id || c.id} style={{ position: 'relative' }}>
              {selected.size > 0 && (
                <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 10 }}
                  onClick={e => { e.stopPropagation(); toggleSelect(c.full_id || c.id) }}>
                  <div style={{
                    width: 16, height: 16, borderRadius: 4,
                    border: `2px solid ${selected.has(c.full_id || c.id) ? '#3b82f6' : '#374151'}`,
                    background: selected.has(c.full_id || c.id) ? '#3b82f6' : 'transparent', cursor: 'pointer',
                  }} />
                </div>
              )}
              <ContainerCard container={c} liveStats={allStats} />
            </div>
          ))}
        </div>
      )}

      {/* Create container modal */}
      {showCreate && (
        <CreateContainerForm
          onClose={() => setShowCreate(false)}
          onCreated={() => refetch()}
        />
      )}
    </div>
  )
}
