import api from './client'

// ─── Containers ───────────────────────────────────────────────────────────────
export const containerApi = {
  list: (params = {}) => api.get('/api/containers', { params }),
  get: (id) => api.get(`/api/containers/${id}`),
  inspect: (id) => api.get(`/api/containers/${id}/inspect`),
  create: (data) => api.post('/api/containers/create', data),
  start: (id) => api.post(`/api/containers/${id}/start`),
  stop: (id, timeout = 10) => api.post(`/api/containers/${id}/stop`, null, { params: { timeout } }),
  restart: (id) => api.post(`/api/containers/${id}/restart`),
  pause: (id) => api.post(`/api/containers/${id}/pause`),
  unpause: (id) => api.post(`/api/containers/${id}/unpause`),
  kill: (id, signal = 'SIGKILL') => api.post(`/api/containers/${id}/kill`, null, { params: { signal } }),
  remove: (id, force = false, v = false) => api.delete(`/api/containers/${id}`, { params: { force, v } }),
  rename: (id, name) => api.post(`/api/containers/${id}/rename`, { name }),
  update: (id, data) => api.post(`/api/containers/${id}/update`, data),
  logs: (id, params = {}) => api.get(`/api/containers/${id}/logs`, { params }),
  stats: (id) => api.get(`/api/containers/${id}/stats`),
  diff: (id) => api.get(`/api/containers/${id}/diff`),
  top: (id, ps_args = 'aux') => api.get(`/api/containers/${id}/top`, { params: { ps_args } }),
  health: (id) => api.get(`/api/containers/${id}/health`),
  commit: (id, data) => api.post(`/api/containers/${id}/commit`, data),
  execRun: (id, data) => api.post(`/api/containers/${id}/exec/run`, data),
  batch: (data) => api.post('/api/containers/batch', data),
}

// ─── Images ───────────────────────────────────────────────────────────────────
export const imageApi = {
  list: (params = {}) => api.get('/api/images', { params }),
  search: (term, limit = 25) => api.get('/api/images/search', { params: { term, limit } }),
  inspect: (id) => api.get(`/api/images/${id}/inspect`),
  history: (id) => api.get(`/api/images/${id}/history`),
  tag: (id, data) => api.post(`/api/images/${id}/tag`, data),
  remove: (id, force = false) => api.delete(`/api/images/${id}`, { params: { force } }),
  prune: (all = false) => api.delete('/api/images/prune', { params: { all } }),
}

// ─── Volumes ──────────────────────────────────────────────────────────────────
export const volumeApi = {
  list: (params = {}) => api.get('/api/volumes', { params }),
  create: (data) => api.post('/api/volumes/create', data),
  inspect: (name) => api.get(`/api/volumes/${name}/inspect`),
  remove: (name, force = false) => api.delete(`/api/volumes/${name}`, { params: { force } }),
  prune: () => api.delete('/api/volumes/prune'),
  browseFiles: (name, path = '/') => api.get(`/api/volumes/${name}/files`, { params: { path } }),
}

// ─── Networks ─────────────────────────────────────────────────────────────────
export const networkApi = {
  list: (params = {}) => api.get('/api/networks', { params }),
  topology: () => api.get('/api/networks/topology'),
  create: (data) => api.post('/api/networks/create', data),
  inspect: (id) => api.get(`/api/networks/${id}/inspect`),
  connect: (id, data) => api.post(`/api/networks/${id}/connect`, data),
  disconnect: (id, data) => api.post(`/api/networks/${id}/disconnect`, data),
  remove: (id) => api.delete(`/api/networks/${id}`),
  prune: () => api.delete('/api/networks/prune'),
}

// ─── System ───────────────────────────────────────────────────────────────────
export const systemApi = {
  info: () => api.get('/api/system/info'),
  version: () => api.get('/api/system/version'),
  df: (verbose = false) => api.get('/api/system/df', { params: { verbose } }),
  prune: (data) => api.post('/api/system/prune', data),
  ping: () => api.get('/api/system/ping'),
}

// ─── Compose ──────────────────────────────────────────────────────────────────
export const composeApi = {
  list: () => api.get('/api/compose'),
}
