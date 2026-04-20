import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, ZoomIn, ZoomOut, Maximize2, Info } from 'lucide-react'
import * as d3 from 'd3'
import api from '../api/client'

const DRIVER_COLORS = {
  bridge: { fill: '#1e3a5f', stroke: '#3b82f6', label: '#60a5fa' },
  overlay: { fill: '#2d1b69', stroke: '#8b5cf6', label: '#a78bfa' },
  host: { fill: '#451a03', stroke: '#f59e0b', label: '#fbbf24' },
  macvlan: { fill: '#064e3b', stroke: '#10b981', label: '#34d399' },
  ipvlan: { fill: '#164e63', stroke: '#06b6d4', label: '#22d3ee' },
  none: { fill: '#1f2937', stroke: '#6b7280', label: '#9ca3af' },
}

function useNetworkTopology() {
  return useQuery({
    queryKey: ['network-topology'],
    queryFn: () => api.get('/api/networks/topology').then(r => r.data),
    refetchInterval: 10000,
  })
}

function useAllContainers() {
  return useQuery({
    queryKey: ['containers', { all: true }],
    queryFn: () => api.get('/api/containers?all=true').then(r => r.data),
    refetchInterval: 10000,
  })
}

export default function Networks() {
  const [view, setView] = useState('topology')
  const { data: topology, isLoading: topoLoading, refetch } = useNetworkTopology()
  const { data: containers = [] } = useAllContainers()
  const { data: networkList = [] } = useQuery({
    queryKey: ['networks'],
    queryFn: () => api.get('/api/networks').then(r => r.data),
  })

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#e5e7eb', margin: 0 }}>Networks</h1>
          <p style={{ fontSize: 12, color: '#4b5563', marginTop: 3 }}>
            {networkList.length} networks · {containers.filter(c => c.state === 'running').length} containers connected
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ display: 'flex', background: '#141820', border: '1px solid #1e2530', borderRadius: 6, overflow: 'hidden' }}>
            {['topology', 'list'].map(v => (
              <button key={v} onClick={() => setView(v)} style={{
                padding: '6px 16px', fontSize: 12, fontWeight: 500, cursor: 'pointer',
                background: view === v ? '#1e2d4a' : 'transparent',
                color: view === v ? '#60a5fa' : '#6b7280',
                border: 'none', transition: 'all 0.1s',
              }}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={refetch}><RefreshCw size={14} /></button>
        </div>
      </div>

      {view === 'topology' ? (
        <TopologyGraph topology={topology} containers={containers} isLoading={topoLoading} />
      ) : (
        <NetworkList networks={networkList} containers={containers} />
      )}
    </div>
  )
}

// ─── Topology Graph ───────────────────────────────────────────────────────────
function TopologyGraph({ topology, containers, isLoading }) {
  const svgRef = useRef(null)
  const wrapperRef = useRef(null)
  const simRef = useRef(null)
  const [tooltip, setTooltip] = useState(null)
  const [selected, setSelected] = useState(null)
  const [zoom, setZoom] = useState(1)

  const buildGraph = useCallback(() => {
    if (!topology || !svgRef.current) return
    const el = svgRef.current
    const W = el.clientWidth || 900
    const H = el.clientHeight || 580

    d3.select(el).selectAll('*').remove()

    const svg = d3.select(el)
    const g = svg.append('g').attr('class', 'root')

    // Arrow markers
    const defs = svg.append('defs')
    const addMarker = (id, color) => {
      defs.append('marker')
        .attr('id', id)
        .attr('viewBox', '0 0 10 10')
        .attr('refX', 20).attr('refY', 5)
        .attr('markerWidth', 6).attr('markerHeight', 6)
        .attr('orient', 'auto-start-reverse')
        .append('path')
        .attr('d', 'M 0 0 L 10 5 L 0 10 z')
        .attr('fill', color)
    }
    addMarker('arrow-bridge', '#3b82f6')
    addMarker('arrow-overlay', '#8b5cf6')
    addMarker('arrow-host', '#f59e0b')
    addMarker('arrow-default', '#6b7280')

    // Build nodes and links from topology
    const nodes = []
    const links = []
    const networkNodeMap = new Map()
    const containerNodeMap = new Map()

      // Network nodes
      ; (topology.networks || []).forEach(net => {
        const colors = DRIVER_COLORS[net.driver] || DRIVER_COLORS.none
        const node = {
          id: `net-${net.id}`,
          type: 'network',
          label: net.name,
          sublabel: net.driver,
          subnet: net.subnet,
          gateway: net.gateway,
          driver: net.driver,
          containerCount: net.containers?.length || 0,
          colors,
          r: Math.max(32, 24 + (net.containers?.length || 0) * 3),
          fx: null, fy: null,
        }
        nodes.push(node)
        networkNodeMap.set(net.id, node)
      })

      // Container nodes (from topology containers list)
      ; (topology.networks || []).forEach(net => {
        ; (net.containers || []).forEach(c => {
          if (!containerNodeMap.has(c.id)) {
            const fullContainer = containers.find(fc => fc.id === c.id || fc.full_id?.startsWith(c.id))
            const node = {
              id: `c-${c.id}`,
              type: 'container',
              label: c.name || c.id.slice(0, 12),
              ip: c.ip,
              mac: c.mac,
              state: fullContainer?.state || 'unknown',
              image: fullContainer?.image || '',
              ports: fullContainer?.ports || [],
              r: 24,
              colors: {
                fill: fullContainer?.state === 'running' ? '#0f2d1a' : '#1f1f1f',
                stroke: fullContainer?.state === 'running' ? '#22c55e' : '#4b5563',
                label: fullContainer?.state === 'running' ? '#4ade80' : '#9ca3af',
              },
            }
            nodes.push(node)
            containerNodeMap.set(c.id, node)
          }
          // Link container → network
          const netNode = networkNodeMap.get(net.id)
          const cNode = containerNodeMap.get(c.id)
          if (netNode && cNode) {
            links.push({
              source: cNode.id,
              target: netNode.id,
              driver: net.driver,
              ip: c.ip,
              type: 'member',
            })
          }
        })
      })

      // Port binding links (dashed)
      ; (topology.port_bindings || []).forEach(pb => {
        const cNode = containerNodeMap.get(pb.container_id)
        if (cNode) {
          cNode._ports = cNode._ports || []
          cNode._ports.push(`${pb.host_port}→${pb.container_port}/${pb.protocol}`)
        }
      })

    if (nodes.length === 0) {
      svg.append('text')
        .attr('x', W / 2).attr('y', H / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', '#374151').attr('font-size', 14)
        .text('No network topology data available')
      return
    }

    // Force simulation
    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(d => d.type === 'member' ? 110 : 160).strength(0.6))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide().radius(d => d.r + 20))
      .force('x', d3.forceX(W / 2).strength(0.05))
      .force('y', d3.forceY(H / 2).strength(0.05))
    simRef.current = sim

    // Zoom behaviour
    const zoomBehavior = d3.zoom()
      .scaleExtent([0.2, 4])
      .on('zoom', e => {
        g.attr('transform', e.transform)
        setZoom(e.transform.k)
      })
    svg.call(zoomBehavior)

    // Links
    const linkGroup = g.append('g').attr('class', 'links')
    const linkEl = linkGroup.selectAll('line')
      .data(links).enter().append('line')
      .attr('stroke', d => (DRIVER_COLORS[d.driver] || DRIVER_COLORS.none).stroke)
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', d => d.type === 'port' ? '5,4' : null)
      .attr('stroke-opacity', 0.6)
      .attr('marker-end', d => `url(#arrow-${d.driver || 'default'})`)

    // Link labels (IP addresses on hover via proximity)
    const linkLabelEl = linkGroup.selectAll('text')
      .data(links.filter(l => l.ip)).enter().append('text')
      .attr('font-size', 9).attr('fill', '#374151')
      .attr('text-anchor', 'middle')
      .attr('pointer-events', 'none')
      .text(d => d.ip)

    // Node groups
    const nodeGroup = g.append('g').attr('class', 'nodes')
    const nodeEl = nodeGroup.selectAll('g')
      .data(nodes).enter().append('g')
      .attr('class', 'node')
      .style('cursor', 'pointer')
      .call(d3.drag()
        .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y })
        .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y })
        .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null })
      )
      .on('click', (e, d) => { e.stopPropagation(); setSelected(prev => prev?.id === d.id ? null : d) })
      .on('mouseenter', (e, d) => {
        d3.select(e.currentTarget).select('circle').attr('filter', 'brightness(1.3)')
        setTooltip({ d, x: e.clientX, y: e.clientY })
      })
      .on('mousemove', (e) => setTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null))
      .on('mouseleave', (e, d) => {
        d3.select(e.currentTarget).select('circle').attr('filter', null)
        setTooltip(null)
      })

    svg.on('click', () => setSelected(null))

    // Network nodes — hexagon-like large circle with thick border
    nodeEl.filter(d => d.type === 'network').append('circle')
      .attr('r', d => d.r)
      .attr('fill', d => d.colors.fill)
      .attr('stroke', d => d.colors.stroke)
      .attr('stroke-width', 2.5)

    // Driver badge ring
    nodeEl.filter(d => d.type === 'network').append('circle')
      .attr('r', d => d.r + 6)
      .attr('fill', 'none')
      .attr('stroke', d => d.colors.stroke)
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4,3')
      .attr('stroke-opacity', 0.4)

    // Container nodes — rounded square via circle
    nodeEl.filter(d => d.type === 'container').append('circle')
      .attr('r', d => d.r)
      .attr('fill', d => d.colors.fill)
      .attr('stroke', d => d.colors.stroke)
      .attr('stroke-width', 2)

    // Running pulse ring
    nodeEl.filter(d => d.type === 'container' && d.state === 'running').append('circle')
      .attr('r', d => d.r + 4)
      .attr('fill', 'none')
      .attr('stroke', '#22c55e')
      .attr('stroke-width', 1)
      .attr('stroke-opacity', 0.3)

    // Node labels
    nodeEl.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.type === 'network' ? '0.1em' : '-0.1em')
      .attr('fill', d => d.colors.label)
      .attr('font-size', d => d.type === 'network' ? 11 : 10)
      .attr('font-weight', 500)
      .attr('font-family', 'monospace')
      .attr('pointer-events', 'none')
      .text(d => d.label.length > 14 ? d.label.slice(0, 12) + '…' : d.label)

    // Sublabel (driver for networks, state for containers)
    nodeEl.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.type === 'network' ? '1.4em' : '1.2em')
      .attr('fill', d => d.type === 'network' ? d.colors.stroke : d.colors.stroke)
      .attr('font-size', 9)
      .attr('font-family', 'monospace')
      .attr('pointer-events', 'none')
      .text(d => d.type === 'network' ? d.driver : d.state)

    // Tick
    sim.on('tick', () => {
      linkEl
        .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y)

      linkLabelEl
        .attr('x', d => (d.source.x + d.target.x) / 2)
        .attr('y', d => (d.source.y + d.target.y) / 2 - 4)

      nodeEl.attr('transform', d => `translate(${d.x},${d.y})`)
    })

    // Auto-fit after simulation settles
    setTimeout(() => {
      sim.stop()
      const bounds = g.node().getBBox()
      if (bounds.width > 0) {
        const scale = Math.min(0.9, Math.min(W / bounds.width, H / bounds.height) * 0.85)
        const tx = W / 2 - scale * (bounds.x + bounds.width / 2)
        const ty = H / 2 - scale * (bounds.y + bounds.height / 2)
        svg.transition().duration(600).call(
          zoomBehavior.transform,
          d3.zoomIdentity.translate(tx, ty).scale(scale)
        )
      }
    }, 1800)

  }, [topology, containers])

  useEffect(() => {
    buildGraph()
    return () => simRef.current?.stop()
  }, [buildGraph])

  useEffect(() => {
    const ro = new ResizeObserver(() => buildGraph())
    if (wrapperRef.current) ro.observe(wrapperRef.current)
    return () => ro.disconnect()
  }, [buildGraph])

  return (
    <div style={{ position: 'relative' }}>
      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
        {Object.entries(DRIVER_COLORS).map(([driver, colors]) => (
          <div key={driver} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: colors.fill, border: `2px solid ${colors.stroke}` }} />
            <span style={{ fontSize: 11, color: '#6b7280' }}>{driver}</span>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#0f2d1a', border: '2px solid #22c55e' }} />
          <span style={{ fontSize: 11, color: '#6b7280' }}>running container</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#1f1f1f', border: '2px solid #4b5563' }} />
          <span style={{ fontSize: 11, color: '#6b7280' }}>stopped container</span>
        </div>
      </div>

      {/* Zoom controls */}
      <div style={{ position: 'absolute', top: 50, right: 12, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button className="btn-icon" style={{ background: '#141820', border: '1px solid #1e2530' }}
          onClick={() => { const s = svgRef.current; if (s) d3.select(s).transition().call(d3.zoom().scaleBy, 1.3) }}>
          <ZoomIn size={14} />
        </button>
        <button className="btn-icon" style={{ background: '#141820', border: '1px solid #1e2530' }}
          onClick={() => { const s = svgRef.current; if (s) d3.select(s).transition().call(d3.zoom().scaleBy, 0.7) }}>
          <ZoomOut size={14} />
        </button>
        <button className="btn-icon" style={{ background: '#141820', border: '1px solid #1e2530' }}
          onClick={() => buildGraph()}>
          <Maximize2 size={14} />
        </button>
      </div>

      {/* Canvas */}
      <div ref={wrapperRef} style={{ background: '#090b0e', border: '1px solid #1e2530', borderRadius: 10, height: 580, overflow: 'hidden', position: 'relative' }}>
        {isLoading && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4b5563' }}>
            Loading topology…
          </div>
        )}
        <svg ref={svgRef} width="100%" height="100%" style={{ display: 'block' }} />
      </div>

      {/* Tooltip */}
      {tooltip && <NodeTooltip d={tooltip.d} x={tooltip.x} y={tooltip.y} />}

      {/* Selected node detail panel */}
      {selected && <NodeDetailPanel node={selected} onClose={() => setSelected(null)} topology={topology} />}
    </div>
  )
}

function NodeTooltip({ d, x, y }) {
  return (
    <div style={{
      position: 'fixed', left: x + 12, top: y - 10, zIndex: 500,
      background: '#1a2035', border: '1px solid #2d3a50',
      borderRadius: 8, padding: '10px 14px', pointerEvents: 'none',
      maxWidth: 260, boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
    }}>
      {d.type === 'network' ? (
        <>
          <div style={{ fontSize: 13, fontWeight: 600, color: d.colors.label, marginBottom: 6 }}>{d.label}</div>
          <Row k="Type" v="Network" />
          <Row k="Driver" v={d.driver} />
          {d.subnet && <Row k="Subnet" v={d.subnet} mono />}
          {d.gateway && <Row k="Gateway" v={d.gateway} mono />}
          <Row k="Containers" v={d.containerCount} />
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: d.colors.stroke, flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#e5e7eb' }}>{d.label}</span>
          </div>
          <Row k="Type" v="Container" />
          <Row k="State" v={d.state} />
          {d.image && <Row k="Image" v={d.image.length > 30 ? d.image.slice(0, 28) + '…' : d.image} mono />}
          {d.ip && <Row k="IP" v={d.ip} mono />}
          {d._ports?.length > 0 && <Row k="Ports" v={d._ports.join(', ')} mono />}
        </>
      )}
      <div style={{ fontSize: 10, color: '#374151', marginTop: 8 }}>Click to pin details</div>
    </div>
  )
}

function Row({ k, v, mono }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
      <span style={{ fontSize: 11, color: '#4b5563' }}>{k}</span>
      <span style={{ fontSize: 11, fontFamily: mono ? 'monospace' : undefined, color: '#9ca3af', textAlign: 'right' }}>{v}</span>
    </div>
  )
}

