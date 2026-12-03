import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Incident, IncidentUpdate, NewIncident, Workspace } from './types'

const key = ['workspace'] as const

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request<T>(path: string, method: string, body?: unknown): Promise<T> {
  let result: Response
  try {
    result = await fetch('/api/' + path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Connection lost. Check your connection and try again.', 0)
  }
  if (!result.ok) {
    const payload = await result.json().catch(() => ({}))
    const detail =
      typeof payload.detail === 'string' ? payload.detail : 'Check the form values and try again.'
    throw new ApiError(
      result.status >= 500 ? 'Relay could not reach the service. Please retry.' : detail,
      result.status,
    )
  }
  return result.json() as Promise<T>
}

export function useWorkspace() {
  return useQuery({
    queryKey: key,
    queryFn: () => request<Workspace>('workspace', 'POST'),
    staleTime: 30_000,
    retry: 1,
  })
}
function replaceItem(workspace: Workspace | undefined, item: Incident) {
  if (!workspace) return workspace
  return {
    ...workspace,
    incidents: [item, ...workspace.incidents.filter((other) => other.id !== item.id)],
  }
}
export function useCreateIncident() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (values: NewIncident) => request<Incident>('incidents', 'POST', values),
    onSuccess: (item) => client.setQueryData<Workspace>(key, (old) => replaceItem(old, item)),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401)
        void client.invalidateQueries({ queryKey: key })
    },
  })
}
export function useUpdateIncident() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }: { id: number; values: IncidentUpdate }) =>
      request<Incident>('incidents/' + id, 'PATCH', values),
    onMutate: async ({ id, values }) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<Workspace>(key)?.incidents.find((item) => item.id === id)
      if (previous) {
        const predicted = { ...previous, status: values.status, owner: values.owner }
        client.setQueryData<Workspace>(key, (old) => replaceItem(old, predicted))
      }
      return { previous }
    },
    onSuccess: (item) => client.setQueryData<Workspace>(key, (old) => replaceItem(old, item)),
    onError: async (_error, _vars, context) => {
      const previous = context?.previous
      if (previous) client.setQueryData<Workspace>(key, (old) => replaceItem(old, previous))
      await client.invalidateQueries({ queryKey: key })
    },
  })
}
