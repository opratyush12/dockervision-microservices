import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import * as containerApi from '../api/containers'

export const useContainers = (params = {}) =>
  useQuery({
    queryKey: ['containers', params],
    queryFn: () => containerApi.getContainers(params).then(r => r.data),
    refetchInterval: 8000,
  })

export const useContainer = (id) =>
  useQuery({
    queryKey: ['container', id],
    queryFn: () => containerApi.getContainer(id).then(r => r.data),
    enabled: !!id,
    refetchInterval: 5000,
  })

export const useContainerAction = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ action, id, opts = {} }) => {
      const fns = {
        start: () => containerApi.startContainer(id),
        stop: () => containerApi.stopContainer(id, opts.timeout),
        restart: () => containerApi.restartContainer(id),
        pause: () => containerApi.pauseContainer(id),
        unpause: () => containerApi.unpauseContainer(id),
        kill: () => containerApi.killContainer(id, opts.signal),
        remove: () => containerApi.removeContainer(id, opts),
      }
      if (!fns[action]) throw new Error(`Unknown action: ${action}`)
      return fns[action]()
    },
    onSuccess: (_, vars) => {
      toast.success(`Container ${vars.action}ed`)
      qc.invalidateQueries({ queryKey: ['containers'] })
      qc.invalidateQueries({ queryKey: ['container', vars.id] })
    },
    onError: (err) => toast.error(err.response?.data?.detail || err.message),
  })
}
