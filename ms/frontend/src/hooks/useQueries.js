import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { containerApi, imageApi, volumeApi, networkApi, systemApi, composeApi } from '../api/index'
import toast from 'react-hot-toast'

// ─── Container hooks ──────────────────────────────────────────────────────────
export function useContainers(params = {}) {
  return useQuery({
    queryKey: ['containers', params],
    queryFn: () => containerApi.list(params).then(r => r.data),
    refetchInterval: 10000,
  })
}

export function useContainer(id) {
  return useQuery({
    queryKey: ['container', id],
    queryFn: () => containerApi.get(id).then(r => r.data),
    enabled: !!id,
    refetchInterval: 5000,
  })
}

export function useContainerLogs(id, params = {}) {
  return useQuery({
    queryKey: ['container-logs', id, params],
    queryFn: () => containerApi.logs(id, params).then(r => r.data),
    enabled: !!id,
    refetchInterval: false,
  })
}

export function useContainerStats(id) {
  return useQuery({
    queryKey: ['container-stats', id],
    queryFn: () => containerApi.stats(id).then(r => r.data),
    enabled: !!id,
    refetchInterval: 2000,
  })
}

export function useContainerAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ action, id, ...opts }) => {
      const fn = {
        start: () => containerApi.start(id),
        stop: () => containerApi.stop(id, opts.timeout),
        restart: () => containerApi.restart(id),
        pause: () => containerApi.pause(id),
        unpause: () => containerApi.unpause(id),
        kill: () => containerApi.kill(id),
        remove: () => containerApi.remove(id, opts.force),
        rename: () => containerApi.rename(id, opts.name),
      }[action]
      if (!fn) throw new Error(`Unknown action: ${action}`)
      return fn()
    },
    onSuccess: (_, { action, id }) => {
      toast.success(`Container ${action}d`)
      qc.invalidateQueries({ queryKey: ['containers'] })
      qc.invalidateQueries({ queryKey: ['container', id] })
    },
    onError: (err) => toast.error(err.response?.data?.detail || err.message),
  })
}

// ─── Image hooks ──────────────────────────────────────────────────────────────
export function useImages(params = {}) {
  return useQuery({
    queryKey: ['images', params],
    queryFn: () => imageApi.list(params).then(r => r.data),
    refetchInterval: 30000,
  })
}

export function useImageHistory(id) {
  return useQuery({
    queryKey: ['image-history', id],
    queryFn: () => imageApi.history(id).then(r => r.data),
    enabled: !!id,
  })
}

// ─── Volume hooks ─────────────────────────────────────────────────────────────
export function useVolumes() {
  return useQuery({
    queryKey: ['volumes'],
    queryFn: () => volumeApi.list().then(r => r.data),
    refetchInterval: 15000,
  })
}

// ─── Network hooks ────────────────────────────────────────────────────────────
export function useNetworks() {
  return useQuery({
    queryKey: ['networks'],
    queryFn: () => networkApi.list().then(r => r.data),
    refetchInterval: 15000,
  })
}

export function useNetworkTopology() {
  return useQuery({
    queryKey: ['network-topology'],
    queryFn: () => networkApi.topology().then(r => r.data),
    refetchInterval: 10000,
  })
}

// ─── System hooks ─────────────────────────────────────────────────────────────
export function useSystemInfo() {
  return useQuery({
    queryKey: ['system-info'],
    queryFn: () => systemApi.info().then(r => r.data),
    refetchInterval: 60000,
    retry: false,
  })
}

export function useSystemDf() {
  return useQuery({
    queryKey: ['system-df'],
    queryFn: () => systemApi.df().then(r => r.data),
    refetchInterval: 30000,
  })
}

// ─── Compose hooks ────────────────────────────────────────────────────────────
export function useComposeProjects() {
  return useQuery({
    queryKey: ['compose'],
    queryFn: () => composeApi.list().then(r => r.data),
    refetchInterval: 10000,
  })
}
