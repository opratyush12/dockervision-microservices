import React, { useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Play, Square, RotateCcw, Trash2, Copy, ExternalLink } from 'lucide-react'
import { useContainer, useContainerAction } from '../hooks/useContainers'
import { useContainerStatsStream } from '../hooks/useStatsStream'
import LogViewer from '../components/LogViewer/LogViewer'
import TerminalComponent from '../components/Terminal/Terminal'
import { formatBytes, formatCpu, formatUptime, formatDate, getStatusDot, getStatusColor } from '../utils/format'

const TABS = ['Overview', 'Logs', 'Terminal', 'Mounts', 'Environment', 'Networks']

export default function ContainerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState(searchParams.get('tab') === 'terminal' ? 'Terminal' : 'Overview')

  const { data: container, isLoading } = useContainer(id)
  const { stats, history } = useContainerStatsStream(id)
  const { mutate: doAction } = useContainerAction()

  if (isLoading) return <div style={{ color:'#4b5563', padding:40 }}>Loading…</div>
  if (!container) return <div style={{ color:'#f87171', padding:40 }}>Container not found</div>

  const state = container.state
  const dotColor = getStatusDot(state)
  const stateColor = getStatusColor(state)
  const isRunning = state === 'running'
  const act = (action, opts={}) => doAction({ action, id: container.full_id||container.id, opts })

  return (
    <div>
      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:20 }}>
        <button className="btn-icon" onClick={()=>navigate('/containers')}><ArrowLeft size={16}/></button>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:'50%', background:dotColor, boxShadow:isRunning?`0 0 8px ${dotColor}60`:undefined }} />
          <h1 style={{ fontSize:18, fontWeight:600, color:'#e5e7eb', margin:0 }}>{container.name}</h1>
          <span className={`badge badge-${stateColor}`}>{state}</span>
        </div>
        <div style={{ marginLeft:'auto', display:'flex', gap:6 }}>
          {!isRunning && <button className="btn btn-ghost btn-sm" onClick={()=>act('start')}><Play size={13}/> Start</button>}
          {isRunning && <button className="btn btn-ghost btn-sm" onClick={()=>act('stop')}><Square size={13}/> Stop</button>}
          <button className="btn btn-ghost btn-sm" onClick={()=>act('restart')}><RotateCcw size={13}/> Restart</button>
          <button className="btn btn-danger btn-sm" onClick={()=>act('remove',{force:true})}><Trash2 size={13}/> Remove</button>
        </div>
      </div>

      {/* Stats strip */}
      {stats && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap:10, marginBottom:20 }}>
          {[
            ['CPU', formatCpu(stats.cpu_pct), '#3b82f6'],
            ['Memory', `${formatBytes(stats.mem_usage)} / ${formatBytes(stats.mem_limit)}`, '#a855f7'],
            ['Mem%', `${stats.mem_pct.toFixed(1)}%`, '#a855f7'],
            ['Net RX', formatBytes(stats.net_rx), '#22c55e'],
            ['Net TX', formatBytes(stats.net_tx), '#06b6d4'],
            ['PIDs', stats.pids, '#f59e0b'],
          ].map(([label,value,color])=>(
            <div key={label} style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'12px 14px' }}>
              <div style={{ fontSize:11, color:'#4b5563', marginBottom:4 }}>{label}</div>
              <div style={{ fontSize:14, fontFamily:'monospace', fontWeight:500, color }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display:'flex', gap:0, borderBottom:'1px solid #1e2530', marginBottom:20 }}>
        {TABS.map(t => (
          <button key={t} onClick={()=>setTab(t)} style={{
            padding:'8px 16px', fontSize:13, fontWeight:500, cursor:'pointer',
            background:'transparent', border:'none', color:tab===t?'#60a5fa':'#6b7280',
            borderBottom:tab===t?'2px solid #3b82f6':'2px solid transparent',
            transition:'all 0.1s', marginBottom:-1,
          }}>{t}</button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'Overview' && <OverviewTab container={container} />}
      {tab === 'Logs' && <div style={{ height:500 }}><LogViewer containerId={container.full_id||container.id} /></div>}
      {tab === 'Terminal' && (
        <div style={{ height:500, background:'#0a0c10', borderRadius:8, overflow:'hidden', border:'1px solid #1e2530' }}>
          <TerminalComponent containerId={container.full_id||container.id} />
        </div>
      )}
      {tab === 'Mounts' && <MountsTab mounts={container.mounts} />}
      {tab === 'Environment' && <EnvTab env={container.env} />}
      {tab === 'Networks' && <NetworksTab networks={container.networks} />}
    </div>
  )
}

