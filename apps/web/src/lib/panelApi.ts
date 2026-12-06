import { demoMode } from './demoMode'

export const railwayPanel = !demoMode && import.meta.env.VITE_GOOGLE_PANEL_AUTH === 'true'

export async function panelRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/admin' + path, options)
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.message || 'No se pudo completar la operación.')
    throw Object.assign(error, { code: body?.code, status: response.status })
  }
  if (body === null) throw new Error('El servidor devolvió una respuesta inválida.')
  return body as T
}

export function panelWrite<T>(path: string, method: string, data?: object): Promise<T> {
  return panelRequest<T>(path, {
    method,
    ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
  })
}
