import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Monitor, Cpu, HardDrive, Box, Image, Activity } from 'lucide-react'
import { getSystemInfo, getDiskUsage } from '../api/system'
import { formatBytes } from '../utils/format'

export default function System() {
  const { data:info } = useQuery({ queryKey:['system-info'], queryFn:()=>getSystemInfo().then(r=>r.data), refetchInterval:60000 })
  const { data:df } = useQuery({ queryKey:['system-df'], queryFn:()=>getDiskUsage().then(r=>r.data), refetchInterval:30000 })

  const cTotal = info?.Containers||0, cRun = info?.ContainersRunning||0
  const imgCount = info?.Images||0

  return (
    <div>
      <div style={{ marginBottom:20 }}>
        <h1 style={{ fontSize:20, fontWeight:600, color:'#e5e7eb', margin:0 }}>System</h1>
        <p style={{ fontSize:12, color:'#4b5563', marginTop:3 }}>Docker daemon info & disk usage</p>
      </div>

      {info && (
        <>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:12, marginBottom:24 }}>
            {[
              { label:'Docker Version', value:info.ServerVersion||'—', icon:Monitor, color:'#3b82f6' },
              { label:'Running Containers', value:`${cRun} / ${cTotal}`, icon:Box, color:'#22c55e' },
              { label:'Images', value:imgCount, icon:Image, color:'#a855f7' },
              { label:'CPUs', value:info.NCPU||'—', icon:Cpu, color:'#f59e0b' },
              { label:'Total Memory', value:formatBytes(info.MemTotal||0), icon:HardDrive, color:'#06b6d4' },
              { label:'Storage Driver', value:info.Driver||'—', icon:Activity, color:'#e879f9' },
            ].map(({label,value,icon:Icon,color})=>(
              <div key={label} style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'16px 18px', display:'flex', gap:14 }}>
                <div style={{ width:36, height:36, borderRadius:8, background:`${color}20`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  <Icon size={16} color={color}/>
                </div>
                <div>
                  <div style={{ fontSize:11, color:'#4b5563', marginBottom:4 }}>{label}</div>
                  <div style={{ fontSize:15, fontFamily:'monospace', fontWeight:500, color:'#e5e7eb' }}>{value}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'18px 20px', marginBottom:24 }}>
            <div style={{ fontSize:12, fontWeight:500, color:'#9ca3af', marginBottom:14, textTransform:'uppercase', letterSpacing:'0.05em' }}>Daemon Details</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
              {[
                ['OS', info.OSType],
                ['Architecture', info.Architecture],
                ['Kernel', info.KernelVersion],
                ['OS Version', info.OperatingSystem],
                ['Docker Root', info.DockerRootDir],
                ['Swarm Mode', info.Swarm?.LocalNodeState||'inactive'],
              ].map(([k,v])=>(
                <div key={k}>
                  <div style={{ fontSize:11, color:'#4b5563', marginBottom:3 }}>{k}</div>
                  <div style={{ fontSize:12, fontFamily:'monospace', color:'#9ca3af' }}>{v||'—'}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {df && (
        <div style={{ background:'#141820', border:'1px solid #1e2530', borderRadius:8, padding:'18px 20px' }}>
          <div style={{ fontSize:12, fontWeight:500, color:'#9ca3af', marginBottom:16, textTransform:'uppercase', letterSpacing:'0.05em' }}>Disk Usage</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
            {[
              { label:'Images', data:df.Images, color:'#a855f7' },
              { label:'Containers', data:df.Containers, color:'#3b82f6' },
              { label:'Volumes', data:df.Volumes, color:'#22c55e' },
              { label:'Build Cache', data:df.BuildCache, color:'#f59e0b' },
            ].map(({label,data,color})=>{
              const size = data?.reduce((a,i)=>a+(i.Size||i.SharedSize||0),0)||0
              const count = data?.length||0
              return (
                <div key={label} style={{ background:'#0f1117', borderRadius:8, padding:'16px' }}>
                  <div style={{ width:32, height:3, borderRadius:2, background:color, marginBottom:12 }}/>
                  <div style={{ fontSize:18, fontFamily:'monospace', fontWeight:600, color:'#e5e7eb' }}>{formatBytes(size)}</div>
                  <div style={{ fontSize:12, color:'#4b5563', marginTop:4 }}>{count} {label.toLowerCase()}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
