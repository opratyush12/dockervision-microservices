import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Users, User, Shield, Plus, Trash2, Edit2, X, Check, Key, AlertCircle, Eye, EyeOff, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuthStore } from '../stores/authStore'
import { formatDate } from '../utils/format'
import { useNavigate } from 'react-router-dom'
//import { useAuthStore } from '../stores/authStore'

const ROLE_COLORS = {
  admin: { bg: 'rgba(109,40,217,0.2)', border: 'rgba(139,92,246,0.4)', text: '#a78bfa' },
  operator: { bg: 'rgba(30,58,138,0.2)', border: 'rgba(59,130,246,0.4)', text: '#60a5fa' },
  viewer: { bg: 'rgba(20,83,45,0.2)', border: 'rgba(34,197,94,0.4)', text: '#4ade80' },
}

const ROLE_PERMISSIONS = {
  admin: ['View everything', 'Start/stop/create/remove containers', 'Pull/remove images', 'System prune', 'Manage users', 'Host terminal'],
  operator: ['View everything', 'Start/stop/create/remove containers', 'Pull/remove images', 'Manage alert rules'],
  viewer: ['View containers, images, volumes, networks', 'View logs and stats'],
}

function RoleBadge({ role }) {
  const c = ROLE_COLORS[role] || ROLE_COLORS.viewer
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 4,
      fontSize: 11, fontWeight: 500, background: c.bg, border: `1px solid ${c.border}`, color: c.text
    }}>
      {role === 'admin' && <Shield size={10} />}
      {role}
    </span>
  )
}

export default function Settings() {
  const { user: me } = useAuthStore()
  const [activeTab, setActiveTab] = useState('users')
  const isAdmin = me?.role === 'admin'

  const TABS = [
    { id: 'users', label: 'Users', icon: Users, adminOnly: true },
    { id: 'profile', label: 'Profile', icon: User, adminOnly: false },
  ]

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Settings</h1>
        <p style={{ fontSize: 12, color: '#4b5563', marginTop: 3 }}>Manage users and your profile</p>
      </div>

      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid #1e2530', marginBottom: 24, gap: 0 }}>
        {TABS.filter(t => !t.adminOnly || isAdmin).map(t => {
          const Icon = t.icon
          return (
            <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px',
              background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 500,
              color: activeTab === t.id ? '#60a5fa' : '#6b7280',
              borderBottom: activeTab === t.id ? '2px solid #3b82f6' : '2px solid transparent',
              marginBottom: -1, transition: 'all 0.1s',
            }}>
              <Icon size={14} />
              {t.label}
            </button>
          )
        })}
      </div>

      {activeTab === 'users' && isAdmin && <UsersTab me={me} />}
      {activeTab === 'profile' && <ProfileTab me={me} />}
    </div>
  )
}

