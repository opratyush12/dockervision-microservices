import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
dayjs.extend(relativeTime)

export const formatBytes = (bytes, decimals = 1) => {
  if (!bytes || bytes === 0) return '0 B'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

export const formatBytesPerSec = (bytes) => `${formatBytes(bytes)}/s`

export const formatUptime = (startedAt) => {
  if (!startedAt || startedAt.startsWith('0001')) return '—'
  return dayjs(startedAt).fromNow(true)
}

export const formatDate = (date) => dayjs(date).format('MMM D, YYYY HH:mm')

export const formatCpu = (pct) => `${(pct || 0).toFixed(1)}%`

export const shortenId = (id) => id ? id.slice(0, 12) : ''

export const getStatusColor = (state) => {
  switch (state) {
    case 'running': return 'green'
    case 'exited': return 'red'
    case 'paused': return 'amber'
    case 'created': return 'blue'
    case 'dead': return 'red'
    default: return 'gray'
  }
}

export const getStatusDot = (state) => {
  const colors = {
    running: '#22c55e',
    exited: '#ef4444',
    paused: '#f59e0b',
    created: '#3b82f6',
    dead: '#ef4444',
  }
  return colors[state] || '#6b7280'
}
