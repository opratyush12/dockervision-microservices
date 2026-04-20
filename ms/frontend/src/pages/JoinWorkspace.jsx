import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Anchor, CheckCircle, AlertCircle, Users } from 'lucide-react'
import api from '../api/client'
import { useAuthStore } from '../stores/authStore'

export default function JoinWorkspace() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, refreshMe } = useAuthStore()
  const [info, setInfo] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | joining | done | error
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`/api/workspaces/invite/${token}`)
      .then(r => { setInfo(r.data); setStatus('ready') })
      .catch(e => { setError(e.response?.data?.detail || 'Invalid invitation'); setStatus('error') })
  }, [token])

  const join = async () => {
    if (!isAuthenticated) {
      // Save token to localStorage so we can complete after login
      localStorage.setItem('pending_invite', token)
      navigate('/login')
      return
    }
    setStatus('joining')
    try {
      const { data } = await api.post(`/api/workspaces/invite/${token}/accept`)
      await refreshMe()
      setStatus('done')
      setTimeout(() => navigate('/containers'), 2000)
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to join')
      setStatus('error')
    }
  }

  const ROLE_COLORS = {
    admin:    '#a78bfa',
    operator: '#60a5fa',
    viewer:   '#4ade80',
  }

  return (
    <div style={{ minHeight:'100vh', background:'#0a0c10', display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
      <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:12, padding:'40px 36px', width:400, textAlign:'center' }}>
        <div style={{ width:52, height:52, borderRadius:14, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
          <Anchor size={24} color="white" />
        </div>

        {status === 'loading' && <div style={{ color:'#4b5563' }}>Checking invitation…</div>}

        {status === 'ready' && info && (
          <>
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:11, color:'#4b5563', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.05em' }}>You're invited to join</div>
              <div style={{ fontSize:22, fontWeight:700, color:'#e5e7eb', marginBottom:8 }}>{info.workspace_name}</div>
              <div style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'4px 12px', borderRadius:20,
                background:'rgba(59,130,246,0.15)', border:'1px solid rgba(59,130,246,0.3)' }}>
                <Users size={12} color="#60a5fa"/>
                <span style={{ fontSize:12, color: ROLE_COLORS[info.role] || '#9ca3af', fontWeight:500 }}>
                  Join as {info.role}
                </span>
              </div>
            </div>

            {!isAuthenticated ? (
              <>
                <p style={{ fontSize:13, color:'#9ca3af', marginBottom:20 }}>
                  You need to sign in or create an account first to accept this invitation.
                </p>
                <div style={{ display:'flex', gap:8 }}>
                  <button className="btn btn-ghost" style={{ flex:1, justifyContent:'center' }}
                    onClick={() => { localStorage.setItem('pending_invite', token); navigate('/login') }}>
                    Sign in
                  </button>
                  <button className="btn btn-primary" style={{ flex:1, justifyContent:'center' }}
                    onClick={() => { localStorage.setItem('pending_invite', token); navigate('/login') }}>
                    Register
                  </button>
                </div>
              </>
            ) : (
              <button className="btn btn-primary" onClick={join} style={{ width:'100%', justifyContent:'center', height:42 }}>
                Accept invitation
              </button>
            )}
          </>
        )}

        {status === 'joining' && (
          <div style={{ color:'#9ca3af' }}>Joining workspace…</div>
        )}

        {status === 'done' && (
          <div>
            <CheckCircle size={40} color="#22c55e" style={{ margin:'0 auto 16px' }} />
            <div style={{ fontSize:16, fontWeight:600, color:'#e5e7eb', marginBottom:8 }}>Welcome aboard!</div>
            <div style={{ fontSize:13, color:'#6b7280' }}>Redirecting to your workspace…</div>
          </div>
        )}

        {status === 'error' && (
          <div>
            <AlertCircle size={40} color="#ef4444" style={{ margin:'0 auto 16px' }} />
            <div style={{ fontSize:16, fontWeight:600, color:'#e5e7eb', marginBottom:8 }}>Invitation invalid</div>
            <div style={{ fontSize:13, color:'#f87171', marginBottom:20 }}>{error}</div>
            <button className="btn btn-ghost" onClick={() => navigate('/')} style={{ width:'100%', justifyContent:'center' }}>
              Go home
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