function OverviewTab({ container }) {
  const rows = [
    ['Container ID', container.full_id || container.id, true],
    ['Image', container.image, true],
    ['Image ID', container.image_id?.slice(7,19) || '—', true],
    ['Created', container.created ? new Date(container.created).toLocaleString() : '—', false],
    ['Hostname', container.hostname || '—', false],
    ['Platform', container.platform || '—', false],
    ['Working Dir', container.working_dir || '—', false],
    ['Restart Policy', container.restart_policy?.name || '—', false],
    ['Command', (container.cmd||[]).join(' ') || '—', true],
  ]
  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
      <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'16px 20px' }}>
        <div style={{ fontSize:12, fontWeight:500, color:'#9ca3af', marginBottom:14, textTransform:'uppercase', letterSpacing:'0.05em' }}>Details</div>
        {rows.map(([k,v,mono])=>(
          <div key={k} style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
            <span style={{ fontSize:12, color:'#4b5563', minWidth:110 }}>{k}</span>
            <span style={{ fontSize:12, fontFamily:mono?'monospace':undefined, color:'#9ca3af', textAlign:'right',
              overflow:'hidden', textOverflow:'ellipsis', maxWidth:220 }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'16px 20px' }}>
        <div style={{ fontSize:12, fontWeight:500, color:'#9ca3af', marginBottom:14, textTransform:'uppercase', letterSpacing:'0.05em' }}>Ports</div>
        {container.ports?.length > 0 ? container.ports.map((p,i)=>(
          <div key={i} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
            <span style={{ fontSize:12, fontFamily:'monospace', color:'#60a5fa' }}>{p.host_ip || '0.0.0.0'}:{p.host_port}</span>
            <span style={{ fontSize:12, color:'#374151' }}>→</span>
            <span style={{ fontSize:12, fontFamily:'monospace', color:'#9ca3af' }}>{p.container_port}/{p.protocol}</span>
          </div>
        )) : <span style={{ fontSize:12, color:'#374151' }}>No port bindings</span>}
      </div>
    </div>
  )
}

function MountsTab({ mounts=[] }) {
  if (!mounts.length) return <p style={{ color:'#4b5563' }}>No mounts</p>
  return (
    <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
      {mounts.map((m,i)=>(
        <div key={i} style={{ display:'grid', gridTemplateColumns:'80px 1fr 1fr 60px', gap:16, padding:'12px 20px', borderBottom:i<mounts.length-1?'1px solid #1e2530':undefined, alignItems:'center' }}>
          <span className={`badge badge-${m.type==='bind'?'blue':'purple'}`}>{m.type}</span>
          <span style={{ fontSize:12, fontFamily:'monospace', color:'#6b7280', overflow:'hidden', textOverflow:'ellipsis' }}>{m.source}</span>
          <span style={{ fontSize:12, fontFamily:'monospace', color:'#9ca3af', overflow:'hidden', textOverflow:'ellipsis' }}>{m.destination}</span>
          <span style={{ fontSize:11, color:'#4b5563' }}>{m.mode}</span>
        </div>
      ))}
    </div>
  )
}

function EnvTab({ env=[] }) {
  if (!env.length) return <p style={{ color:'#4b5563' }}>No environment variables</p>
  return (
    <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
      {env.map((e,i)=>{
        const [k,...rest] = e.split('='); const v = rest.join('=')
        return (
          <div key={i} style={{ display:'flex', gap:16, padding:'8px 20px', borderBottom:i<env.length-1?'1px solid #1e2530':undefined }}>
            <span style={{ fontSize:12, fontFamily:'monospace', color:'#60a5fa', minWidth:200 }}>{k}</span>
            <span style={{ fontSize:12, fontFamily:'monospace', color: v.includes('***')?'#374151':'#9ca3af' }}>{v}</span>
          </div>
        )
      })}
    </div>
  )
}

function NetworksTab({ networks={} }) {
  const entries = Object.entries(networks)
  if (!entries.length) return <p style={{ color:'#4b5563' }}>No network connections</p>
  return (
    <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:12 }}>
      {entries.map(([name,info])=>(
        <div key={name} style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'16px 20px' }}>
          <div style={{ fontSize:13, fontWeight:500, color:'#e5e7eb', marginBottom:12 }}>{name}</div>
          {[['IP Address',info.ip_address],['Gateway',info.gateway],['MAC',info.mac_address]].map(([k,v])=>v&&(
            <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
              <span style={{ fontSize:11, color:'#4b5563' }}>{k}</span>
              <span style={{ fontSize:11, fontFamily:'monospace', color:'#9ca3af' }}>{v}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