// ─── Users Tab (admin only) ───────────────────────────────────────────────────
function UsersTab({ me }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { getActiveWorkspace } = useAuthStore()
  const ws = getActiveWorkspace()
  const [showInvite, setShowInvite] = useState(false)
  const [editMember, setEditMember] = useState(null)

  const { data: members = [], isLoading, refetch } = useQuery({
    queryKey: ['workspace-members', ws?.id],
    queryFn: () => api.get(`/api/workspaces/${ws?.id}/members`).then(r => r.data),
    enabled: !!ws?.id,
  })

  const removeMut = useMutation({
    mutationFn: (memberId) => api.delete(`/api/workspaces/${ws?.id}/members/${memberId}`),
    onSuccess: () => { toast.success('Member removed'); qc.invalidateQueries(['workspace-members', ws?.id]) },
    onError: (e) => toast.error(e.response?.data?.detail || e.message),
  })

  const updateRoleMut = useMutation({
    mutationFn: ({ memberId, role }) => api.patch(`/api/workspaces/${ws?.id}/members/${memberId}`, { role }),
    onSuccess: () => { toast.success('Role updated'); qc.invalidateQueries(['workspace-members', ws?.id]); setEditMember(null) },
    onError: (e) => toast.error(e.response?.data?.detail || e.message),
  })

  if (!ws) return (
    <div style={{ textAlign: 'center', padding: '60px 20px', color: '#4b5563' }}>
      No workspace selected
    </div>
  )

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 500 }}>{ws.name}</div>
          <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
            {members.length} member{members.length !== 1 ? 's' : ''} · your role: <RoleBadge role={ws.role} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={13} /></button>
          {ws.role === 'admin' && (
            <button className="btn btn-primary" onClick={() => setShowInvite(true)}>
              <Plus size={13} /> Invite Member
            </button>
          )}
        </div>
      </div>

      {/* Members table */}
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 8, overflow: 'hidden', marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 100px 160px 80px', padding: '10px 20px',
          borderBottom: '1px solid #1e2530', fontSize: 11, color: '#4b5563', fontWeight: 500,
          textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {['Member', 'Email', 'Role', 'Joined', ''].map(h => <span key={h}>{h}</span>)}
        </div>

        {isLoading ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: '#4b5563' }}>Loading members…</div>
        ) : members.length === 0 ? (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: '#374151' }}>No members yet</div>
        ) : members.map(m => (
          <div key={m.id} style={{ display: 'grid', gridTemplateColumns: '1fr 180px 100px 160px 80px',
            padding: '12px 20px', borderBottom: '1px solid #1e2530', alignItems: 'center' }}
            onMouseEnter={e => e.currentTarget.style.background = '#1a2035'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center',
                justifyContent: 'center', fontSize: 12, fontWeight: 600, flexShrink: 0,
                background: m.role === 'admin' ? 'rgba(109,40,217,0.3)' : m.role === 'operator' ? 'rgba(30,58,138,0.3)' : 'rgba(20,83,45,0.3)',
                color: m.role === 'admin' ? '#a78bfa' : m.role === 'operator' ? '#60a5fa' : '#4ade80',
              }}>
                {m.username[0].toUpperCase()}
              </div>
              <div style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb', display: 'flex', alignItems: 'center', gap: 6 }}>
                {m.username}
                {m.user_id === me?.id && (
                  <span style={{ fontSize: 10, color: '#4b5563', background: '#1e2530', padding: '1px 5px', borderRadius: 3 }}>you</span>
                )}
              </div>
            </div>

            <span style={{ fontSize: 12, color: '#6b7280', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.email}</span>
            <RoleBadge role={m.role} />
            <span style={{ fontSize: 12, color: '#4b5563' }}>{m.joined_at ? formatDate(m.joined_at) : '—'}</span>

            <div style={{ display: 'flex', gap: 4 }}>
              {ws.role === 'admin' && m.user_id !== me?.id && (
                <>
                  <button className="btn-icon" title="Change role" onClick={() => setEditMember(m)}>
                    <Edit2 size={13} />
                  </button>
                  <button className="btn-icon" title="Remove from workspace"
                    onClick={() => { if (window.confirm(`Remove ${m.username} from workspace?`)) removeMut.mutate(m.id) }}
                    style={{ color: '#ef4444' }}>
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Role permissions reference */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 12, color: '#4b5563', fontWeight: 500, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Role permissions
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {Object.entries(ROLE_PERMISSIONS).map(([role, perms]) => {
            const c = ROLE_COLORS[role]
            return (
              <div key={role} style={{ background: '#141820', border: `1px solid ${c.border}`, borderRadius: 8, padding: '14px 16px' }}>
                <div style={{ marginBottom: 10 }}><RoleBadge role={role} /></div>
                {perms.map(p => (
                  <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                    <Check size={11} color={c.text} style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: 12, color: '#9ca3af' }}>{p}</span>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      {/* Edit role modal */}
      {editMember && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}>
          <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 32px', width: 380 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Change role: {editMember.username}</h3>
              <button className="btn-icon" onClick={() => setEditMember(null)}><X size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 20 }}>
              {['viewer', 'operator', 'admin'].map(r => {
                const c = ROLE_COLORS[r]
                return (
                  <div key={r} onClick={() => updateRoleMut.mutate({ memberId: editMember.id, role: r })}
                    style={{ padding: '12px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
                      border: `1px solid ${editMember.role === r ? c.border : '#1e2530'}`,
                      background: editMember.role === r ? c.bg : 'transparent', transition: 'all 0.15s' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: editMember.role === r ? c.text : '#6b7280' }}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </div>
                    <div style={{ fontSize: 10, color: '#4b5563', marginTop: 3 }}>
                      {r === 'viewer' ? 'Read only' : r === 'operator' ? 'Can modify' : 'Full access'}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Invite modal */}
      {showInvite && <InviteModal workspaceId={ws.id} onClose={() => setShowInvite(false)} onDone={() => { refetch(); setShowInvite(false) }} />}
    </div>
  )
}

function InviteModal({ workspaceId, onClose, onDone }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const send = async () => {
    if (!email.trim()) { toast.error('Enter an email address'); return }
    setLoading(true); setError('')
    try {
      const { data } = await api.post(`/api/workspaces/${workspaceId}/invite`, { email: email.trim(), role })
      setResult(data)
      // Auto-copy invite link
      const link = `${window.location.origin}/join/${data.token}`
      navigator.clipboard.writeText(link).catch(() => {})
      toast.success(data.email_sent ? `Email sent to ${email}` : 'Invite link copied to clipboard')
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    } finally { setLoading(false) }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}>
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 32px', width: 420 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Invite to workspace</h3>
          <button className="btn-icon" onClick={onClose}><X size={16} /></button>
        </div>

        {!result ? (
          <>
            <div style={{ marginBottom: 14 }}>
              <label className="label">Email address</label>
              <input className="input" value={email} onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && send()} placeholder="colleague@company.com" autoFocus />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label className="label">Role</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {['viewer', 'operator', 'admin'].map(r => {
                  const c = ROLE_COLORS[r]
                  return (
                    <div key={r} onClick={() => setRole(r)}
                      style={{ padding: '10px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
                        border: `1px solid ${role === r ? c.border : '#1e2530'}`,
                        background: role === r ? c.bg : 'transparent' }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: role === r ? c.text : '#6b7280' }}>
                        {r.charAt(0).toUpperCase() + r.slice(1)}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            {error && (
              <div style={{ marginBottom: 14, padding: '10px 12px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.4)', borderRadius: 6, fontSize: 12, color: '#f87171' }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" onClick={send} disabled={loading} style={{ minWidth: 100, justifyContent: 'center' }}>
                {loading ? 'Sending…' : 'Send invite'}
              </button>
            </div>
          </>
        ) : (
          <div>
            <div style={{ padding: '16px', background: 'rgba(20,83,45,0.3)', border: '1px solid rgba(22,101,52,0.4)', borderRadius: 8, marginBottom: 16, textAlign: 'center' }}>
              <Check size={24} color="#22c55e" style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 14, fontWeight: 500, color: '#4ade80', marginBottom: 4 }}>
                {result.email_sent ? 'Invitation email sent!' : 'Invite link created!'}
              </div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                {result.email_sent
                  ? `An email was sent to ${result.email}`
                  : 'SMTP not configured — share this link manually:'}
              </div>
            </div>
            {!result.email_sent && (
              <div style={{ background: '#0f1117', border: '1px solid #1e2530', borderRadius: 6, padding: '10px 12px', marginBottom: 16 }}>
                <div style={{ fontSize: 11, color: '#4b5563', marginBottom: 4 }}>Invite link (already copied):</div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#60a5fa', wordBreak: 'break-all' }}>
                  {window.location.origin}/join/{result.token}
                </div>
              </div>
            )}
            <button className="btn btn-primary" onClick={onDone} style={{ width: '100%', justifyContent: 'center' }}>Done</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Create User Modal ────────────────────────────────────────────────────────
function CreateUserModal({ onClose, onDone }) {
  const [form, setForm] = useState({ username: '', email: '', password: '', role: 'viewer' })
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setError('')
    if (!form.username || !form.email || !form.password) { setError('All fields are required'); return }
    if (form.password.length < 6) { setError('Password must be at least 6 characters'); return }
    setLoading(true)
    try {
      await api.post('/api/users', form)
      toast.success(`User "${form.username}" created`)
      onDone()
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    } finally { setLoading(false) }
  }

  return (
    <Modal title="Create New User" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Username">
          <input className="input" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} placeholder="johndoe" autoFocus />
        </Field>
        <Field label="Email">
          <input className="input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="john@example.com" />
        </Field>
        <Field label="Password">
          <div style={{ position: 'relative' }}>
            <input className="input" type={showPw ? 'text' : 'password'} value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })}
              placeholder="Min 6 characters" style={{ paddingRight: 36 }} />
            <button type="button" onClick={() => setShowPw(!showPw)}
              style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }}>
              {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </Field>
        <Field label="Role">
          <RoleSelector value={form.role} onChange={r => setForm({ ...form, role: r })} />
        </Field>
        {error && <ErrorBox msg={error} />}
        <ModalFooter onClose={onClose} onConfirm={submit} loading={loading} confirmLabel="Create user" />
      </div>
    </Modal>
  )
}

// ─── Edit User Modal ──────────────────────────────────────────────────────────
function EditUserModal({ user, me, onClose, onDone }) {
  const [role, setRole] = useState(user.role)
  const [isActive, setIsActive] = useState(user.is_active)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setError('')
    setLoading(true)
    try {
      await api.patch(`/api/users/${user.id}`, { role, is_active: isActive })
      toast.success(`User "${user.username}" updated`)
      onDone()
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    } finally { setLoading(false) }
  }

  return (
    <Modal title={`Edit: ${user.username}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Role">
          <RoleSelector value={role} onChange={setRole} />
        </Field>
        <label style={{
          display: 'flex', alignItems: 'center', gap: 10, cursor: user.id === me?.id ? 'not-allowed' : 'pointer',
          padding: '10px 12px', background: '#0f1117', borderRadius: 8, border: '1px solid #1e2530'
        }}>
          <input type="checkbox" checked={isActive} disabled={user.id === me?.id}
            onChange={e => setIsActive(e.target.checked)} style={{ accentColor: '#3b82f6' }} />
          <div>
            <div style={{ fontSize: 13, color: '#e5e7eb', fontWeight: 500 }}>Account active</div>
            <div style={{ fontSize: 11, color: '#4b5563' }}>Disabled users cannot log in</div>
          </div>
        </label>
        {error && <ErrorBox msg={error} />}
        <ModalFooter onClose={onClose} onConfirm={submit} loading={loading} confirmLabel="Save changes" />
      </div>
    </Modal>
  )
}

// ─── Reset Password Modal ─────────────────────────────────────────────────────
function ResetPasswordModal({ user, onClose, onDone }) {
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setError('')
    if (password.length < 6) { setError('Password must be at least 6 characters'); return }
    setLoading(true)
    try {
      await api.patch(`/api/users/${user.id}/reset-password`, { new_password: password })
      toast.success(`Password reset for "${user.username}"`)
      onDone()
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    } finally { setLoading(false) }
  }

  return (
    <Modal title={`Reset password: ${user.username}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ fontSize: 13, color: '#9ca3af', margin: 0 }}>
          Set a new password for <strong style={{ color: '#e5e7eb' }}>{user.username}</strong>. They will need to use this new password on their next login.
        </p>
        <Field label="New password">
          <div style={{ position: 'relative' }}>
            <input className="input" type={showPw ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} placeholder="Min 6 characters" autoFocus style={{ paddingRight: 36 }} />
            <button type="button" onClick={() => setShowPw(!showPw)}
              style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#4b5563' }}>
              {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </Field>
        {error && <ErrorBox msg={error} />}
        <ModalFooter onClose={onClose} onConfirm={submit} loading={loading} confirmLabel="Reset password" />
      </div>
    </Modal>
  )
}

// ─── Profile Tab ──────────────────────────────────────────────────────────────
function ProfileTab({ me }) {
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showPws, setShowPws] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const changePassword = async () => {
    setError('')
    setSuccess(false)
    if (!currentPw || !newPw || !confirmPw) { setError('All fields required'); return }
    if (newPw !== confirmPw) { setError('New passwords do not match'); return }
    if (newPw.length < 6) { setError('New password must be at least 6 characters'); return }
    setLoading(true)
    try {
      await api.patch('/api/users/me/password', { current_password: currentPw, new_password: newPw })
      setSuccess(true)
      setCurrentPw(''); setNewPw(''); setConfirmPw('')
      toast.success('Password updated')
    } catch (e) {
      setError(e.response?.data?.detail || e.message)
    } finally { setLoading(false) }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 700 }}>
      {/* Profile info */}
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 8, padding: '20px 24px' }}>
        <div style={{ fontSize: 12, fontWeight: 500, color: '#9ca3af', marginBottom: 16, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Profile</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
          <div style={{
            width: 52, height: 52, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, fontWeight: 700, background: 'rgba(59,130,246,0.2)', color: '#60a5fa'
          }}>
            {me?.username?.[0]?.toUpperCase()}
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#e5e7eb' }}>{me?.username}</div>
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{me?.email}</div>
          </div>
        </div>
        {me && [
          ['Username', me.username],
          ['Email', me.email],
          ['Role', null],
          ['Status', me.is_active ? 'Active' : 'Disabled'],
        ].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12, color: '#4b5563' }}>{k}</span>
            {k === 'Role' ? <RoleBadge role={me.role} /> : <span style={{ fontSize: 12, color: '#9ca3af' }}>{v}</span>}
          </div>
        ))}
      </div>

      {/* Change password */}
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 8, padding: '20px 24px' }}>
        <div style={{ fontSize: 12, fontWeight: 500, color: '#9ca3af', marginBottom: 16, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Change Password</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Current password">
            <input className="input" type={showPws ? 'text' : 'password'} value={currentPw}
              onChange={e => setCurrentPw(e.target.value)} placeholder="Current password" />
          </Field>
          <Field label="New password">
            <input className="input" type={showPws ? 'text' : 'password'} value={newPw}
              onChange={e => setNewPw(e.target.value)} placeholder="Min 6 characters" />
          </Field>
          <Field label="Confirm new password">
            <input className="input" type={showPws ? 'text' : 'password'} value={confirmPw}
              onChange={e => setConfirmPw(e.target.value)} placeholder="Repeat new password"
              onKeyDown={e => e.key === 'Enter' && changePassword()} />
          </Field>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12, color: '#6b7280' }}>
            <input type="checkbox" checked={showPws} onChange={e => setShowPws(e.target.checked)} style={{ accentColor: '#3b82f6' }} />
            Show passwords
          </label>
          {error && <ErrorBox msg={error} />}
          {success && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', background: 'rgba(20,83,45,0.3)', border: '1px solid rgba(22,101,52,0.4)', borderRadius: 6 }}>
              <Check size={13} color="#22c55e" />
              <span style={{ fontSize: 12, color: '#4ade80' }}>Password updated successfully</span>
            </div>
          )}
          <button className="btn btn-primary" onClick={changePassword} disabled={loading} style={{ justifyContent: 'center' }}>
            {loading ? 'Updating…' : 'Update password'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Shared small components ──────────────────────────────────────────────────
function RoleSelector({ value, onChange }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      {['viewer', 'operator', 'admin'].map(role => {
        const c = ROLE_COLORS[role]
        const selected = value === role
        return (
          <div key={role} onClick={() => onChange(role)} style={{
            padding: '10px 12px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
            border: `1px solid ${selected ? c.border : '#1e2530'}`,
            background: selected ? c.bg : 'transparent', transition: 'all 0.15s',
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: selected ? c.text : '#6b7280', marginBottom: 4 }}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </div>
            <div style={{ fontSize: 10, color: '#374151' }}>
              {role === 'viewer' ? 'Read only' : role === 'operator' ? 'Can modify' : 'Full access'}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}>
      <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 12, padding: '28px 32px', width: 420 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>{title}</h3>
          <button className="btn-icon" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  )
}

function ErrorBox({ msg }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.4)', borderRadius: 6 }}>
      <AlertCircle size={13} color="#f87171" style={{ flexShrink: 0, marginTop: 1 }} />
      <span style={{ fontSize: 12, color: '#f87171', lineHeight: 1.5 }}>{msg}</span>
    </div>
  )
}

function ModalFooter({ onClose, onConfirm, loading, confirmLabel }) {
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
      <button className="btn btn-ghost" onClick={onClose} disabled={loading}>Cancel</button>
      <button className="btn btn-primary" onClick={onConfirm} disabled={loading} style={{ minWidth: 110, justifyContent: 'center' }}>
        {loading ? 'Saving…' : confirmLabel}
      </button>
    </div>
  )
}