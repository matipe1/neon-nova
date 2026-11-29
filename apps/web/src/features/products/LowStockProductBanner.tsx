import { TriangleAlert } from 'lucide-react'

export function LowStockProductBanner({ lowStockCount }: { lowStockCount: number }) {
  if (lowStockCount === 0) return null
  return (
    <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-red-900/70 bg-red-950/35 px-4 py-3 text-sm font-medium text-red-300">
      <TriangleAlert size={17} className="shrink-0" aria-hidden="true" />
      <span>{lowStockCount === 1 ? '1 producto con stock bajo' : lowStockCount + ' productos con stock bajo'}</span>
    </div>
  )
}
