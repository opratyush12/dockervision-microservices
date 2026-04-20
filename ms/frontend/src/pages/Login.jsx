import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Anchor, Eye, EyeOff } from 'lucide-react'
import { useAuthStore } from '../stores/authStore'
import api from '../api/client'

export default function Login() {
  const [mode, setMode] = useState('login') // login | register
  const navigate = useNavigate()

  return (
    <div style={{ minHeight: '100vh', background: '#0a0c10', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg,#1d4ed8,#7c3aed)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
            <Anchor size={24} color="white" />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: '#e5e7eb', margin: 0, letterSpacing: '-0.02em' }}>
            Docker<span style={{ color: '#3b82f6' }}>Vision</span>
          </h1>
          <p style={{ fontSize: 13, color: '#4b5563', marginTop: 6 }}>Docker management platform</p>
        </div>

        {/* Tab switcher */}
        <div style={{ display: 'flex', background: '#0f1117', border: '1px solid #1e2530', borderRadius: 8, padding: 4, marginBottom: 24 }}>
          {[['login', 'Sign in'], ['register', 'Create account']].map(([m, label]) => (
            <button key={m} onClick={() => setMode(m)} style={{
              flex: 1, padding: '8px 0', borderRadius: 6, fontSize: 13, fontWeight: 500,
              cursor: 'pointer', border: 'none', transition: 'all 0.15s',
              background: mode === m ? '#141820' : 'transparent',
              color: mode === m ? '#e5e7eb' : '#6b7280',
            }}>{label}</button>
          ))}
        </div>

        {mode === 'login' ? <LoginForm onSuccess={() => navigate('/containers')} /> : <RegisterForm onSuccess={() => { setMode('login') }} />}
      </div>
    </div>
  )
}

function LoginForm({ onSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuthStore()

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      await login(username, password)
      onSuccess()
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed')
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 28px' }}>
      <div style={{ marginBottom: 16 }}>
        <label className="label">Username</label>
        <input className="input" value={username} onChange={e => setUsername(e.target.value)} autoFocus required />
      </div>
      <div style={{ marginBottom: 24, position: 'relative' }}>
        <label className="label">Password</label>
        <input className="input" type={showPw ? 'text' : 'password'} value={password}
          onChange={e => setPassword(e.target.value)} style={{ paddingRight: 40 }} required />
        <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 10, top: 24, background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }}>
          {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
      {error && <div style={{ marginBottom: 16, padding: '10px 12px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.5)', borderRadius: 6, fontSize: 13, color: '#f87171' }}>{error}</div>}
      <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', height: 40 }} disabled={loading}>
        {loading ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

function RegisterForm({ onSuccess }) {
  const [form, setForm] = useState({ username: '', email: '', password: '', workspace_name: '' })
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      const { data } = await api.post('/auth/register', form)
      setSuccess(data.message || 'Account created! Please sign in.')
      setTimeout(() => onSuccess(), 2000)
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed')
    } finally { setLoading(false) }
  }

  return (
    <form onSubmit={submit} style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 28px' }}>
      {success ? (
        <div style={{ padding: '16px', background: 'rgba(20,83,45,0.3)', border: '1px solid rgba(22,101,52,0.5)', borderRadius: 8, textAlign: 'center' }}>
          <div style={{ fontSize: 20, marginBottom: 8 }}>🎉</div>
          <div style={{ fontSize: 14, color: '#4ade80', fontWeight: 500 }}>{success}</div>
          <div style={{ fontSize: 12, color: '#4b5563', marginTop: 6 }}>Redirecting to sign in…</div>
        </div>
      ) : (
        <>
          <div style={{ marginBottom: 14 }}>
            <label className="label">Username</label>
            <input className="input" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} placeholder="johndoe" autoFocus required minLength={3} />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label className="label">Email</label>
            <input className="input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="john@example.com" required />
          </div>
          <div style={{ marginBottom: 14, position: 'relative' }}>
            <label className="label">Password</label>
            <input className="input" type={showPw ? 'text' : 'password'} value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters"
              style={{ paddingRight: 40 }} required minLength={6} />
            <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: 'absolute', right: 10, top: 24, background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }}>
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <div style={{ marginBottom: 24 }}>
            <label className="label">Workspace name <span style={{ color: '#374151', fontWeight: 400 }}>(optional)</span></label>
            <input className="input" value={form.workspace_name} onChange={e => setForm({ ...form, workspace_name: e.target.value })}
              placeholder={`${form.username || 'my'}'s workspace`} />
            <p style={{ fontSize: 11, color: '#374151', marginTop: 4 }}>A workspace is your isolated Docker environment. You can create more later.</p>
          </div>
          {error && <div style={{ marginBottom: 16, padding: '10px 12px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.5)', borderRadius: 6, fontSize: 13, color: '#f87171' }}>{error}</div>}
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', height: 40 }} disabled={loading}>
            {loading ? 'Creating account…' : 'Create account'}
          </button>
          <p style={{ fontSize: 12, color: '#374151', textAlign: 'center', marginTop: 14 }}>
            By registering you get your own workspace as admin. Invite others later.
          </p>
        </>
      )}
    </form>
  )
}
