import React, { useState, useRef, useEffect, useCallback } from 'react'
import {
  Sparkles, X, Send, Loader, Bot, User, Minimize2,
  Maximize2, Trash2, AlertTriangle, CheckCircle, ChevronDown
} from 'lucide-react'
import api from '../api/client'
import { useAuthStore } from '../stores/authStore'

// ── Markdown-lite renderer ────────────────────────────────────────────────
function renderContent(text) {
  if (!text) return null
  const lines = text.split('\n')
  const elements = []
  let inCode = false
  let codeLines = []
  let codeKey = 0

  lines.forEach((line, i) => {
    if (line.startsWith('```')) {
      if (inCode) {
        elements.push(
          <pre key={`code-${codeKey++}`} style={{
            background: '#0a0c10', border: '1px solid #1e2530',
            borderRadius: 6, padding: '10px 12px', margin: '8px 0',
            fontSize: 11, fontFamily: 'JetBrains Mono, Courier New, monospace',
            color: '#a5f3fc', overflowX: 'auto', whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}>
            {codeLines.join('\n')}
          </pre>
        )
        codeLines = []
        inCode = false
      } else {
        inCode = true
      }
      return
    }

    if (inCode) {
      codeLines.push(line)
      return
    }

    // Bold text **text**
    const parseBold = (str) => {
      const parts = str.split(/\*\*(.*?)\*\*/g)
      return parts.map((p, j) =>
        j % 2 === 1
          ? <strong key={j} style={{ color: '#e5e7eb', fontWeight: 600 }}>{p}</strong>
          : p
      )
    }

    if (line.startsWith('• ') || line.startsWith('- ')) {
      elements.push(
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 3, paddingLeft: 4 }}>
          <span style={{ color: '#3b82f6', flexShrink: 0, marginTop: 1 }}>•</span>
          <span>{parseBold(line.slice(2))}</span>
        </div>
      )
    } else if (line.match(/^\d+\. /)) {
      const content = line.replace(/^\d+\. /, '')
      elements.push(
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 3, paddingLeft: 4 }}>
          <span style={{ color: '#3b82f6', flexShrink: 0, minWidth: 16 }}>{line.match(/^(\d+)/)[1]}.</span>
          <span>{parseBold(content)}</span>
        </div>
      )
    } else if (line.startsWith('# ') || line.startsWith('## ') || line.startsWith('### ')) {
      const htext = line.replace(/^#+\s/, '')
      elements.push(
        <div key={i} style={{ fontWeight: 600, color: '#e5e7eb', marginBottom: 6, marginTop: 8, fontSize: 13 }}>
          {htext}
        </div>
      )
    } else if (line.trim() === '') {
      elements.push(<div key={i} style={{ height: 6 }} />)
    } else {
      elements.push(
        <div key={i} style={{ marginBottom: 2, lineHeight: 1.6 }}>
          {parseBold(line)}
        </div>
      )
    }
  })

  return elements
}

// ── Suggestion chips ──────────────────────────────────────────────────────
const SUGGESTIONS = [
  { label: '📦 List containers', msg: 'List all my containers' },
  { label: '📊 System info', msg: 'Show Docker system info' },
  { label: '🖼️ List images', msg: 'List all images' },
  { label: '📋 Show logs', msg: 'Show logs for my running containers' },
  { label: '💾 Disk usage', msg: 'How much disk space is Docker using?' },
  { label: '🚀 Create container', msg: 'Create an nginx container on port 8080' },
]

