import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { X, Plus, Trash2, ChevronRight, ChevronLeft, Check, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../api/client'

const STEPS = ['Image', 'Name & Command', 'Ports', 'Volumes', 'Environment', 'Network', 'Resources', 'Review']

const EMPTY_PORT = { host_ip: '', host_port: '', container_port: '', protocol: 'tcp' }
const EMPTY_VOLUME = { type: 'bind', source: '', destination: '', mode: 'rw' }
const EMPTY_ENV = { key: '', value: '' }

const DEFAULT_FORM = {
    image: '',
    tag: 'latest',
    name: '',
    command: '',
    entrypoint: '',
    ports: [],
    volumes: [],
    env: [],
    network: 'bridge',
    hostname: '',
    restart_policy: 'no',
    memory_mb: '',
    cpu_limit: '',
    labels: [],
}

function StepDot({ index, current, label }) {
    const done = index < current
    const active = index === current
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{
                width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 600, transition: 'all 0.2s',
                background: done ? '#22c55e' : active ? '#3b82f6' : '#1e2530',
                color: done || active ? '#fff' : '#4b5563',
                border: `2px solid ${done ? '#22c55e' : active ? '#3b82f6' : '#1e2530'}`,
            }}>
                {done ? <Check size={13} /> : index + 1}
            </div>
            <span style={{ fontSize: 10, color: active ? '#60a5fa' : '#4b5563', whiteSpace: 'nowrap', fontWeight: active ? 500 : 400 }}>
                {label}
            </span>
        </div>
    )
}

function StepConnector({ done }) {
    return (
        <div style={{ flex: 1, height: 2, background: done ? '#22c55e' : '#1e2530', marginBottom: 20, transition: 'background 0.3s' }} />
    )
}

