import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link, useRouterState } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import logo from '../storefront/logo.png'
import { demoMode } from '@/lib/demoMode'

const demoSessionKey = 'neonnova.demo-panel-session'
const demoPanelPaths = new Set([
  '/panel', '/calculator', '/orders', '/customers', '/finances',
  '/inventory', '/inventory/filaments', '/inventory/supplies', '/inventory/products',
])

export function PanelAccess({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const path = useRouterState({ select: ({ location }) => location.pathname.replace(/\/$/, '') })
  const [demoSession, setDemoSession] = useState(() => demoMode && sessionStorage.getItem(demoSessionKey) === 'active')
  const [session, setSession] = useState<Session | null | undefined>(demoMode ? null : undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isAdmin = session?.user.app_metadata.role === 'admin'

  useEffect(() => {
    if (demoMode) return
    let adminId: string | undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      const nextAdminId = next?.user.app_metadata.role === 'admin' ? next.user.id : undefined
      if (event === 'INITIAL_SESSION' || adminId !== nextAdminId) queryClient.clear()
      adminId = nextAdminId
      setSession(next)
    })
    return () => subscription.unsubscribe()
  }, [queryClient])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    if (import.meta.env.DEV && demoMode) {
      if (String(fields.get('email')).trim().toLowerCase() !== 'admin@admin.com'
        || fields.get('password') !== 'Admin!123') {
        setError('Revisá el correo y la contraseña de prueba.')
        return
      }

      sessionStorage.setItem(demoSessionKey, 'active')
      setError('')
      setDemoSession(true)
      return
    }

    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: String(fields.get('email')).trim(),
        password: String(fields.get('password')),
      })
      if (authError) setError('No pudimos iniciar sesión. Revisá tus datos e intentá de nuevo.')
    } catch {
      setError('No pudimos conectar. Intentá de nuevo en unos instantes.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (demoSession) {
      sessionStorage.removeItem(demoSessionKey)
      setDemoSession(false)
      return
    }

    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signOut({ scope: 'local' })
      if (authError) setError('No pudimos cerrar la sesión. Intentá de nuevo.')
    } catch {
      setError('No pudimos cerrar la sesión. Intentá de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (isAdmin || demoSession) {
    return (
      <>
        <div className="flex items-center justify-end gap-4 border-b border-zinc-800 bg-zinc-950 px-5 py-2 text-sm text-zinc-100">
          {demoSession && <span className="mr-auto text-zinc-400">Modo de prueba local</span>}
          {error && <p role="alert">{error}</p>}
          <button className="rounded-md px-3 py-2 hover:bg-zinc-800 disabled:opacity-60" type="button" onClick={signOut} disabled={busy}>
            Cerrar sesión
          </button>
        </div>
        {demoSession && !demoPanelPaths.has(path) && !/^\/(?:orders|inventory\/products)\/[^/]+$/.test(path) ? (
          <main className="mx-auto max-w-lg p-8 text-zinc-100">
            <h1 className="text-xl font-bold">Área de prueba</h1>
            <p className="my-3">Esta cuenta permite probar el panel, la calculadora y los pedidos.</p>
            <Link className="underline underline-offset-4" to="/calculator">Abrir calculadora</Link>
          </main>
        ) : children}
      </>
    )
  }

  return (
    <main className="grid min-h-svh place-items-center bg-[#f5efe5] px-5 py-10 text-[#21192a] [color-scheme:light] [font-family:'Avenir_Next',Avenir,system-ui,sans-serif]">
      <section className="w-full max-w-sm rounded-2xl border border-[#d9cfc4] bg-[#fffaf3] p-7 sm:p-9" aria-labelledby="login-title">
        <img src={logo} alt="NeonNova 3D" width="44" height="44" className="mb-5 rounded-full" />
        <h1 className="text-3xl font-bold tracking-tight" id="login-title">Acceso al panel</h1>
        {session === undefined ? (
          <p className="mt-4" role="status">Comprobando sesión…</p>
        ) : session ? (
          <div className="mt-5 space-y-4">
            <p>Esta cuenta no tiene acceso al panel.</p>
            <button type="button" onClick={signOut} disabled={busy} className="rounded-lg bg-[#6935db] px-4 py-2.5 font-semibold text-white disabled:opacity-60">
              Cerrar sesión
            </button>
          </div>
        ) : (
          <form onSubmit={signIn} className="mt-5 space-y-4">
            <label className="block text-sm font-semibold">
              Correo electrónico
              <input className="mt-1.5 block w-full rounded-lg border border-[#b6a8ba] bg-white px-3 py-2.5 text-base font-normal" name="email" type="email" autoComplete="username" required />
            </label>
            <label className="block text-sm font-semibold">
              Contraseña
              <input className="mt-1.5 block w-full rounded-lg border border-[#b6a8ba] bg-white px-3 py-2.5 text-base font-normal" name="password" type="password" autoComplete="current-password" required />
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#6935db] px-4 py-2.5 font-semibold text-white disabled:opacity-60">
              {busy ? 'Ingresando…' : 'Ingresar'}
            </button>
          </form>
        )}
        {error && <p className="mt-4 text-sm text-red-800" role="alert">{error}</p>}
        <Link className="mt-5 inline-block text-sm underline underline-offset-4" to="/">Volver al inicio</Link>
      </section>
    </main>
  )
}
