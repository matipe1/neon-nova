import AppLayout from '../components/layout/AppLayout'
import { lazy, Suspense } from 'react'
import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/router-devtools'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

const PanelAccess = lazy(async () => ({
  default: (await import('../features/auth/PanelAccess')).PanelAccess,
}))

function RootLayout() {
  const isStorefront = useRouterState({
    select: ({ location }) => {
      const pathname = location.pathname.replace(/\/$/, '')
      return pathname === '' || pathname === '/catalogo'
    },
  })

  if (isStorefront) return <Outlet />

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

export const Route = createRootRoute({ component: RootLayout })
