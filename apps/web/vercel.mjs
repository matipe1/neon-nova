const previewWeb = 'https://neon-nova.vercel.app'
const previewAPI = 'https://kind-courtesy-pre-production.up.railway.app'

function origin(value, variable) {
  const parsed = new URL(value)
  if (parsed.protocol !== 'https:' || value !== parsed.origin) {
    throw new Error(variable + ' debe ser un origen HTTPS sin barra final')
  }
  return parsed
}

function railwayRewrites() {
  if (process.env.VITE_GOOGLE_PANEL_AUTH !== 'true') return []
  const preview = process.env.VERCEL_ENV === 'preview'
  const api = origin(process.env.PANEL_API_ORIGIN || (preview ? previewAPI : ''), 'PANEL_API_ORIGIN')
  const web = origin(process.env.PANEL_WEB_ORIGIN || (preview ? previewWeb : ''), 'PANEL_WEB_ORIGIN')
  if (!preview && api.origin === previewAPI) {
    throw new Error('Producción requiere una API distinta de Railway pre-production')
  }

  return ['/api/auth/:path*', '/api/admin/:path*', '/api/catalog', '/api/checkout'].map((source) => ({
    source,
    has: [{ type: 'host', value: web.host }],
    destination: api.origin + source,
  }))
}

export const config = {
  rewrites: [
    ...railwayRewrites(),
    ...['/catalogo/:path*', '/orders/:path*', '/inventory/:path*', '/panel', '/customers', '/finances', '/calculator']
      .map((source) => ({ source, destination: '/index.html' })),
  ],
}
