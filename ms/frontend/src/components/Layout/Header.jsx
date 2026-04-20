import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Terminal, Search, LogOut, ChevronDown } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { useUIStore } from '../../stores/uiStore'
import { pingDaemon } from '../../api/system'
import { useQuery } from '@tanstack/react-query'

export default function Header() {
  const { user, logout } = useAuthStore()
  const { notifications, clearNotifications } = useUIStore()
  const [showNotif, setShowNotif] = useState(false)
  const navigate = useNavigate()

  const { data: ping } = useQuery({
    queryKey: ['ping'],
    queryFn: () => pingDaemon().then(r => r.data),
    refetchInterval: 15000,
  })

  return (
    <header style={{
      height: 52, minHeight: 52, background: '#0f1117',
      borderBottom: '1px solid #1e2530',
      display: 'flex', alignItems: 'center',
      padding: '0 20px', gap: 12, zIndex: 10,
    }}>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, maxWidth: 400 }}>
        <Search size={14} color="#4b5563" />
        <input
          className="input"
          style={{ background: 'transparent', border: 'none', padding: '4px 0', fontSize: 13 }}
          placeholder="Search containers, images..."
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '3px 8px', borderRadius: 4,
          background: ping?.status === 'ok' ? 'rgba(20,83,45,0.3)' : 'rgba(127,29,29,0.3)',
          border: `1px solid ${ping?.status === 'ok' ? 'rgba(22,101,52,0.4)' : 'rgba(153,27,27,0.4)'}`,
        }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: ping?.status === 'ok' ? '#22c55e' : '#ef4444' }} />
          <span style={{ fontSize: 11, color: ping?.status === 'ok' ? '#4ade80' : '#f87171', fontFamily: 'monospace' }}>
            {ping?.status === 'ok' ? `API v${ping.api_version}` : 'Disconnected'}
          </span>
        </div>

        <button className="btn-icon" onClick={() => navigate('/terminal')} title="Terminal">
          <Terminal size={16} />
        </button>

        <div style={{ position: 'relative' }}>
          <button className="btn-icon" onClick={() => setShowNotif(!showNotif)}>
            <Bell size={16} />
            {notifications.length > 0 && (
              <span style={{
                position: 'absolute', top: 2, right: 2,
                width: 8, height: 8, borderRadius: '50%',
                background: '#ef4444', border: '2px solid #0f1117'
              }} />
            )}
          </button>
          {showNotif && (
            <div style={{
              position: 'absolute', right: 0, top: 36, width: 320,
              background: '#141820', border: '1px solid #1e2530', borderRadius: 8,
              zIndex: 100, maxHeight: 360, overflow: 'auto',
            }}>
              <div style={{ padding: '10px 14px', borderBottom: '1px solid #1e2530', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500 }}>Events</span>
                <button className="btn-ghost btn-sm" onClick={clearNotifications}>Clear</button>
              </div>
              {notifications.length === 0
                ? <div style={{ padding: '20px 14px', color: '#4b5563', fontSize: 12, textAlign: 'center' }}>No events</div>
                : notifications.slice(0, 20).map((n, i) => (
                  <div key={i} style={{ padding: '8px 14px', borderBottom: '1px solid #1e2530', fontSize: 12 }}>
                    <span style={{ color: '#f87171', fontFamily: 'monospace' }}>{n.Action}</span>
                    <span style={{ color: '#6b7280', marginLeft: 6 }}>{n.Actor?.Attributes?.name || n.Actor?.ID?.slice(0, 12)}</span>
                  </div>
                ))
              }
            </div>
          )}
        </div>

        <div style={{ width: 1, height: 20, background: '#1e2530', margin: '0 4px' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 28, height: 28, borderRadius: '50%',
            background: '#1e3a5f', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 11, fontWeight: 600, color: '#60a5fa',
          }}>
            {(user?.username || 'U')[0].toUpperCase()}
          </div>
          <span style={{ fontSize: 13, color: '#9ca3af' }}>{user?.username}</span>
          <span style={{ fontSize: 10, color: '#4b5563', background: '#1a2035', padding: '2px 6px', borderRadius: 4 }}>
            {user?.role}
          </span>
        </div>

        <button className="btn-icon" onClick={logout} title="Logout">
          <LogOut size={15} />
        </button>
      </div>
    </header>
  )
}
