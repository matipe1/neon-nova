import { useId } from 'react'
import type { CalculationResult } from '@/types/calculator'

const integerFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

function cost(value: number) {
  return '$ ' + integerFormat.format(Math.ceil(value))
}

export function ResultsPanel({ results, includesLed }: { results: CalculationResult | null; includesLed: boolean }) {
  const summaryId = useId()
  const hasQuote = results && Number.isFinite(results.mercadoLibrePrice) && results.productionSubtotal > 0

  return (
    <aside aria-labelledby={summaryId} className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-5">
      <h2 id={summaryId} className="mb-4 text-lg font-bold text-zinc-100">Resumen</h2>
      <div className="mb-4 rounded-lg border border-violet-600/60 bg-violet-950/80 p-4">
        <p className="text-sm font-semibold text-violet-200">Precio sugerido</p>
        <p className="break-words text-3xl font-bold tracking-tight text-zinc-50 tabular-nums">{hasQuote ? cost(results.recommendedPrice) : '—'}</p>
      </div>
      {!hasQuote ? (
        <p className="text-sm text-zinc-400">Ingresá los datos para calcular.</p>
      ) : (
        <div className="space-y-4">
          <dl className="space-y-2 text-sm tabular-nums">
            {([
              ['Costo de materiales', results.totalMaterialCost],
              ...(includesLed ? [['Costo de LED', results.ledCost] as const] : []),
              ['Costo de energía', results.energyCost],
              ['Costo operacional', results.operationalCost],
            ] as const).map(([label, value]) => (
              <div className="flex justify-between gap-2 px-3" key={label}>
                <dt className="text-zinc-400">{label}</dt>
                <dd className="text-right font-medium text-zinc-100">{cost(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-2 border-t border-zinc-700 px-3 pt-2 font-semibold text-zinc-100">
              <dt>Costo total</dt>
              <dd className="text-right">{cost(results.productionSubtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2 rounded-lg bg-emerald-950/60 px-3 py-2 font-semibold text-emerald-300">
              <dt>Ganancia neta</dt>
              <dd className="text-right">{cost(results.netProfit)}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-amber-800/60 bg-amber-950/40 px-[calc(0.75rem-1px)] py-3">
            <div>
              <p className="text-sm font-semibold text-amber-200">Mercado Libre</p>
              <p className="text-xs text-amber-300">Comisión ~16%</p>
            </div>
            <p className="text-lg font-bold text-amber-200 tabular-nums">{cost(results.mercadoLibrePrice)}</p>
          </div>
        </div>
      )}
    </aside>
  )
}
