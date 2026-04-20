import React, { useState } from 'react'
import { Plus, X, Terminal as TermIcon } from 'lucide-react'
import TerminalComponent from '../components/Terminal/Terminal'

let tabCounter = 1

export default function TerminalPage() {
  const [tabs, setTabs] = useState([{ id: 1, containerId: null, label: 'Host Shell', isHost: true }])
  const [active, setActive] = useState(1)
  const [newContainerId, setNewContainerId] = useState('')

  const addExecTab = () => {
    if (!newContainerId.trim()) return
    const id = ++tabCounter
    setTabs(prev => [...prev, { id, containerId: newContainerId.trim(), label: newContainerId.trim().slice(0,12), isHost: false }])
    setActive(id)
    setNewContainerId('')
  }

  const closeTab = (tabId) => {
    setTabs(prev => {
      const remaining = prev.filter(t => t.id !== tabId)
      if (remaining.length === 0) return prev
      if (active === tabId) setActive(remaining[remaining.length-1].id)
      return remaining
    })
  }

  const activeTab = tabs.find(t => t.id === active)

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'calc(100vh - 52px - 40px)', background:'#0a0c10', borderRadius:8, overflow:'hidden', border:'1px solid #1e2530' }}>
      {/* Tab bar */}
      <div style={{ display:'flex', alignItems:'center', background:'#0f1117', borderBottom:'1px solid #1e2530', minHeight:40, overflow:'auto' }}>
        {tabs.map(tab=>(
          <div key={tab.id} onClick={()=>setActive(tab.id)} style={{
            display:'flex', alignItems:'center', gap:8, padding:'0 14px', height:40,
            cursor:'pointer', borderRight:'1px solid #1e2530', flexShrink:0,
            background:active===tab.id?'#0a0c10':'transparent',
            borderTop: active===tab.id?'2px solid #3b82f6':'2px solid transparent',
          }}>
            <TermIcon size={12} color={active===tab.id?'#3b82f6':'#4b5563'}/>
            <span style={{ fontSize:12, color:active===tab.id?'#e5e7eb':'#6b7280', fontFamily:'monospace' }}>
              {tab.label}
            </span>
            {tabs.length > 1 && (
              <button onClick={e=>{e.stopPropagation();closeTab(tab.id)}} style={{ background:'none', border:'none', cursor:'pointer', color:'#374151', padding:0, display:'flex', alignItems:'center' }}
                onMouseEnter={e=>e.target.style.color='#9ca3af'} onMouseLeave={e=>e.target.style.color='#374151'}>
                <X size={11}/>
              </button>
            )}
          </div>
        ))}
        <div style={{ display:'flex', alignItems:'center', gap:6, padding:'0 12px', marginLeft:'auto', flexShrink:0 }}>
          <input value={newContainerId} onChange={e=>setNewContainerId(e.target.value)}
            onKeyDown={e=>e.key==='Enter'&&addExecTab()}
            placeholder="Container ID or name…"
            style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:5, padding:'3px 8px',
              fontSize:11, color:'#9ca3af', fontFamily:'monospace', width:180, outline:'none' }} />
          <button className="btn-icon" onClick={addExecTab} style={{ padding:5 }} title="Open exec terminal">
            <Plus size={14}/>
          </button>
        </div>
      </div>

      {/* Terminal panel */}
      <div style={{ flex:1, position:'relative', overflow:'hidden' }}>
        {tabs.map(tab=>(
          <div key={tab.id} style={{ position:'absolute', inset:0, display:active===tab.id?'block':'none' }}>
            <TerminalComponent
              containerId={tab.isHost ? '__host__' : tab.containerId}
              theme="dark"
              fontSize={13}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
