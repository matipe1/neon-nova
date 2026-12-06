import { railwayPanel } from '@/lib/panelApi'
import AppLayout from '../components/layout/AppLayout'
import { lazy, Suspense } from 'react'
import { createRootRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/router-devtools'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

const PanelAccess = lazy(async () => ({
  default: (await import('../features/auth/PanelAccess')).PanelAccess,
}))

const GooglePanelAccess = lazy(async () => ({
  default: (await import('../features/auth/GooglePanelAccess')).GooglePanelAccess,
}))

function RootLayout() {
  const pathname = useRouterState({ select: ({ location }) => location.pathname })
  const normalizedPath = pathname.replace(/\/$/, '')
  const isStorefront = normalizedPath === '' ||
    normalizedPath === '/catalogo' ||
    normalizedPath.startsWith('/catalogo/')

  if (isStorefront) return <Outlet />

  const ordersPath = normalizedPath === '/orders' || normalizedPath === '/orders/new' ||
    /^\/orders\/[0-9a-f-]{36}$/i.test(normalizedPath)
  const catalogPath = normalizedPath === '/inventory/products' || normalizedPath.startsWith('/inventory/products/')
  const financePath = normalizedPath === '/finances'
  const stockPath = normalizedPath === '/inventory/filaments' || normalizedPath === '/inventory/supplies'
  const customersPath = normalizedPath === '/customers'
  if (railwayPanel && (financePath || stockPath || customersPath || normalizedPath === '/panel' || ordersPath || catalogPath)) {
    return (
      <Suspense fallback={<p role="status">Cargando panel…</p>}>
        <GooglePanelAccess>{ordersPath || catalogPath || customersPath || stockPath || financePath ? <Outlet /> : null}</GooglePanelAccess>
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<p className="grid min-h-svh place-items-center bg-[#f5efe5] text-[#21192a]" role="status">Cargando panel…</p>}>
      <PanelAccess>
        <AppLayout>
          <Outlet />
          <TanStackRouterDevtools />
          <ReactQueryDevtools />
        </AppLayout>
      </PanelAccess>
    </Suspense>
  )
}

function PageNotFound() {
  return <main className="grid min-h-svh content-center justify-items-center gap-4 bg-[#f5efe5] px-6 text-center text-[#21192a]">
    <h1 className="text-3xl font-semibold">Página no encontrada</h1>
    <p>Revisá el enlace o volvé al catálogo.</p>
    <Link className="rounded-lg bg-violet-700 px-5 py-3 font-semibold text-white" to="/catalogo">Volver al catálogo</Link>
  </main>
}

export const Route = createRootRoute({ component: RootLayout, notFoundComponent: PageNotFound })
