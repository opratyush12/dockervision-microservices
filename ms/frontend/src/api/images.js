import api from './client'
export const getImages = (params = {}) => api.get('/api/images', { params })
export const searchImages = (term) => api.get('/api/images/search', { params: { term } })
export const pullImage = (image, tag, platform) => api.post('/api/images/pull', { image, tag, platform })
export const inspectImage = (id) => api.get(`/api/images/${id}/inspect`)
export const getImageHistory = (id) => api.get(`/api/images/${id}/history`)
export const tagImage = (id, repo, tag) => api.post(`/api/images/${id}/tag`, { repo, tag })
export const removeImage = (id, force = false) => api.delete(`/api/images/${id}`, { params: { force } })
export const pruneImages = (all = false) => api.delete('/api/images/prune', { params: { all } })
