import React, { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Box, Image, HardDrive, Network, Layers, Monitor, Terminal, ClipboardList, Settings, ChevronLeft, ChevronRight, Anchor, Users, ChevronDown, Plus } from 'lucide-react'
import { useUIStore } from '../../stores/uiStore'
import { useAuthStore } from '../../stores/authStore'

const NAV = [
  { to: '/containers', icon: Box,           label: 'Containers' },
  { to: '/images',     icon: Image,         label: 'Images' },
  { to: '/volumes',    icon: HardDrive,     label: 'Volumes' },
  { to: '/networks',   icon: Network,       label: 'Networks' },
  { to: '/compose',    icon: Layers,        label: 'Compose' },
  null,
  { to: '/system',     icon: Monitor,       label: 'System' },
  { to: '/terminal',   icon: Terminal,      label: 'Terminal' },
  { to: '/audit',      icon: ClipboardList, label: 'Audit Log' },
  null,
  { to: '/workspace',  icon: Users,         label: 'Workspace' },
  { to: '/settings',   icon: Settings,      label: 'Settings' },
]

export default function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUIStore()
  const { user, activeWorkspaceId, setActiveWorkspace, getActiveWorkspace } = useAuthStore()
  const [wsOpen, setWsOpen] = useState(false)
  const navigate = useNavigate()
  const W = sidebarCollapsed ? 52 : 200
  const activeWs = getActiveWorkspace()

  return (
    <aside style={{
      width: W, minWidth: W, height: '100vh',
      background: '#0f1117', borderRight: '1px solid #1e2530',
      display: 'flex', flexDirection: 'column',
      transition: 'width 0.2s ease, min-width 0.2s ease',
      overflow: 'hidden',
    }}>
      {/* Logo */}
      <div style={{ height:52, display:'flex', alignItems:'center', padding: sidebarCollapsed ? '0 14px' : '0 16px', borderBottom:'1px solid #1e2530', gap:10, overflow:'hidden' }}>
        <div style={{ width:28, height:28, borderRadius:8, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
          <Anchor size={14} color="white" />
        </div>
        {!sidebarCollapsed && (
          <span style={{ fontSize:15, fontWeight:600, color:'#e5e7eb', letterSpacing:'-0.01em', whiteSpace:'nowrap' }}>
            Docker<span style={{ color:'#3b82f6' }}>Vision</span>
          </span>
        )}
      </div>

      {/* Workspace switcher */}
      {!sidebarCollapsed && user?.workspaces?.length > 0 && (
        <div style={{ padding:'8px 8px 0', position:'relative' }}>
          <button onClick={() => setWsOpen(!wsOpen)} style={{
            width:'100%', display:'flex', alignItems:'center', gap:8, padding:'7px 10px',
            background:'#141820', border:'1px solid #1e2530', borderRadius:8,
            cursor:'pointer', color:'#e5e7eb', fontSize:12, fontWeight:500,
          }}>
            <div style={{ width:20, height:20, borderRadius:5, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:700, color:'white', flexShrink:0 }}>
              {activeWs?.name?.[0]?.toUpperCase() || 'W'}
            </div>
            <span style={{ flex:1, textAlign:'left', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
              {activeWs?.name || 'Select workspace'}
            </span>
            <ChevronDown size={12} color="#4b5563" />
          </button>

          {wsOpen && (
            <div style={{ position:'absolute', left:8, right:8, top:'100%', zIndex:100, background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden', boxShadow:'0 8px 24px rgba(0,0,0,0.5)' }}>
              {user.workspaces.map(ws => (
                <div key={ws.id} onClick={() => { setActiveWorkspace(ws.id); setWsOpen(false) }}
                  style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 12px', cursor:'pointer',
                    background: ws.id === activeWorkspaceId ? '#1e2d4a' : 'transparent',
                    borderBottom:'1px solid #1e2530' }}
                  onMouseEnter={e=>{ if(ws.id!==activeWorkspaceId) e.currentTarget.style.background='#1a2035' }}
                  onMouseLeave={e=>{ if(ws.id!==activeWorkspaceId) e.currentTarget.style.background='transparent' }}>
                  <div style={{ width:18, height:18, borderRadius:4, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, fontWeight:700, color:'white' }}>
                    {ws.name[0].toUpperCase()}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:12, color: ws.id===activeWorkspaceId?'#60a5fa':'#e5e7eb', fontWeight:500 }}>{ws.name}</div>
                    <div style={{ fontSize:10, color:'#4b5563' }}>{ws.role}</div>
                  </div>
                  {ws.id === activeWorkspaceId && <div style={{ width:6, height:6, borderRadius:'50%', background:'#3b82f6' }} />}
                </div>
              ))}
              <div onClick={() => { setWsOpen(false); navigate('/workspace') }}
                style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 12px', cursor:'pointer', color:'#60a5fa', fontSize:12 }}
                onMouseEnter={e=>e.currentTarget.style.background='#1a2035'}
                onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                <Plus size={13}/> Create workspace
              </div>
            </div>
          )}
        </div>
      )}

      {/* Nav */}
      <nav style={{ flex:1, padding:'8px 6px', overflowY:'auto', overflowX:'hidden', marginTop:4 }}>
        {NAV.map((item, i) => {
          if (!item) return <div key={i} style={{ height:1, background:'#1e2530', margin:'6px 0' }} />
          const Icon = item.icon
          return (
            <NavLink key={item.to} to={item.to} style={({ isActive }) => ({
              display:'flex', alignItems:'center', gap:10,
              padding: sidebarCollapsed ? '8px 10px' : '7px 10px',
              borderRadius:6, marginBottom:2,
              color: isActive ? '#60a5fa' : '#6b7280',
              background: isActive ? '#1e2d4a' : 'transparent',
              textDecoration:'none', fontSize:13, fontWeight: isActive ? 500 : 400,
              transition:'all 0.1s', whiteSpace:'nowrap', overflow:'hidden',
              justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
            })}>
              {({ isActive }) => (
                <>
                  <Icon size={16} strokeWidth={isActive ? 2 : 1.5} style={{ flexShrink:0 }} />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      <button onClick={toggleSidebar} style={{
        display:'flex', alignItems:'center', justifyContent: sidebarCollapsed ? 'center' : 'flex-end',
        padding:'10px 12px', background:'transparent', border:'none',
        color:'#4b5563', cursor:'pointer', borderTop:'1px solid #1e2530', width:'100%',
      }}
        onMouseEnter={e=>e.target.style.color='#9ca3af'}
        onMouseLeave={e=>e.target.style.color='#4b5563'}>
        {sidebarCollapsed ? <ChevronRight size={14}/> : <ChevronLeft size={14}/>}
      </button>
    </aside>
  )
}
