import React, { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import Layout from './components/Layout/Layout'
import Login from './pages/Login'
import JoinWorkspace from './pages/JoinWorkspace'
import Containers from './pages/Containers'
import ContainerDetail from './pages/ContainerDetail'
import Images from './pages/Images'
import Volumes from './pages/Volumes'
import Networks from './pages/Networks'
import Compose from './pages/Compose'
import System from './pages/System'
import TerminalPage from './pages/TerminalPage'
import Audit from './pages/Audit'
import Settings from './pages/Settings'
import WorkspacePage from './pages/WorkspacePage'
import AIChat from './components/AIChat'

function PrivateRoute({ children }) {
  const { isAuthenticated } = useAuthStore()
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

export default function App() {
  const { isAuthenticated, refreshMe } = useAuthStore()

  useEffect(() => {
    if (isAuthenticated) refreshMe()
    const pending = localStorage.getItem('pending_invite')
    if (pending && isAuthenticated) {
      localStorage.removeItem('pending_invite')
      window.location.href = `/join/${pending}`
    }
  }, [isAuthenticated])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/join/:token" element={<JoinWorkspace />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<Navigate to="/containers" replace />} />
          <Route path="containers" element={<Containers />} />
          <Route path="containers/:id" element={<ContainerDetail />} />
          <Route path="images" element={<Images />} />
          <Route path="volumes" element={<Volumes />} />
          <Route path="networks" element={<Networks />} />
          <Route path="compose" element={<Compose />} />
          <Route path="system" element={<System />} />
          <Route path="terminal" element={<TerminalPage />} />
          <Route path="audit" element={<Audit />} />
          <Route path="settings" element={<Settings />} />
          <Route path="workspace" element={<WorkspacePage />} />
        </Route>
      </Routes>

      {/* AI Chat — shown on all pages when logged in */}
      {isAuthenticated && <AIChat />}
    </BrowserRouter>
  )
}