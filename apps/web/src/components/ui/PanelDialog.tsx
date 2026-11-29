import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

export function PanelDialog({ title, onClose, children, side = false }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose() }}
      className={'fixed overflow-auto border-zinc-800 bg-zinc-900 text-zinc-100 backdrop:bg-black/65 ' + (side
        ? 'inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-2xl border-l p-0'
        : 'inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl rounded-xl border p-6')}>
      <div className={side ? 'sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-5 py-4' : 'mb-4'}>
        <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
        {side && <button type="button" className={panelSecondary} onClick={onClose}>Cerrar</button>}
      </div>
      {children}
    </dialog>
  )
}

export const panelSecondary = 'rounded-lg border border-zinc-700 px-4 py-2 text-sm font-semibold hover:bg-zinc-800'
export const panelPrimary = 'rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50'

export function ConfirmDialog({ title, description, label, danger, busy, error, onClose, onConfirm }: {
  title: string; description?: string; label: string; danger?: boolean; busy?: boolean; error?: string;
  onClose: () => void; onConfirm: () => void
}) {
  return <PanelDialog title={title} onClose={onClose}>
    {description && <p className="text-sm text-zinc-300">{description}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    <div className="mt-6 flex justify-end gap-2">
      <button type="button" autoFocus className={panelSecondary} disabled={busy} onClick={onClose}>Cancelar</button>
      <button type="button" className={danger ? 'rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold hover:bg-red-600 disabled:opacity-50' : panelPrimary}
        disabled={busy} onClick={onConfirm}>{busy ? 'Guardando…' : label}</button>
    </div>
  </PanelDialog>
}
