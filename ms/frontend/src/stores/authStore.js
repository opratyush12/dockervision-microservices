import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import api from '../api/client'

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      activeWorkspaceId: null,

      login: async (username, password) => {
        const { data } = await api.post('/auth/login', { username, password })
        set({ token: data.access_token, isAuthenticated: true })
        const me = await api.get('/auth/me')
        const user = me.data
        set({ user })
        // Auto-select first workspace
        if (user.workspaces?.length > 0 && !get().activeWorkspaceId) {
          set({ activeWorkspaceId: user.workspaces[0].id })
        }
      },

      logout: () => {
        try { api.post('/auth/logout') } catch {}
        localStorage.removeItem('dockervision-auth')
        set({ user: null, token: null, isAuthenticated: false, activeWorkspaceId: null })
        window.location.href = '/login'
      },

      setActiveWorkspace: (workspaceId) => {
        set({ activeWorkspaceId: workspaceId })
      },

      refreshMe: async () => {
        try {
          const me = await api.get('/auth/me')
          set({ user: me.data })
        } catch {}
      },

      getActiveWorkspace: () => {
        const { user, activeWorkspaceId } = get()
        if (!user?.workspaces) return null
        return user.workspaces.find(w => w.id === activeWorkspaceId) || user.workspaces[0] || null
      },

      getActiveRole: () => {
        const ws = get().getActiveWorkspace()
        return ws?.role || 'viewer'
      },
    }),
    {
      name: 'dockervision-auth',
      partialize: (s) => ({
        token: s.token,
        isAuthenticated: s.isAuthenticated,
        user: s.user,
        activeWorkspaceId: s.activeWorkspaceId,
      }),
    }
  )
)
