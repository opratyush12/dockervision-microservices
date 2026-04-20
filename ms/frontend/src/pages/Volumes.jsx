import React from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Trash2, HardDrive } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/client'
import { formatDate } from '../utils/format'

export default function Volumes() {
  const qc = useQueryClient()
  const { data:volumes=[], isLoading, refetch } = useQuery({
    queryKey:['volumes'], queryFn:()=>api.get('/api/volumes').then(r=>r.data), refetchInterval:15000,
  })
  const removeMut = useMutation({
    mutationFn: (name)=>api.delete(`/api/volumes/${name}`),
    onSuccess:()=>{toast.success('Volume removed');qc.invalidateQueries(['volumes'])},
    onError:(e)=>toast.error(e.response?.data?.detail||e.message),
  })

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:600, color:'#e5e7eb', margin:0 }}>Volumes</h1>
          <p style={{ fontSize:12, color:'#4b5563', marginTop:3 }}>{volumes.length} volumes</p>
        </div>
        <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14}/></button>
      </div>
      {isLoading ? <div style={{ color:'#4b5563', padding:'60px 0', textAlign:'center' }}>Loading…</div> : (
        <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, overflow:'hidden' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 100px 80px 180px 60px', padding:'10px 20px',
            borderBottom:'1px solid #1e2530', fontSize:11, color:'#4b5563', fontWeight:500, textTransform:'uppercase', letterSpacing:'0.05em' }}>
            {['Name','Driver','Scope','Created',''].map(h=><span key={h}>{h}</span>)}
          </div>
          {volumes.map(v=>(
            <div key={v.name} style={{ display:'grid', gridTemplateColumns:'1fr 100px 80px 180px 60px',
              padding:'12px 20px', borderBottom:'1px solid #1e2530', alignItems:'center' }}
              onMouseEnter={e=>e.currentTarget.style.background='#1a2035'}
              onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <HardDrive size={14} color="#4b5563"/>
                <span style={{ fontSize:13, fontFamily:'monospace', color:'#e5e7eb' }}>{v.name}</span>
              </div>
              <span style={{ fontSize:12, color:'#9ca3af' }}>{v.driver}</span>
              <span style={{ fontSize:12, color:'#6b7280' }}>{v.scope}</span>
              <span style={{ fontSize:12, color:'#6b7280' }}>{v.created_at?formatDate(v.created_at):'—'}</span>
              <div style={{ display:'flex', justifyContent:'flex-end' }}>
                <button className="btn-icon" onClick={()=>removeMut.mutate(v.name)} title="Remove"><Trash2 size={14}/></button>
              </div>
            </div>
          ))}
          {volumes.length===0 && <div style={{ padding:'40px 20px', textAlign:'center', color:'#374151' }}>No volumes found</div>}
        </div>
      )}
    </div>
  )
}