// ─── Step 1: Image ───────────────────────────────────────────────────────────
function StepImage({ form, setForm }) {
    const [searchTerm, setSearchTerm] = useState('')
    const [searching, setSearching] = useState(false)
    const [results, setResults] = useState([])

    const { data: localImages = [] } = useQuery({
        queryKey: ['images'],
        queryFn: () => api.get('/api/images').then(r => r.data),
    })

    const search = async () => {
        if (!searchTerm.trim()) return
        setSearching(true)
        try {
            const { data } = await api.get(`/api/images/search?term=${encodeURIComponent(searchTerm)}&limit=8`)
            setResults(data)
        } catch { setResults([]) }
        finally { setSearching(false) }
    }

    const POPULAR = ['nginx', 'postgres', 'redis', 'node', 'python', 'mysql', 'mongo', 'alpine', 'ubuntu']

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
                <label className="label">Image name</label>
                <div style={{ display: 'flex', gap: 8 }}>
                    <input className="input" value={form.image} onChange={e => setForm({ ...form, image: e.target.value })}
                        placeholder="nginx, postgres:16, myrepo/myapp:latest" style={{ flex: 1 }} />
                    <input className="input" value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })}
                        placeholder="tag" style={{ width: 100 }} />
                </div>
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 5 }}>Enter image:tag or search DockerHub below</p>
            </div>

            <div>
                <label className="label">Popular images</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {POPULAR.map(img => (
                        <button key={img} onClick={() => setForm({ ...form, image: img, tag: 'latest' })}
                            style={{
                                padding: '4px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer', border: '1px solid',
                                background: form.image === img ? '#1e2d4a' : 'transparent',
                                color: form.image === img ? '#60a5fa' : '#6b7280',
                                borderColor: form.image === img ? '#2d4a7a' : '#1e2530',
                            }}>
                            {img}
                        </button>
                    ))}
                </div>
            </div>

            <div>
                <label className="label">Search DockerHub</label>
                <div style={{ display: 'flex', gap: 8 }}>
                    <input className="input" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && search()} placeholder="Search images..." style={{ flex: 1 }} />
                    <button className="btn btn-ghost" onClick={search} disabled={searching}>
                        {searching ? 'Searching...' : 'Search'}
                    </button>
                </div>
                {results.length > 0 && (
                    <div style={{ marginTop: 8, border: '1px solid #1e2530', borderRadius: 8, overflow: 'hidden' }}>
                        {results.map(r => (
                            <div key={r.name} onClick={() => setForm({ ...form, image: r.name, tag: 'latest' })}
                                style={{
                                    padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #1e2530',
                                    background: form.image === r.name ? '#1e2d4a' : 'transparent',
                                    display: 'flex', alignItems: 'center', gap: 10,
                                }}
                                onMouseEnter={e => { if (form.image !== r.name) e.currentTarget.style.background = '#1a2035' }}
                                onMouseLeave={e => { if (form.image !== r.name) e.currentTarget.style.background = 'transparent' }}>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb', display: 'flex', alignItems: 'center', gap: 6 }}>
                                        {r.name}
                                        {r.is_official && <span className="badge badge-blue" style={{ fontSize: 10 }}>Official</span>}
                                    </div>
                                    {r.description && (
                                        <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 400 }}>
                                            {r.description}
                                        </div>
                                    )}
                                </div>
                                <div style={{ fontSize: 11, color: '#374151' }}>⭐ {(r.star_count || 0).toLocaleString()}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {localImages.length > 0 && (
                <div>
                    <label className="label">Local images</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                        {localImages.filter(i => i.tags?.length > 0).map(img =>
                            img.tags.map(tag => (
                                <div key={tag} onClick={() => {
                                    const [name, t] = tag.includes(':') ? tag.split(':') : [tag, 'latest']
                                    setForm({ ...form, image: name, tag: t })
                                }}
                                    style={{
                                        padding: '7px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
                                        fontFamily: 'monospace', background: form.image + ':' + form.tag === tag ? '#1e2d4a' : '#0f1117',
                                        color: form.image + ':' + form.tag === tag ? '#60a5fa' : '#9ca3af',
                                        border: '1px solid #1e2530',
                                    }}>
                                    {tag}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

// ─── Step 2: Name & Command ───────────────────────────────────────────────────
function StepNameCommand({ form, setForm }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
                <label className="label">Container name <span style={{ color: '#374151', fontWeight: 400 }}>(optional)</span></label>
                <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="my-container (leave blank for auto-generated)" />
            </div>
            <div>
                <label className="label">Command override <span style={{ color: '#374151', fontWeight: 400 }}>(optional)</span></label>
                <input className="input" value={form.command} onChange={e => setForm({ ...form, command: e.target.value })}
                    placeholder="e.g. npm start" style={{ fontFamily: 'monospace' }} />
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>Overrides the default CMD in the image</p>
            </div>
            <div>
                <label className="label">Entrypoint override <span style={{ color: '#374151', fontWeight: 400 }}>(optional)</span></label>
                <input className="input" value={form.entrypoint} onChange={e => setForm({ ...form, entrypoint: e.target.value })}
                    placeholder="e.g. /bin/sh" style={{ fontFamily: 'monospace' }} />
            </div>
            <div>
                <label className="label">Restart policy</label>
                <select className="input" value={form.restart_policy} onChange={e => setForm({ ...form, restart_policy: e.target.value })}
                    style={{ cursor: 'pointer' }}>
                    <option value="no">No (never restart)</option>
                    <option value="always">Always</option>
                    <option value="unless-stopped">Unless stopped</option>
                    <option value="on-failure">On failure</option>
                </select>
            </div>
        </div>
    )
}

// ─── Step 3: Ports ───────────────────────────────────────────────────────────
function StepPorts({ form, setForm }) {
    const add = () => setForm({ ...form, ports: [...form.ports, { ...EMPTY_PORT }] })
    const remove = (i) => setForm({ ...form, ports: form.ports.filter((_, idx) => idx !== i) })
    const update = (i, field, val) => {
        const ports = [...form.ports]
        ports[i] = { ...ports[i], [field]: val }
        setForm({ ...form, ports })
    }

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb' }}>Port bindings</div>
                    <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2 }}>Map host ports to container ports</div>
                </div>
                <button className="btn btn-ghost" onClick={add}><Plus size={13} /> Add port</button>
            </div>

            {form.ports.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: '#374151', fontSize: 13 }}>
                    No port bindings — container will not be accessible from the host
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr 80px 36px', gap: 8, padding: '0 0 6px' }}>
                        {['Host IP', 'Host Port', 'Container Port', 'Protocol', ''].map(h => (
                            <span key={h} style={{ fontSize: 10, color: '#4b5563', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</span>
                        ))}
                    </div>
                    {form.ports.map((p, i) => (
                        <div key={i} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr 80px 36px', gap: 8, alignItems: 'center' }}>
                            <input className="input" value={p.host_ip} onChange={e => update(i, 'host_ip', e.target.value)} placeholder="0.0.0.0" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                            <input className="input" value={p.host_port} onChange={e => update(i, 'host_port', e.target.value)} placeholder="8080" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                            <input className="input" value={p.container_port} onChange={e => update(i, 'container_port', e.target.value)} placeholder="80" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                            <select className="input" value={p.protocol} onChange={e => update(i, 'protocol', e.target.value)} style={{ fontSize: 12 }}>
                                <option value="tcp">tcp</option>
                                <option value="udp">udp</option>
                            </select>
                            <button className="btn-icon" onClick={() => remove(i)} style={{ color: '#ef4444' }}><Trash2 size={13} /></button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ─── Step 4: Volumes ─────────────────────────────────────────────────────────
function StepVolumes({ form, setForm }) {
    const add = () => setForm({ ...form, volumes: [...form.volumes, { ...EMPTY_VOLUME }] })
    const remove = (i) => setForm({ ...form, volumes: form.volumes.filter((_, idx) => idx !== i) })
    const update = (i, field, val) => {
        const volumes = [...form.volumes]
        volumes[i] = { ...volumes[i], [field]: val }
        setForm({ ...form, volumes })
    }

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb' }}>Volume mounts</div>
                    <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2 }}>Mount host paths or named volumes into the container</div>
                </div>
                <button className="btn btn-ghost" onClick={add}><Plus size={13} /> Add volume</button>
            </div>

            {form.volumes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: '#374151', fontSize: 13 }}>
                    No volumes mounted
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {form.volumes.map((v, i) => (
                        <div key={i} style={{ background: '#0f1117', border: '1px solid #1e2530', borderRadius: 8, padding: '12px 14px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr 70px 36px', gap: 8, alignItems: 'center' }}>
                                <select className="input" value={v.type} onChange={e => update(i, 'type', e.target.value)} style={{ fontSize: 12 }}>
                                    <option value="bind">bind</option>
                                    <option value="volume">volume</option>
                                    <option value="tmpfs">tmpfs</option>
                                </select>
                                <div>
                                    <div style={{ fontSize: 10, color: '#4b5563', marginBottom: 3 }}>SOURCE</div>
                                    <input className="input" value={v.source} onChange={e => update(i, 'source', e.target.value)}
                                        placeholder={v.type === 'bind' ? '/host/path' : 'volume-name'} style={{ fontFamily: 'monospace', fontSize: 12 }} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 10, color: '#4b5563', marginBottom: 3 }}>DESTINATION</div>
                                    <input className="input" value={v.destination} onChange={e => update(i, 'destination', e.target.value)}
                                        placeholder="/container/path" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                                </div>
                                <select className="input" value={v.mode} onChange={e => update(i, 'mode', e.target.value)} style={{ fontSize: 12 }}>
                                    <option value="rw">rw</option>
                                    <option value="ro">ro</option>
                                </select>
                                <button className="btn-icon" onClick={() => remove(i)} style={{ color: '#ef4444', alignSelf: 'flex-end', marginBottom: 0 }}>
                                    <Trash2 size={13} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ─── Step 5: Environment ──────────────────────────────────────────────────────
function StepEnvironment({ form, setForm }) {
    const add = () => setForm({ ...form, env: [...form.env, { ...EMPTY_ENV }] })
    const remove = (i) => setForm({ ...form, env: form.env.filter((_, idx) => idx !== i) })
    const update = (i, field, val) => {
        const env = [...form.env]
        env[i] = { ...env[i], [field]: val }
        setForm({ ...form, env })
    }

    const importEnvFile = (text) => {
        const pairs = text.split('\n')
            .map(l => l.trim())
            .filter(l => l && !l.startsWith('#') && l.includes('='))
            .map(l => {
                const idx = l.indexOf('=')
                return { key: l.slice(0, idx), value: l.slice(idx + 1) }
            })
        setForm({ ...form, env: [...form.env, ...pairs] })
    }

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb' }}>Environment variables</div>
                    <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2 }}>Key=value pairs passed into the container</div>
                </div>
                <button className="btn btn-ghost" onClick={add}><Plus size={13} /> Add variable</button>
            </div>

            {form.env.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px 0', color: '#374151', fontSize: 13 }}>
                    No environment variables
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                    {form.env.map((e, i) => (
                        <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 36px', gap: 8, alignItems: 'center' }}>
                            <input className="input" value={e.key} onChange={v => update(i, 'key', v.target.value)}
                                placeholder="KEY" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                            <input className="input" value={e.value} onChange={v => update(i, 'value', v.target.value)}
                                placeholder="value" style={{ fontFamily: 'monospace', fontSize: 12 }} />
                            <button className="btn-icon" onClick={() => remove(i)} style={{ color: '#ef4444' }}><Trash2 size={13} /></button>
                        </div>
                    ))}
                </div>
            )}

            <div style={{ borderTop: '1px solid #1e2530', paddingTop: 14 }}>
                <label className="label">Paste .env file contents</label>
                <textarea
                    className="input"
                    rows={4}
                    placeholder={"NODE_ENV=production\nPORT=3000\nDB_HOST=postgres"}
                    style={{ fontFamily: 'monospace', fontSize: 12, resize: 'vertical' }}
                    onBlur={e => { if (e.target.value) { importEnvFile(e.target.value); e.target.value = '' } }}
                />
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>Paste .env file and click elsewhere to import</p>
            </div>
        </div>
    )
}

// ─── Step 6: Network ──────────────────────────────────────────────────────────
function StepNetwork({ form, setForm }) {
    const { data: networks = [] } = useQuery({
        queryKey: ['networks'],
        queryFn: () => api.get('/api/networks').then(r => r.data),
    })

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
                <label className="label">Network</label>
                <select className="input" value={form.network} onChange={e => setForm({ ...form, network: e.target.value })}>
                    <option value="bridge">bridge (default)</option>
                    <option value="host">host</option>
                    <option value="none">none</option>
                    {networks.filter(n => !['bridge', 'host', 'none'].includes(n.name)).map(n => (
                        <option key={n.name} value={n.name}>{n.name} ({n.driver})</option>
                    ))}
                </select>
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>
                    {form.network === 'host' && '⚠️ Host network shares the host\'s network stack'}
                    {form.network === 'none' && '⚠️ Container will have no network access'}
                    {form.network === 'bridge' && 'Container gets its own IP on the bridge network'}
                </p>
            </div>
            <div>
                <label className="label">Hostname <span style={{ color: '#374151', fontWeight: 400 }}>(optional)</span></label>
                <input className="input" value={form.hostname} onChange={e => setForm({ ...form, hostname: e.target.value })}
                    placeholder="my-container-hostname" style={{ fontFamily: 'monospace' }} />
            </div>
        </div>
    )
}

// ─── Step 7: Resources ────────────────────────────────────────────────────────
function StepResources({ form, setForm }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
                <label className="label">Memory limit</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input className="input" type="number" value={form.memory_mb}
                        onChange={e => setForm({ ...form, memory_mb: e.target.value })}
                        placeholder="512" style={{ maxWidth: 140 }} />
                    <span style={{ color: '#6b7280', fontSize: 13 }}>MB</span>
                    {form.memory_mb && (
                        <span style={{ fontSize: 12, color: '#4b5563' }}>
                            = {(parseInt(form.memory_mb) / 1024).toFixed(2)} GB
                        </span>
                    )}
                </div>
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>Leave blank for no limit</p>
            </div>

            <div>
                <label className="label">CPU limit</label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input className="input" type="number" step="0.1" value={form.cpu_limit}
                        onChange={e => setForm({ ...form, cpu_limit: e.target.value })}
                        placeholder="1.0" style={{ maxWidth: 140 }} />
                    <span style={{ color: '#6b7280', fontSize: 13 }}>cores</span>
                </div>
                <p style={{ fontSize: 11, color: '#4b5563', marginTop: 4 }}>e.g. 0.5 = half a CPU core, 2 = 2 cores</p>
            </div>

            <div>
                <label className="label">Restart policy</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {[
                        { value: 'no', label: 'No', desc: 'Never restart' },
                        { value: 'always', label: 'Always', desc: 'Always restart' },
                        { value: 'unless-stopped', label: 'Unless stopped', desc: 'Restart unless manually stopped' },
                        { value: 'on-failure', label: 'On failure', desc: 'Restart on non-zero exit' },
                    ].map(opt => (
                        <div key={opt.value} onClick={() => setForm({ ...form, restart_policy: opt.value })}
                            style={{
                                padding: '10px 14px', borderRadius: 8, cursor: 'pointer',
                                border: `1px solid ${form.restart_policy === opt.value ? '#3b82f6' : '#1e2530'}`,
                                background: form.restart_policy === opt.value ? '#1e2d4a' : 'transparent',
                            }}>
                            <div style={{ fontSize: 13, fontWeight: 500, color: form.restart_policy === opt.value ? '#60a5fa' : '#e5e7eb' }}>
                                {opt.label}
                            </div>
                            <div style={{ fontSize: 11, color: '#4b5563', marginTop: 2 }}>{opt.desc}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

// ─── Step 8: Review ───────────────────────────────────────────────────────────
function StepReview({ form }) {
    const cmd = buildDockerCommand(form)

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: '#0f1117', border: '1px solid #1e2530', borderRadius: 8, padding: '14px 16px' }}>
                <div style={{ fontSize: 11, color: '#4b5563', marginBottom: 8, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Equivalent docker run command
                </div>
                <code style={{ fontSize: 12, fontFamily: 'monospace', color: '#22c55e', whiteSpace: 'pre-wrap', wordBreak: 'break-all', lineHeight: 1.8 }}>
                    {cmd}
                </code>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                    ['Image', `${form.image}:${form.tag}`],
                    ['Name', form.name || '(auto-generated)'],
                    ['Network', form.network],
                    ['Restart', form.restart_policy],
                    ['Ports', form.ports.length > 0 ? form.ports.map(p => `${p.host_port}:${p.container_port}`).join(', ') : 'None'],
                    ['Volumes', form.volumes.length > 0 ? `${form.volumes.length} mount(s)` : 'None'],
                    ['Env vars', form.env.length > 0 ? `${form.env.length} variable(s)` : 'None'],
                    ['Memory', form.memory_mb ? `${form.memory_mb} MB` : 'Unlimited'],
                    ['CPU', form.cpu_limit ? `${form.cpu_limit} cores` : 'Unlimited'],
                ].map(([k, v]) => (
                    <div key={k} style={{ display: 'flex', gap: 8 }}>
                        <span style={{ fontSize: 12, color: '#4b5563', minWidth: 70 }}>{k}</span>
                        <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#9ca3af' }}>{v}</span>
                    </div>
                ))}
            </div>

            {!form.image && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'rgba(127,29,29,0.3)', border: '1px solid rgba(153,27,27,0.5)', borderRadius: 8 }}>
                    <AlertCircle size={15} color="#f87171" />
                    <span style={{ fontSize: 13, color: '#f87171' }}>Image is required to create a container</span>
                </div>
            )}
        </div>
    )
}

function buildDockerCommand(form) {
    const parts = ['docker run -d']
    if (form.name) parts.push(`--name ${form.name}`)
    if (form.restart_policy !== 'no') parts.push(`--restart ${form.restart_policy}`)
    if (form.network !== 'bridge') parts.push(`--network ${form.network}`)
    if (form.hostname) parts.push(`--hostname ${form.hostname}`)
    if (form.memory_mb) parts.push(`--memory ${form.memory_mb}m`)
    if (form.cpu_limit) parts.push(`--cpus ${form.cpu_limit}`)
    form.ports.forEach(p => {
        if (p.container_port) {
            const host = p.host_port ? `${p.host_ip ? p.host_ip + ':' : ''}${p.host_port}:` : ''
            parts.push(`-p ${host}${p.container_port}/${p.protocol}`)
        }
    })
    form.volumes.forEach(v => {
        if (v.source && v.destination) parts.push(`-v ${v.source}:${v.destination}:${v.mode}`)
    })
    form.env.forEach(e => {
        if (e.key) parts.push(`-e ${e.key}=${e.value}`)
    })
    if (form.command) parts.push(`\\\n  ${form.image}:${form.tag} ${form.command}`)
    else parts.push(`\\\n  ${form.image}:${form.tag}`)
    return parts.join(' \\\n  ')
}

function buildPayload(form) {
    return {
        image: `${form.image}:${form.tag}`,
        name: form.name || undefined,
        command: form.command ? form.command.trim().split(/\s+/) : undefined,
        entrypoint: form.entrypoint ? form.entrypoint.trim().split(/\s+/) : undefined,
        ports: form.ports.filter(p => p.container_port),
        volumes: form.volumes.filter(v => v.source && v.destination).map(v => ({
            type: v.type,
            source: v.source,
            destination: v.destination,
            mode: v.mode,
        })),
        env: form.env.filter(e => e.key).map(e => `${e.key}=${e.value}`),
        networks: form.network ? [form.network] : ['bridge'],
        hostname: form.hostname || undefined,
        restart_policy: { name: form.restart_policy },
        resources: {
            memory: form.memory_mb ? parseInt(form.memory_mb) * 1024 * 1024 : undefined,
            nanoCpus: form.cpu_limit ? Math.round(parseFloat(form.cpu_limit) * 1e9) : undefined,
        },
        detach: true,
    }
}

// ─── Main wizard component ────────────────────────────────────────────────────
export default function CreateContainerForm({ onClose, onCreated }) {
    const [step, setStep] = useState(0)
    const [form, setForm] = useState({ ...DEFAULT_FORM })
    const qc = useQueryClient()

    const createMut = useMutation({
        mutationFn: (payload) => api.post('/api/containers/create', payload),
        onSuccess: (data) => {
            toast.success(`Container created: ${data.data.id}`)
            qc.invalidateQueries({ queryKey: ['containers'] })
            onCreated?.()
            onClose()
        },
        onError: (e) => toast.error(e.response?.data?.detail || e.message),
    })

    const canProceed = () => {
        if (step === 0) return !!form.image.trim()
        return true
    }

    const handleCreate = () => {
        if (!form.image) { toast.error('Image name is required'); return }
        createMut.mutate(buildPayload(form))
    }

    const STEP_COMPONENTS = [
        <StepImage form={form} setForm={setForm} />,
        <StepNameCommand form={form} setForm={setForm} />,
        <StepPorts form={form} setForm={setForm} />,
        <StepVolumes form={form} setForm={setForm} />,
        <StepEnvironment form={form} setForm={setForm} />,
        <StepNetwork form={form} setForm={setForm} />,
        <StepResources form={form} setForm={setForm} />,
        <StepReview form={form} />,
    ]

    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300,
            padding: 20,
        }}>
            <div style={{
                background: '#141820', border: '1px solid #1e2530', borderRadius: 12,
                width: '100%', maxWidth: 680, maxHeight: '90vh',
                display: 'flex', flexDirection: 'column', overflow: 'hidden',
            }}>
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', borderBottom: '1px solid #1e2530' }}>
                    <div>
                        <h2 style={{ fontSize: 16, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>New Container</h2>
                        <p style={{ fontSize: 12, color: '#4b5563', marginTop: 3 }}>Step {step + 1} of {STEPS.length} — {STEPS[step]}</p>
                    </div>
                    <button className="btn-icon" onClick={onClose}><X size={18} /></button>
                </div>

                {/* Step dots */}
                <div style={{ display: 'flex', alignItems: 'center', padding: '16px 24px 0', gap: 0 }}>
                    {STEPS.map((label, i) => (
                        <React.Fragment key={i}>
                            <StepDot index={i} current={step} label={label} />
                            {i < STEPS.length - 1 && <StepConnector done={i < step} />}
                        </React.Fragment>
                    ))}
                </div>

                {/* Step content */}
                <div style={{ flex: 1, overflow: 'auto', padding: '24px 24px' }}>
                    {STEP_COMPONENTS[step]}
                </div>

                {/* Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderTop: '1px solid #1e2530' }}>
                    <button className="btn btn-ghost" onClick={() => step > 0 ? setStep(s => s - 1) : onClose()}>
                        <ChevronLeft size={14} /> {step === 0 ? 'Cancel' : 'Back'}
                    </button>

                    <div style={{ display: 'flex', gap: 8 }}>
                        {step < STEPS.length - 1 && (
                            <button className="btn btn-ghost" onClick={() => setStep(STEPS.length - 1)}>
                                Skip to Review
                            </button>
                        )}
                        {step < STEPS.length - 1 ? (
                            <button className="btn btn-primary" onClick={() => setStep(s => s + 1)} disabled={!canProceed()}>
                                Next <ChevronRight size={14} />
                            </button>
                        ) : (
                            <button className="btn btn-primary" onClick={handleCreate}
                                disabled={createMut.isPending || !form.image}
                                style={{ minWidth: 120, justifyContent: 'center' }}>
                                {createMut.isPending ? 'Creating...' : '🚀 Create Container'}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
