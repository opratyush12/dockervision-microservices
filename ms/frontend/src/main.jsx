import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 10_000, refetchOnWindowFocus: false },
  },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <App />
    <Toaster position="bottom-right" toastOptions={{
      style: { background: '#141820', color: '#e5e7eb', border: '1px solid #1e2530', fontFamily: '"IBM Plex Sans", sans-serif', fontSize: '13px' },
      success: { iconTheme: { primary: '#22c55e', secondary: '#141820' } },
      error: { iconTheme: { primary: '#ef4444', secondary: '#141820' } },
    }} />
  </QueryClientProvider>
)