function NodeDetailPanel({ node, onClose, topology }) {
  const isNetwork = node.type === 'network'
  const netData = isNetwork
    ? topology?.networks?.find(n => `net-${n.id}` === node.id)
    : null

  const containerNetworks = !isNetwork
    ? topology?.networks?.filter(n => n.containers?.some(c => `c-${c.id}` === node.id))
    : null

  const portBindings = !isNetwork
    ? topology?.port_bindings?.filter(pb => `c-${pb.container_id}` === node.id)
    : null

  const volumeMounts = !isNetwork
    ? topology?.volume_mounts?.filter(vm => `c-${vm.container_id}` === node.id)
    : null

  return (
    <div style={{
      position: 'absolute', top: 50, left: 12, width: 280, zIndex: 20,
      background: '#141820', border: `1px solid ${node.colors.stroke}`,
      borderRadius: 10, overflow: 'hidden',
      boxShadow: `0 0 0 1px ${node.colors.stroke}30, 0 8px 32px rgba(0,0,0,0.5)`,
    }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #1e2530', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: node.colors.stroke }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e5e7eb' }}>{node.label}</span>
        </div>
        <button className="btn-icon" style={{ padding: 4 }} onClick={onClose}>✕</button>
      </div>

      <div style={{ padding: '12px 16px', maxHeight: 400, overflowY: 'auto' }}>
        {isNetwork && netData ? (
          <>
            <Section title="Network Info">
              <Row k="Driver" v={node.driver} />
              <Row k="Subnet" v={netData.subnet || '—'} mono />
              <Row k="Gateway" v={netData.gateway || '—'} mono />
              <Row k="Containers" v={netData.containers?.length || 0} />
            </Section>
            {netData.containers?.length > 0 && (
              <Section title="Connected Containers">
                {netData.containers.map(c => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, padding: '5px 8px', background: '#0f1117', borderRadius: 5 }}>
                    <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#9ca3af' }}>{c.name || c.id.slice(0, 12)}</span>
                    <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#60a5fa' }}>{c.ip?.split('/')[0]}</span>
                  </div>
                ))}
              </Section>
            )}
          </>
        ) : (
          <>
            <Section title="Container Info">
              <Row k="State" v={node.state} />
              {node.image && <Row k="Image" v={node.image.length > 28 ? node.image.slice(0, 26) + '…' : node.image} mono />}
              {node.ip && <Row k="IP" v={node.ip} mono />}
            </Section>
            {containerNetworks?.length > 0 && (
              <Section title="Networks">
                {containerNetworks.map(n => (
                  <div key={n.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, padding: '5px 8px', background: '#0f1117', borderRadius: 5 }}>
                    <span style={{ fontSize: 11, color: (DRIVER_COLORS[n.driver] || DRIVER_COLORS.none).label }}>{n.name}</span>
                    <span style={{ fontSize: 10, color: '#4b5563' }}>{n.driver}</span>
                  </div>
                ))}
              </Section>
            )}
            {portBindings?.length > 0 && (
              <Section title="Port Bindings">
                {portBindings.map((pb, i) => (
                  <div key={i} style={{ fontSize: 11, fontFamily: 'monospace', color: '#9ca3af', marginBottom: 4, display: 'flex', gap: 6 }}>
                    <span style={{ color: '#60a5fa' }}>{pb.host_port}</span>
                    <span style={{ color: '#374151' }}>→</span>
                    <span>{pb.container_port}/{pb.protocol}</span>
                  </div>
                ))}
              </Section>
            )}
            {volumeMounts?.length > 0 && (
              <Section title="Volume Mounts">
                {volumeMounts.map((vm, i) => (
                  <div key={i} style={{ fontSize: 11, marginBottom: 4, padding: '4px 8px', background: '#0f1117', borderRadius: 4 }}>
                    <div style={{ fontFamily: 'monospace', color: '#a78bfa', fontSize: 10 }}>{vm.volume_name}</div>
                    <div style={{ fontFamily: 'monospace', color: '#6b7280', fontSize: 10 }}>{vm.mount_path}</div>
                  </div>
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 10, color: '#4b5563', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  )
}

// ─── List View ────────────────────────────────────────────────────────────────
function NetworkList({ networks, containers }) {
  return (
    <div style={{ background: '#141820', border: '1px solid #1e2530', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 70px 70px 200px', padding: '10px 20px', borderBottom: '1px solid #1e2530', fontSize: 11, color: '#4b5563', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {['Name', 'Driver', 'Scope', 'Internal', 'Subnet'].map(h => <span key={h}>{h}</span>)}
      </div>
      {networks.map(n => {
        const subnet = n.ipam?.Config?.[0]?.Subnet || '—'
        const colors = DRIVER_COLORS[n.driver] || DRIVER_COLORS.none
        const containerCount = Object.keys(n.containers || {}).length
        return (
          <div key={n.full_id} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 70px 70px 200px', padding: '12px 20px', borderBottom: '1px solid #1e2530', alignItems: 'center' }}
            onMouseEnter={e => e.currentTarget.style.background = '#1a2035'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: colors.stroke, flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: '#e5e7eb' }}>{n.name}</span>
                {containerCount > 0 && (
                  <span style={{ fontSize: 10, color: '#4b5563', background: '#1e2530', padding: '1px 6px', borderRadius: 10 }}>{containerCount} containers</span>
                )}
              </div>
              <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#374151', marginTop: 2 }}>{n.id}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: colors.stroke }} />
              <span style={{ fontSize: 12, color: colors.label }}>{n.driver}</span>
            </div>
            <span style={{ fontSize: 12, color: '#6b7280' }}>{n.scope}</span>
            <span style={{ fontSize: 12, color: n.internal ? '#fbbf24' : '#374151' }}>{n.internal ? 'Yes' : 'No'}</span>
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#6b7280' }}>{subnet}</span>
          </div>
        )
      })}
      {networks.length === 0 && <div style={{ padding: '40px 20px', textAlign: 'center', color: '#374151' }}>No networks found</div>}
    </div>
  )
}