// ── Message bubble ────────────────────────────────────────────────────────
function MessageBubble({ msg }) {
  const isUser = msg.role === 'user'
  const isError = msg.isError

  return (
    <div style={{
      display: 'flex',
      gap: 8,
      flexDirection: isUser ? 'row-reverse' : 'row',
      alignItems: 'flex-start',
      marginBottom: 16,
    }}>
      {/* Avatar */}
      <div style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: isUser
          ? 'linear-gradient(135deg,#2563eb,#1d4ed8)'
          : isError ? 'rgba(220,38,38,0.3)' : 'linear-gradient(135deg,#7c3aed,#6d28d9)',
      }}>
        {isUser
          ? <User size={13} color="white" />
          : isError ? <AlertTriangle size={13} color="#f87171" /> : <Bot size={13} color="white" />
        }
      </div>

      <div style={{ maxWidth: '85%' }}>
        {/* Tool badge */}
        {msg.tool_used && (
          <div style={{
            fontSize: 10, color: '#6b7280', marginBottom: 4,
            display: 'flex', alignItems: 'center', gap: 4
          }}>
            <Sparkles size={9} color="#7c3aed" />
            <span>Used tool: <span style={{ color: '#a78bfa' }}>{msg.tool_used.replace(/_/g, ' ')}</span></span>
          </div>
        )}

        {/* Bubble */}
        <div style={{
          padding: '10px 14px',
          borderRadius: isUser ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
          background: isUser
            ? 'linear-gradient(135deg,rgba(37,99,235,0.3),rgba(29,78,216,0.2))'
            : isError ? 'rgba(127,29,29,0.3)' : '#1a2035',
          border: `1px solid ${isUser ? 'rgba(59,130,246,0.3)' : isError ? 'rgba(239,68,68,0.3)' : '#252f43'}`,
          fontSize: 13,
          color: isError ? '#fca5a5' : '#d1d5db',
          lineHeight: 1.6,
        }}>
          {renderContent(msg.content)}
        </div>

        {/* Timestamp */}
        <div style={{ fontSize: 10, color: '#374151', marginTop: 3, textAlign: isUser ? 'right' : 'left' }}>
          {new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  )
}

