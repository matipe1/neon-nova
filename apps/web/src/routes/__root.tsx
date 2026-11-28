import AppLayout from '../components/layout/AppLayout'
import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/router-devtools'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

function RootLayout() {
  const isStorefront = useRouterState({
    select: ({ location }) => {
      const pathname = location.pathname.replace(/\/$/, '')
      return pathname === '' || pathname === '/catalogo'
    },
  })

  if (isStorefront) return <Outlet />

  return (
    <AppLayout>
      <Outlet />
      <TanStackRouterDevtools />
      <ReactQueryDevtools />
    </AppLayout>
  )
}

export const Route = createRootRoute({ component: RootLayout })
