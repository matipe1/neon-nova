import { railwayPanel } from '@/lib/panelApi'

export const storefrontApiUrl = import.meta.env.VITE_STOREFRONT_API_URL?.trim().replace(/\/+$/, '')

export function storefrontEndpoint(path: '/api/catalog' | '/api/checkout') {
  if (railwayPanel) return path
  return storefrontApiUrl ? storefrontApiUrl + path : undefined
}
