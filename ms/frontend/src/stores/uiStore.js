import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useUIStore = create(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      notifications: [],
      addNotification: (n) => set((s) => ({ notifications: [n, ...s.notifications].slice(0, 50) })),
      clearNotifications: () => set({ notifications: [] }),
    }),
    { name: 'dockervision-ui', partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }) }
  )
)
