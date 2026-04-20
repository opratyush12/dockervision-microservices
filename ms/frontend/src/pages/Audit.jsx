import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import api from '../api/client'
import { formatDate } from '../utils/format'

export default function Audit() {
  const [page, setPage] = useState(0)
  const { data, isLoading, refetch } = useQuery({
    queryKey:['audit', page],
    queryFn:()=>api.get('/api/audit', { params: { offset: page*50, limit:50 } }).then(r=>r.data).catch(()=>[]),
    refetchInterval:30000,
  })
  const logs = Array.isArray(data) ? data : []

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:600, color:'#e5e7eb', margin:0 }}>Audit Log</h1>
          <p style={{ fontSize:12, color:'#4b5563', marginTop:3 }}>All state-mutating operations</p>
        </div>
        <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14}/></button>
      </div>
      {isLoading ? <div style={{ color:'#4b5563', padding:'60px 0', textAlign:'center' }}>Loading…</div> : (
        <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
          {logs.length===0 ? (
            <div style={{ padding:'60px 20px', textAlign:'center', color:'#374151' }}>No audit records</div>
          ) : logs.map((log, i)=>(
            <div key={log.id||i} style={{ display:'grid', gridTemplateColumns:'180px 1fr 120px 140px 80px',
              padding:'10px 20px', borderBottom:'1px solid #1e2530', alignItems:'center', gap:12 }}
              onMouseEnter={e=>e.currentTarget.style.background='#1a2035'}
              onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
              <span style={{ fontSize:11, color:'#4b5563', fontFamily:'monospace' }}>{log.created_at?formatDate(log.created_at):'—'}</span>
              <span style={{ fontSize:12, fontFamily:'monospace', color:'#60a5fa' }}>{log.action}</span>
              <span style={{ fontSize:12, fontFamily:'monospace', color:'#9ca3af', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{log.target_name||log.target_id||'—'}</span>
              <span style={{ fontSize:12, color:'#6b7280' }}>{log.user_id||'system'}</span>
              <span className={`badge badge-${log.result==='success'?'green':'red'}`}>{log.result}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
