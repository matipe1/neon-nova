import type { CalculationResult } from '@/types/calculator'

const integerFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

function cost(value: number) {
  return '$ ' + integerFormat.format(Math.ceil(value))
}

export function ResultsPanel({ results, profitMargin }: { results: CalculationResult | null; profitMargin: number }) {
  const hasQuote = results && Number.isFinite(results.mercadoLibrePrice) && results.productionSubtotal > 0

  return (
    <aside aria-labelledby="quote-summary-title" className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-5">
      <h2 id="quote-summary-title" className="mb-4 text-lg font-bold text-zinc-100">Resumen</h2>
      {!hasQuote ? (
        <p className="text-sm text-zinc-400">Ingresá los datos para calcular.</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-violet-600/60 bg-violet-950/80 p-4">
            <p className="text-sm font-semibold text-violet-200">Precio sugerido</p>
            <p className="break-words text-4xl font-bold tracking-tight text-zinc-50 tabular-nums">{cost(results.recommendedPrice)}</p>
            <p className="mt-1 text-sm text-violet-200">Margen ×{profitMargin}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-amber-800/60 bg-amber-950/40 p-3">
            <div>
              <p className="text-sm font-semibold text-amber-200">Mercado Libre</p>
              <p className="text-xs text-amber-300">Comisión ~16%</p>
            </div>
            <p className="text-lg font-bold text-amber-200 tabular-nums">{cost(results.mercadoLibrePrice)}</p>
          </div>
          <dl className="space-y-2 text-sm tabular-nums">
            {([
              ['Costo de materiales', results.totalMaterialCost],
              ['Costo de LED', results.ledCost],
              ['Costo de energía', results.energyCost],
              ['Costo operacional', results.operationalCost],
            ] as const).map(([label, value]) => (
              <div className="flex justify-between gap-2" key={label}>
                <dt className="text-zinc-400">{label}</dt>
                <dd className="text-right font-medium text-zinc-100">{cost(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-2 border-t border-zinc-700 pt-2 font-semibold text-zinc-100">
              <dt>Costo base (subtotal)</dt>
              <dd className="text-right">{cost(results.productionSubtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2 rounded-lg bg-emerald-950/60 px-3 py-2 font-semibold text-emerald-300">
              <dt>Ganancia neta</dt>
              <dd className="text-right">{cost(results.netProfit)}</dd>
            </div>
          </dl>
        </div>
      )}
    </aside>
  )
}
