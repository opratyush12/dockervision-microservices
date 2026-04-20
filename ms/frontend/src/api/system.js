import api from './client'
export const getSystemInfo = () => api.get('/api/system/info')
export const getSystemVersion = () => api.get('/api/system/version')
export const getDiskUsage = () => api.get('/api/system/df')
export const systemPrune = (body = {}) => api.post('/api/system/prune', body)
export const pingDaemon = () => api.get('/api/system/ping')
