import type { ReactNode, CSSProperties } from 'react'
import { Archive, ArchiveRestore, Eye, Pencil, Trash2 } from 'lucide-react'

export const tableCellStyle: CSSProperties = { padding: '14px 16px', color: '#e4e4e7' }
export const tableRowStyle: CSSProperties = { borderBottom: '1px solid #27272a', transition: 'background-color .15s ease' }
export const tableActionClass = 'grid size-9 shrink-0 place-items-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400'

export function PanelTable({ headings, empty, children }: { headings: string[]; empty?: string; children: ReactNode }) {
  if (empty) return <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-10 text-center text-zinc-400">{empty}</div>
  return <div className="overflow-x-auto rounded-xl border border-[#27272a] bg-[#18181b]">
    <table className="w-full border-collapse text-left text-sm">
      <thead className="border-b border-[#27272a] bg-[#09090b] text-xs uppercase tracking-[.05em] text-[#a1a1aa]">
        <tr>{headings.map((heading, index) => <th key={heading} scope="col"
          className={'px-4 py-3 font-semibold ' + (index === headings.length - 1 ? 'text-right' : '')}>{heading}</th>)}</tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
}

export function RecordIdentity({ name, phone }: { name: string; phone: string }) {
  return <>
    <strong className="block text-[15px] text-white">{name}</strong>
    <span className="mt-0.5 block whitespace-nowrap text-sm text-zinc-400">{phone || 'Sin teléfono'}</span>
  </>
}

export function RecordAction({ action, label, onClick, disabled }: { action: 'view' | 'edit' | 'remove' | 'archive' | 'restore'; label: string; onClick: () => void; disabled?: boolean }) {
  const Icon = { view: Eye, edit: Pencil, remove: Trash2, archive: Archive, restore: ArchiveRestore }[action]
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={tableActionClass + ' disabled:opacity-50' + (action !== 'remove' && action !== 'archive'
    ? ' border-zinc-700 text-zinc-200 hover:bg-zinc-800'
    : ' border-red-900/70 text-red-300 hover:bg-red-950/60')}><Icon size={17} aria-hidden="true" /></button>
}
