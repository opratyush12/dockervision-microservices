import React from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import { useUIStore } from '../../stores/uiStore'

export default function Layout() {
  const { sidebarCollapsed } = useUIStore()
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#0a0c10' }}>
      <Sidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <Header />
        <main style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