// ── Typing indicator ──────────────────────────────────────────────────────
function TypingIndicator({ toolHint }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 16 }}>
      <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#7c3aed,#6d28d9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Bot size={13} color="white" />
      </div>
      <div style={{ padding: '12px 16px', borderRadius: '4px 16px 16px 16px', background: '#1a2035', border: '1px solid #252f43' }}>
        {toolHint ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#9ca3af' }}>
            <Loader size={12} color="#7c3aed" style={{ animation: 'spin 1s linear infinite' }} />
            {toolHint}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            {[0, 0.15, 0.3].map(d => (
              <div key={d} style={{
                width: 7, height: 7, borderRadius: '50%', background: '#7c3aed',
                animation: 'bounce 1.2s ease-in-out infinite',
                animationDelay: `${d}s`,
              }} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main AIChat component ─────────────────────────────────────────────────
export default function AIChat() {
  const [open, setOpen] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: `👋 Hi! I'm your **DockerVision AI Assistant** powered by Gemini.\n\nI can help you:\n• **Manage containers** — start, stop, restart, create, delete\n• **Check logs & stats** — debug issues, monitor resources\n• **Handle images** — pull, list, remove\n• **Inspect your infrastructure** — networks, volumes, system info\n\n⚠️ **Disclaimer:** AI can make mistakes. Always verify important actions in the UI. I will ask for confirmation before deleting anything.\n\nWhat would you like to do?`,
    ts: Date.now(),
  }])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [toolHint, setToolHint] = useState('')
  const [unread, setUnread] = useState(0)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const { getActiveWorkspace } = useAuthStore()
  const ws = getActiveWorkspace()

  useEffect(() => {
    if (open && !minimized) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      setUnread(0)
    }
  }, [messages, open, minimized])

  useEffect(() => {
    if (open && !minimized) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open, minimized])

  const addMessage = (msg) => {
    setMessages(prev => [...prev, { ...msg, ts: Date.now() }])
    if (!open || minimized) setUnread(prev => prev + 1)
  }

  const send = useCallback(async (text) => {
    const msg = (text || input).trim()
    if (!msg || loading) return
    setInput('')

    addMessage({ role: 'user', content: msg })
    setLoading(true)
    setToolHint('Thinking...')

    try {
      const history = messages.slice(-14).map(m => ({
        role: m.role,
        content: m.content,
      }))

      const { data } = await api.post('/api/ai/chat', {
        message: msg,
        history,
        workspace_id: ws?.id,
      })

      if (data.tool_used) {
        setToolHint(`Running: ${data.tool_used.replace(/_/g, ' ')}...`)
        await new Promise(r => setTimeout(r, 400))
      }

      addMessage({
        role: 'assistant',
        content: data.reply,
        tool_used: data.tool_used,
      })
    } catch (e) {
      const detail = e.response?.data?.detail || e.message || 'Connection error'
      addMessage({
        role: 'assistant',
        content: `❌ **Error:** ${detail}\n\nMake sure GEMINI_API_KEY is set in docker-compose.yml and ai-service is running.`,
        isError: true,
      })
    } finally {
      setLoading(false)
      setToolHint('')
    }
  }, [input, loading, messages, ws])

  const clearChat = () => {
    setMessages([{
      role: 'assistant',
      content: 'Chat cleared! How can I help you manage your Docker infrastructure?',
      ts: Date.now(),
    }])
    setUnread(0)
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  // ── Floating button ────────────────────────────────────────────────────
  if (!open) {
    return (
      <button
        onClick={() => { setOpen(true); setUnread(0) }}
        title="Open AI Assistant"
        style={{
          position: 'fixed', bottom: 28, right: 28, zIndex: 9999,
          width: 56, height: 56, borderRadius: '50%', border: 'none',
          background: 'linear-gradient(135deg,#2563eb,#7c3aed)',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 24px rgba(124,58,237,0.5)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.12)'; e.currentTarget.style.boxShadow = '0 6px 30px rgba(124,58,237,0.7)' }}
        onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 4px 24px rgba(124,58,237,0.5)' }}
      >
        <Sparkles size={24} color="white" />
        {unread > 0 && (
          <div style={{
            position: 'absolute', top: -4, right: -4, width: 20, height: 20,
            borderRadius: '50%', background: '#ef4444', color: 'white',
            fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {unread > 9 ? '9+' : unread}
          </div>
        )}
      </button>
    )
  }

  // ── Chat window ────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @keyframes bounce { 0%,80%,100%{transform:scale(0)} 40%{transform:scale(1)} }
        @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        .ai-input:focus { border-color: #7c3aed !important; outline: none; }
        .ai-input::placeholder { color: #374151; }
        .ai-send:hover:not(:disabled) { background: linear-gradient(135deg,#1d4ed8,#6d28d9) !important; }
        .suggestion-chip:hover { border-color: #7c3aed !important; color: #a78bfa !important; background: rgba(124,58,237,0.1) !important; }
        .clear-btn:hover { color: white !important; }
        .close-btn:hover { color: white !important; }
      `}</style>

      <div style={{
        position: 'fixed', bottom: 28, right: 28, zIndex: 9999,
        width: 420, height: minimized ? 54 : 620,
        background: '#0f1117', border: '1px solid #1e2530',
        borderRadius: 16, display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,0.7), 0 0 0 1px rgba(124,58,237,0.2)',
        transition: 'height 0.25s cubic-bezier(0.4,0,0.2,1)',
        overflow: 'hidden',
      }}>

        {/* ── Header ──────────────────────────────────────────────────── */}
        <div
          onClick={() => setMinimized(m => !m)}
          style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '13px 16px',
            background: 'linear-gradient(135deg,#1e3a8a,#4c1d95)',
            flexShrink: 0, cursor: 'pointer', userSelect: 'none',
            borderBottom: minimized ? 'none' : '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'rgba(255,255,255,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Sparkles size={16} color="white" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'white' }}>AI Assistant</div>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.6)' }}>
              Gemini · {ws?.name || 'No workspace'} · {ws?.role || ''}
            </div>
          </div>
          <button
            className="clear-btn"
            onClick={e => { e.stopPropagation(); clearChat() }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', padding: 6, borderRadius: 6, transition: 'color 0.15s' }}
            title="Clear chat"
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={e => { e.stopPropagation(); setMinimized(m => !m) }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', padding: 6, borderRadius: 6, transition: 'color 0.15s' }}
          >
            {minimized ? <Maximize2 size={14} color="rgba(255,255,255,0.5)" /> : <Minimize2 size={14} color="rgba(255,255,255,0.5)" />}
          </button>
          <button
            className="close-btn"
            onClick={e => { e.stopPropagation(); setOpen(false) }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', padding: 6, borderRadius: 6, transition: 'color 0.15s' }}
          >
            <X size={16} />
          </button>
        </div>

        {!minimized && (
          <>
            {/* ── Messages ──────────────────────────────────────────── */}
            <div style={{
              flex: 1, overflowY: 'auto', padding: '16px 14px 8px',
              scrollbarWidth: 'thin', scrollbarColor: '#1e2530 transparent',
            }}>
              {messages.map((msg, i) => (
                <MessageBubble key={i} msg={msg} />
              ))}

              {loading && <TypingIndicator toolHint={toolHint} />}

              <div ref={bottomRef} />
            </div>

            {/* ── Suggestions (only at start) ────────────────────── */}
            {messages.length <= 1 && (
              <div style={{ padding: '0 14px 8px' }}>
                <div style={{ fontSize: 10, color: '#374151', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Quick actions
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {SUGGESTIONS.map(s => (
                    <button
                      key={s.msg}
                      className="suggestion-chip"
                      onClick={() => send(s.msg)}
                      style={{
                        padding: '5px 10px', borderRadius: 20, fontSize: 11,
                        background: 'transparent', border: '1px solid #1e2530',
                        color: '#6b7280', cursor: 'pointer', transition: 'all 0.15s',
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ── Disclaimer bar ─────────────────────────────────── */}
            <div style={{
              padding: '5px 14px', background: 'rgba(245,158,11,0.08)',
              borderTop: '1px solid rgba(245,158,11,0.15)',
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <AlertTriangle size={10} color="#f59e0b" />
              <span style={{ fontSize: 10, color: '#92400e' }}>
                AI can make mistakes. Verify critical actions in the UI.
              </span>
            </div>

            {/* ── Input ─────────────────────────────────────────── */}
            <div style={{
              padding: '10px 12px 14px', borderTop: '1px solid #1e2530',
              display: 'flex', gap: 8, flexShrink: 0,
            }}>
              <textarea
                ref={inputRef}
                className="ai-input"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Ask about containers, logs, images..."
                disabled={loading}
                rows={1}
                style={{
                  flex: 1, background: '#141820', border: '1px solid #1e2530',
                  borderRadius: 10, padding: '9px 12px', fontSize: 13,
                  color: '#e5e7eb', resize: 'none', fontFamily: 'inherit',
                  lineHeight: 1.5, maxHeight: 80, overflowY: 'auto',
                  transition: 'border-color 0.15s',
                }}
                onInput={e => {
                  e.target.style.height = 'auto'
                  e.target.style.height = Math.min(e.target.scrollHeight, 80) + 'px'
                }}
              />
              <button
                className="ai-send"
                onClick={() => send()}
                disabled={loading || !input.trim()}
                style={{
                  width: 38, height: 38, borderRadius: 10, border: 'none',
                  background: input.trim() && !loading
                    ? 'linear-gradient(135deg,#2563eb,#7c3aed)'
                    : '#1a2035',
                  cursor: input.trim() && !loading ? 'pointer' : 'not-allowed',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0, transition: 'all 0.15s', alignSelf: 'flex-end',
                }}
              >
                {loading
                  ? <Loader size={15} color="#6b7280" style={{ animation: 'spin 1s linear infinite' }} />
                  : <Send size={15} color={input.trim() ? 'white' : '#374151'} />
                }
              </button>
            </div>
          </>
        )}
      </div>
    </>
  )
}