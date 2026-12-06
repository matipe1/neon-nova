import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AppLayout from '@/components/layout/AppLayout'
import { GoogleSignIn } from './GoogleSignIn'
import logo from '../storefront/logo.png'

const sessionQueryKey = ['panel', 'google-session'] as const

async function getPanelSession(signal: AbortSignal) {
  const response = await fetch('/api/auth/session', { signal })

  if (response.status === 401) return 'signed-out'
  if (response.status === 403) return 'forbidden'
  if (!response.ok) throw new Error('No pudimos comprobar la sesión.')

  const session = await response.json() as { role?: string }
  return session.role === 'admin' ? 'admin' : 'forbidden'
}

export function GooglePanelAccess({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const session = useQuery({
    queryKey: sessionQueryKey,
    queryFn: ({ signal }) => getPanelSession(signal),
    retry: false,
  })
  const [busy, setBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  async function signOut() {
    setBusy(true)
    setLogoutError('')

    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('No pudimos confirmar el cierre.')
      await queryClient.cancelQueries({ queryKey: sessionQueryKey })
      queryClient.setQueryData(sessionQueryKey, 'signed-out')
      await queryClient.cancelQueries({ queryKey: ['railway-orders'] })
      queryClient.removeQueries({ queryKey: ['railway-orders'] })
      queryClient.removeQueries({ queryKey: ['inventory-products'] })
      queryClient.removeQueries({ queryKey: ['railway-inventory'] })
      queryClient.removeQueries({ queryKey: ['transactions'] })
      queryClient.removeQueries({ queryKey: ['categories'] })
      queryClient.removeQueries({ queryKey: ['customers'] })
      queryClient.removeQueries({ queryKey: ['railway-customer-history'] })
      await session.refetch()
    } catch {
      setLogoutError('No pudimos confirmar el cierre de sesión. Intentá de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (session.data === 'admin' && !session.isError) {
    return (
      <AppLayout>
        <div className="flex items-center justify-end gap-4 border-b border-zinc-800 bg-zinc-950 px-5 py-2 text-sm text-zinc-100">
          {logoutError && <p role="alert">{logoutError}</p>}
          <button
            className="rounded-md px-3 py-2 hover:bg-zinc-800 disabled:opacity-60"
            type="button"
            onClick={signOut}
            disabled={busy}
          >
            {busy ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
        {children}
      </AppLayout>
    )
  }

  return (
    <main className="grid min-h-svh place-items-center bg-[#f5efe5] px-5 py-10 text-[#21192a] [color-scheme:light] [font-family:'Avenir_Next',Avenir,system-ui,sans-serif]">
      <section
        className="w-full max-w-sm rounded-2xl border border-[#d9cfc4] bg-[#fffaf3] p-7 sm:p-9"
        aria-labelledby="google-panel-title"
      >
        <img src={logo} alt="NeonNova 3D" width="44" height="44" className="mb-5 rounded-full" />
        <h1 className="text-3xl font-bold tracking-tight" id="google-panel-title">Acceso al panel</h1>

        <div className="mt-5 space-y-4">
          {session.isPending && <p role="status">Comprobando sesión…</p>}
          {session.isError && (
            <>
              <p role="alert">No pudimos comprobar la sesión.</p>
              <button className="underline" type="button" onClick={() => void session.refetch()}>
                Reintentar
              </button>
            </>
          )}
          {session.data === 'signed-out' && <GoogleSignIn />}
          {session.data === 'forbidden' && <p>Esta cuenta no tiene acceso al panel.</p>}
          {session.data === 'forbidden' && (
            <button
              className="rounded-lg bg-[#6935db] px-4 py-2.5 font-semibold text-white disabled:opacity-60"
              type="button"
              onClick={signOut}
              disabled={busy}
            >
              {busy ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </button>
          )}
          {logoutError && <p role="alert">{logoutError}</p>}
        </div>

        <Link className="mt-5 inline-block text-sm underline underline-offset-4" to="/">
          Volver al inicio
        </Link>
      </section>
    </main>
  )
}