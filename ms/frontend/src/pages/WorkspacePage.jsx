import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Users, Plus, Copy, Check, Trash2, Edit2, Shield, X, Mail, Link2 } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { useAuthStore } from '../stores/authStore'
import { formatDate } from '../utils/format'

const ROLE_COLORS = {
  admin:    { bg: 'rgba(109,40,217,0.2)', border: 'rgba(139,92,246,0.4)', text: '#a78bfa' },
  operator: { bg: 'rgba(30,58,138,0.2)', border: 'rgba(59,130,246,0.4)', text: '#60a5fa' },
  viewer:   { bg: 'rgba(20,83,45,0.2)',  border: 'rgba(34,197,94,0.4)',  text: '#4ade80' },
}

function RoleBadge({ role }) {
  const c = ROLE_COLORS[role] || ROLE_COLORS.viewer
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'2px 8px', borderRadius:4,
      fontSize:11, fontWeight:500, background:c.bg, border:`1px solid ${c.border}`, color:c.text }}>
      {role === 'admin' && <Shield size={10}/>}{role}
    </span>
  )
}

export default function WorkspacePage() {
  const { user, getActiveWorkspace, getActiveRole, refreshMe } = useAuthStore()
  const ws = getActiveWorkspace()
  const role = getActiveRole()
  const isAdmin = role === 'admin'
  const [tab, setTab] = useState('members')

  if (!ws) return <div style={{ color:'#4b5563', padding:40 }}>No workspace selected</div>

  return (
    <div>
      <div style={{ marginBottom:24 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
          <div style={{ width:36, height:36, borderRadius:10, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, fontWeight:700, color:'white' }}>
            {ws.name[0].toUpperCase()}
          </div>
          <div>
            <h1 style={{ fontSize:20, fontWeight:600, color:'#e5e7eb', margin:0 }}>{ws.name}</h1>
            <p style={{ fontSize:12, color:'#4b5563', margin:0 }}>
              Your role: <RoleBadge role={role} />
            </p>
          </div>
        </div>
      </div>

      <div style={{ display:'flex', borderBottom:'1px solid #1e2530', marginBottom:24 }}>
        {[['members','Members'],['invites','Invitations'],['settings','Settings']].map(([id,label])=>(
          <button key={id} onClick={()=>setTab(id)} style={{
            padding:'8px 18px', background:'transparent', border:'none', cursor:'pointer', fontSize:13, fontWeight:500,
            color:tab===id?'#60a5fa':'#6b7280', borderBottom:tab===id?'2px solid #3b82f6':'2px solid transparent',
            marginBottom:-1, transition:'all 0.1s',
          }}>{label}</button>
        ))}
      </div>

      {tab === 'members' && <MembersTab workspaceId={ws.id} isAdmin={isAdmin} currentUserId={user?.id} />}
      {tab === 'invites' && <InvitesTab workspaceId={ws.id} isAdmin={isAdmin} />}
      {tab === 'settings' && <SettingsTab workspace={ws} isAdmin={isAdmin} onUpdated={refreshMe} />}
    </div>
  )
}

function MembersTab({ workspaceId, isAdmin, currentUserId }) {
  const qc = useQueryClient()
  const [editMember, setEditMember] = useState(null)

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['workspace-members', workspaceId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}/members`).then(r => r.data),
  })

  const removeMut = useMutation({
    mutationFn: (memberId) => api.delete(`/api/workspaces/${workspaceId}/members/${memberId}`),
    onSuccess: () => { toast.success('Member removed'); qc.invalidateQueries(['workspace-members', workspaceId]) },
    onError: (e) => toast.error(e.response?.data?.detail || e.message),
  })

  const updateRoleMut = useMutation({
    mutationFn: ({ memberId, role }) => api.patch(`/api/workspaces/${workspaceId}/members/${memberId}`, { role }),
    onSuccess: () => { toast.success('Role updated'); qc.invalidateQueries(['workspace-members', workspaceId]); setEditMember(null) },
    onError: (e) => toast.error(e.response?.data?.detail || e.message),
  })

  return (
    <div>
      <div style={{ fontSize:13, color:'#6b7280', marginBottom:16 }}>{members.length} member{members.length !== 1 ? 's' : ''}</div>
      <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 180px 100px 160px 80px', padding:'10px 20px',
          borderBottom:'1px solid #1e2530', fontSize:11, color:'#4b5563', fontWeight:500, textTransform:'uppercase', letterSpacing:'0.05em' }}>
          {['Member','Email','Role','Joined',''].map(h=><span key={h}>{h}</span>)}
        </div>
        {isLoading ? <div style={{ padding:'30px 20px', textAlign:'center', color:'#4b5563' }}>Loading…</div>
          : members.map(m => (
          <div key={m.id} style={{ display:'grid', gridTemplateColumns:'1fr 180px 100px 160px 80px',
            padding:'12px 20px', borderBottom:'1px solid #1e2530', alignItems:'center' }}
            onMouseEnter={e=>e.currentTarget.style.background='#1a2035'}
            onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <div style={{ width:30, height:30, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:12, fontWeight:600, background:'rgba(59,130,246,0.2)', color:'#60a5fa', flexShrink:0 }}>
                {m.username[0].toUpperCase()}
              </div>
              <div>
                <div style={{ fontSize:13, fontWeight:500, color:'#e5e7eb', display:'flex', alignItems:'center', gap:6 }}>
                  {m.username}
                  {m.user_id === currentUserId && <span style={{ fontSize:10, color:'#4b5563', background:'#1e2530', padding:'1px 5px', borderRadius:3 }}>you</span>}
                </div>
              </div>
            </div>
            <span style={{ fontSize:12, color:'#6b7280', overflow:'hidden', textOverflow:'ellipsis' }}>{m.email}</span>
            <RoleBadge role={m.role} />
            <span style={{ fontSize:12, color:'#4b5563' }}>{m.joined_at ? formatDate(m.joined_at) : '—'}</span>
            <div style={{ display:'flex', gap:4 }}>
              {isAdmin && m.user_id !== currentUserId && (
                <>
                  <button className="btn-icon" onClick={() => setEditMember(m)} title="Change role"><Edit2 size={13}/></button>
                  <button className="btn-icon" onClick={() => { if(window.confirm(`Remove ${m.username}?`)) removeMut.mutate(m.id) }}
                    style={{ color:'#ef4444' }} title="Remove"><Trash2 size={13}/></button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {editMember && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:300 }}>
          <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:12, padding:'28px 32px', width:380 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
              <h3 style={{ fontSize:15, fontWeight:600, color:'#e5e7eb', margin:0 }}>Change role: {editMember.username}</h3>
              <button className="btn-icon" onClick={()=>setEditMember(null)}><X size={16}/></button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, marginBottom:20 }}>
              {['viewer','operator','admin'].map(r => {
                const c = ROLE_COLORS[r]
                return (
                  <div key={r} onClick={()=>updateRoleMut.mutate({ memberId:editMember.id, role:r })}
                    style={{ padding:'10px', borderRadius:8, cursor:'pointer', textAlign:'center',
                      border:`1px solid ${editMember.role===r?c.border:'#1e2530'}`,
                      background:editMember.role===r?c.bg:'transparent' }}>
                    <div style={{ fontSize:12, fontWeight:600, color:editMember.role===r?c.text:'#6b7280' }}>{r}</div>
                  </div>
                )
              })}
            </div>
            <div style={{ fontSize:12, color:'#4b5563', background:'#0f1117', borderRadius:8, padding:'10px 12px' }}>
              <div><strong style={{ color:'#9ca3af' }}>viewer</strong> — read-only access</div>
              <div style={{ marginTop:4 }}><strong style={{ color:'#9ca3af' }}>operator</strong> — can start/stop/create containers</div>
              <div style={{ marginTop:4 }}><strong style={{ color:'#9ca3af' }}>admin</strong> — full access, manage members</div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function InvitesTab({ workspaceId, isAdmin }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
  const [sending, setSending] = useState(false)
  const [copiedToken, setCopiedToken] = useState(null)

  const { data: invites = [], refetch } = useQuery({
    queryKey: ['workspace-invites', workspaceId],
    queryFn: () => api.get(`/api/workspaces/${workspaceId}/invitations`).then(r => r.data),
  })

  const sendInvite = async () => {
    if (!email.trim()) { toast.error('Enter an email address'); return }
    setSending(true)
    try {
      const { data } = await api.post(`/api/workspaces/${workspaceId}/invite`, { email: email.trim(), role })
      toast.success(`Invitation created for ${email}`)
      setEmail('')
      refetch()
      // Auto-copy link
      const link = `${window.location.origin}/join/${data.token}`
      navigator.clipboard.writeText(link).catch(()=>{})
      toast(`Invite link copied to clipboard!`, { icon: '🔗' })
    } catch (e) {
      toast.error(e.response?.data?.detail || e.message)
    } finally { setSending(false) }
  }

  const copyLink = (token) => {
    const link = `${window.location.origin}/join/${token}`
    navigator.clipboard.writeText(link).then(() => {
      setCopiedToken(token)
      setTimeout(() => setCopiedToken(null), 2000)
    })
  }

  return (
    <div>
      {isAdmin && (
        <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'18px 20px', marginBottom:20 }}>
          <div style={{ fontSize:13, fontWeight:500, color:'#e5e7eb', marginBottom:14 }}>Invite someone to this workspace</div>
          <div style={{ display:'flex', gap:10, alignItems:'flex-end' }}>
            <div style={{ flex:1 }}>
              <label className="label">Email address</label>
              <input className="input" value={email} onChange={e=>setEmail(e.target.value)}
                onKeyDown={e=>e.key==='Enter'&&sendInvite()} placeholder="colleague@company.com" />
            </div>
            <div style={{ width:150 }}>
              <label className="label">Role</label>
              <select className="input" value={role} onChange={e=>setRole(e.target.value)}>
                <option value="viewer">Viewer</option>
                <option value="operator">Operator</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button className="btn btn-primary" onClick={sendInvite} disabled={sending} style={{ height:36, whiteSpace:'nowrap' }}>
              <Mail size={13}/> {sending ? 'Sending…' : 'Send invite'}
            </button>
          </div>
          <p style={{ fontSize:11, color:'#374151', marginTop:10, marginBottom:0 }}>
            An invite link will be generated. Share it with the person — they need to register or log in first, then visit the link to join.
          </p>
        </div>
      )}

      <div style={{ fontSize:13, color:'#6b7280', marginBottom:12 }}>{invites.length} invitation{invites.length !== 1 ? 's' : ''}</div>
      {invites.length === 0 ? (
        <div style={{ textAlign:'center', padding:'40px 0', color:'#374151', fontSize:13 }}>No invitations sent yet</div>
      ) : (
        <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
          {invites.map(inv => (
            <div key={inv.id} style={{ display:'grid', gridTemplateColumns:'1fr 100px 100px 80px', padding:'12px 20px',
              borderBottom:'1px solid #1e2530', alignItems:'center', gap:12 }}>
              <div>
                <div style={{ fontSize:13, color:'#e5e7eb' }}>{inv.email}</div>
                <div style={{ fontSize:11, fontFamily:'monospace', color:'#374151', marginTop:2 }}>{inv.token.slice(0,16)}…</div>
              </div>
              <RoleBadge role={inv.role} />
              <span className={`badge badge-${inv.accepted?'green':new Date(inv.expires_at)<new Date()?'red':'amber'}`}>
                {inv.accepted ? 'accepted' : new Date(inv.expires_at) < new Date() ? 'expired' : 'pending'}
              </span>
              <button className="btn-icon" onClick={()=>copyLink(inv.token)} title="Copy invite link">
                {copiedToken===inv.token ? <Check size={14} color="#22c55e"/> : <Copy size={14}/>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function SettingsTab({ workspace, isAdmin, onUpdated }) {
  const [name, setName] = useState(workspace.name)
  const [description, setDescription] = useState(workspace.description || '')
  const [dockerHost, setDockerHost] = useState(workspace.docker_host || '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      await api.patch(`/api/workspaces/${workspace.id}`, { name, description, docker_host: dockerHost })
      toast.success('Workspace updated')
      onUpdated?.()
    } catch (e) {
      toast.error(e.response?.data?.detail || e.message)
    } finally { setSaving(false) }
  }

  return (
    <div style={{ maxWidth:500 }}>
      <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'20px 24px' }}>
        <div style={{ fontSize:12, fontWeight:500, color:'#9ca3af', marginBottom:16, textTransform:'uppercase', letterSpacing:'0.05em' }}>Workspace settings</div>
        <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
          <div>
            <label className="label">Name</label>
            <input className="input" value={name} onChange={e=>setName(e.target.value)} disabled={!isAdmin} />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Optional description" disabled={!isAdmin} />
          </div>
          <div>
            <label className="label">Docker host</label>
            <input className="input" value={dockerHost} onChange={e=>setDockerHost(e.target.value)}
              placeholder="tcp://host.docker.internal:2375" style={{ fontFamily:'monospace', fontSize:12 }} disabled={!isAdmin} />
            <p style={{ fontSize:11, color:'#374151', marginTop:4 }}>The Docker daemon this workspace connects to</p>
          </div>
          {isAdmin && (
            <button className="btn btn-primary" onClick={save} disabled={saving} style={{ alignSelf:'flex-start' }}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
