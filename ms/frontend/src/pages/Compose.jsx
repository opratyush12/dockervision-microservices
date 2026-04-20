import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Layers, RefreshCw, Play, Square } from 'lucide-react'
import api from '../api/client'

export default function Compose() {
  const { data:projects=[], isLoading, refetch } = useQuery({
    queryKey:['compose'], queryFn:()=>api.get('/api/compose').then(r=>r.data), refetchInterval:15000,
  })

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:600, color:'#e5e7eb', margin:0 }}>Compose Projects</h1>
          <p style={{ fontSize:12, color:'#4b5563', marginTop:3 }}>{projects.length} projects</p>
        </div>
        <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14}/></button>
      </div>
      {isLoading ? <div style={{ color:'#4b5563', padding:'60px 0', textAlign:'center' }}>Loading…</div> :
        projects.length===0 ? (
          <div style={{ textAlign:'center', padding:'60px 0' }}>
            <Layers size={40} color="#1e2530" style={{ marginBottom:16 }}/>
            <p style={{ color:'#4b5563', fontSize:14 }}>No Compose projects detected</p>
            <p style={{ color:'#374151', fontSize:12 }}>Projects are detected from container labels (com.docker.compose.project)</p>
          </div>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))', gap:14 }}>
            {projects.map(p=>(
              <div key={p.name} style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:10, padding:'18px 20px' }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <Layers size={16} color="#a855f7"/>
                    <span style={{ fontSize:14, fontWeight:600, color:'#e5e7eb' }}>{p.name}</span>
                  </div>
                  <span className="badge badge-green">{p.services?.filter(s=>s.state==='running').length}/{p.services?.length} up</span>
                </div>
                <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                  {p.services?.map((s,i)=>(
                    <div key={i} style={{ display:'flex', alignItems:'center', gap:8, padding:'6px 10px', background:'#0f1117', borderRadius:6 }}>
                      <div style={{ width:6, height:6, borderRadius:'50%', background:s.state==='running'?'#22c55e':'#ef4444' }}/>
                      <span style={{ fontSize:12, fontFamily:'monospace', color:'#9ca3af' }}>{s.name}</span>
                      <span style={{ fontSize:11, color:'#374151', marginLeft:'auto' }}>{s.container_id}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      }
    </div>
  )
}
