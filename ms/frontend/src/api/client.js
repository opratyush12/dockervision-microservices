import axios from 'axios'

const api = axios.create({
  baseURL: '',
  withCredentials: true,
  timeout: 30000,
})

// Attach token AND active workspace on every request
api.interceptors.request.use((config) => {
  try {
    const stored = localStorage.getItem('dockervision-auth')
    if (stored) {
      const parsed = JSON.parse(stored)
      const token = parsed?.state?.token
      const workspaceId = parsed?.state?.activeWorkspaceId

      if (token) {
        config.headers['Authorization'] = `Bearer ${token}`
      }
      if (workspaceId) {
        config.headers['X-Workspace-ID'] = workspaceId
      }
    }
  } catch {}
  return config
})

// On 401 - clear auth and go to login
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('dockervision-auth')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default api