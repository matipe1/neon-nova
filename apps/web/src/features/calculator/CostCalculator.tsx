import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { calculateCost } from '@/utils/calculator-logic'
import type { CalculationResult } from '@/types/calculator'
import { ResultsPanel } from './ResultsPanel'

const defaults = {
  filamentGrams: 0,
  costKgFilament: 18000,
  supplies: 0,
  ledMtsAmount: 0,
  ledMtsPrice: 0,
  powerSupplyUnitPrice: 0,
  printHours: 0,
  printMinutes: 0,
  kwhPrice: 150,
  machineAveragePrice: 1300000,
  machineLifeSpan: 5000,
  profitMargin: 3,
}

type FieldName = keyof typeof defaults
type Amounts = Record<FieldName, string>
type Field = {
  name: FieldName
  label: string
  unit?: string
  min?: number
  max?: number
  step?: number
}

const materials: Field[] = [
  { name: 'filamentGrams', label: 'Gramos de filamento', unit: 'g' },
  { name: 'costKgFilament', label: 'Costo por kg', unit: '$' },
  { name: 'supplies', label: 'Insumos extra', unit: '$' },
]

const lighting: Field[] = [
  { name: 'ledMtsAmount', label: 'Metros LED', unit: 'm' },
  { name: 'ledMtsPrice', label: 'Costo por metro', unit: '$' },
  { name: 'powerSupplyUnitPrice', label: 'Costo de la fuente', unit: '$' },
]

const energy: Field[] = [
  { name: 'printHours', label: 'Horas de impresión', unit: 'h', step: 1 },
  { name: 'printMinutes', label: 'Minutos de impresión', unit: 'min', max: 59, step: 1 },
  { name: 'kwhPrice', label: 'Costo del kWh', unit: '$' },
]

const operations: Field[] = [
  { name: 'machineAveragePrice', label: 'Costo de la impresora', unit: '$' },
  { name: 'machineLifeSpan', label: 'Vida útil de la impresora', unit: 'h', min: 1 },
]

const profit: Field[] = [{ name: 'profitMargin', label: 'Multiplicador', unit: '×', min: 1 }]

const panelClass = 'min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-4 sm:px-5'

function initialAmounts(): Amounts {
  return Object.fromEntries(
    Object.entries(defaults).map(([name, value]) => [name, String(value)]),
  ) as Amounts
}

function isValid(value: string, { min = 0, max = Infinity, step }: Field) {
  const number = Number(value)
  return value !== '' && Number.isFinite(number) && number >= min && number <= max
    && (step !== 1 || Number.isInteger(number))
}

export function CostCalculator({ onQuote, actionLabel = 'Agregar pieza al pedido' }: { onQuote?: (result: CalculationResult) => void; actionLabel?: string } = {}) {
  const id = useId()
  const [amounts, setAmounts] = useState(initialAmounts)
  const [isLedFrame, setIsLedFrame] = useState(false)
  const [edited, setEdited] = useState<Partial<Record<FieldName, boolean>>>({})

  const activeFields = [...materials, ...(isLedFrame ? lighting : []), ...energy, ...operations, ...profit]
  const number = (name: FieldName) => Number(amounts[name])
  const results = activeFields.every((field) => isValid(amounts[field.name], field))
    ? calculateCost({
        pieces: [{
          id: 'quote-piece',
          name: 'Pieza',
          costKgFilament: number('costKgFilament'),
          grams: number('filamentGrams'),
          printHours: number('printHours'),
          printMinutes: number('printMinutes'),
        }],
        supplies: [{ id: 'quote-supplies', name: 'Insumos extra', unitCost: number('supplies'), quantity: 1 }],
        kwhPrice: number('kwhPrice'),
        machineAveragePrice: number('machineAveragePrice'),
        machineLifeSpan: number('machineLifeSpan'),
        isLedFrame,
        ledMtsAmount: number('ledMtsAmount'),
        ledMtsPrice: number('ledMtsPrice'),
        powerSupplyUnitPrice: number('powerSupplyUnitPrice'),
        profitMargin: number('profitMargin'),
      })
    : null

  const hourlyCost = operations.every((field) => isValid(amounts[field.name], field))
    ? new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2, minimumFractionDigits: 0 })
      .format(number('machineAveragePrice') / number('machineLifeSpan')) + '/h'
    : 'Revisá los valores'

  function renderFields(fields: Field[], grid = 'grid-cols-1') {
    return (
      <div className={'grid gap-3 ' + grid}>
        {fields.map((field) => {
          const invalid = edited[field.name] && !isValid(amounts[field.name], field)
          const fieldId = id + '-' + field.name
          const errorId = fieldId + '-error'

          return (
            <div key={field.name} className="min-w-0">
              <label htmlFor={fieldId} className="block text-sm font-medium text-zinc-200">{field.label}</label>
              <div className="relative mt-1.5">
                <input
                  id={fieldId}
                  type="number"
                  inputMode={field.step === 1 ? 'numeric' : 'decimal'}
                  min={field.min ?? 0}
                  max={field.max}
                  step={field.step ?? 'any'}
                  value={amounts[field.name]}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? errorId : undefined}
                  onBlur={() => setEdited((previous) => ({ ...previous, [field.name]: true }))}
                  onChange={(event) => {
                    const value = event.currentTarget.value
                    setAmounts((previous) => ({ ...previous, [field.name]: value }))
                  }}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 pr-12 text-zinc-100 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 aria-invalid:border-red-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-zinc-400">{field.unit}</span>
              </div>
              {invalid && (
                <p id={errorId} className="mt-1 text-sm text-red-300">
                  {field.max === undefined ? 'Ingresá un valor de al menos ' + (field.min ?? 0) + '.' : 'Ingresá minutos enteros entre 0 y 59.'}
                </p>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="@container mx-auto max-w-6xl px-4 py-5 sm:px-6">
      {!onQuote && <h1 className="mb-6 text-3xl font-bold tracking-tight text-zinc-100">Nueva cotización</h1>}
      <div className={'grid items-start gap-5' + (!onQuote ? ' @4xl:grid-cols-[minmax(0,1fr)_minmax(18rem,0.65fr)]' : '')}>
        <div className="grid gap-4">
          <fieldset className={panelClass + ' @container'}>
            <legend className="px-1.5 text-base font-bold text-zinc-100">Materiales</legend>
            {renderFields(materials, 'grid-cols-1 @sm:grid-cols-3')}
            <div className="mt-4 border-t border-zinc-800 pt-3">
              <label className="flex w-fit items-center gap-2 text-sm font-medium text-zinc-200">
                <input type="checkbox" checked={isLedFrame} onChange={(event) => setIsLedFrame(event.currentTarget.checked)} className="size-4 accent-violet-500" />
                Incluir cartel LED
              </label>
              {isLedFrame && <div className="mt-3">{renderFields(lighting, 'grid-cols-1 @sm:grid-cols-3')}</div>}
            </div>
          </fieldset>
          <fieldset className={panelClass + ' @container'}>
            <legend className="px-1.5 text-base font-bold text-zinc-100">Tiempo y energía</legend>
            <div className="grid items-end gap-3 @sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <fieldset className="min-w-0">
                <legend className="mb-1 text-sm font-semibold text-zinc-100">Tiempo de impresión</legend>
                {renderFields(energy.slice(0, 2).map((field, index) => ({ ...field, label: index === 0 ? 'Horas' : 'Minutos' })), 'grid-cols-2')}
              </fieldset>
              {renderFields(energy.slice(2))}
            </div>
          </fieldset>
          <details className="group rounded-xl border border-zinc-800 bg-zinc-900/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-zinc-200 [&::-webkit-details-marker]:hidden">
              <span>Ganancia <span className="font-normal text-zinc-400">· {isValid(amounts.profitMargin, profit[0]) ? '×' + amounts.profitMargin : 'Revisá el multiplicador'}</span></span>
              <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
            </summary>
            <div className="border-t border-zinc-800 px-4 py-3">
              <div className="max-w-36">{renderFields(profit)}</div>
            </div>
          </details>
          <details className="group rounded-xl border border-zinc-800 bg-zinc-900/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-zinc-200 [&::-webkit-details-marker]:hidden">
              <span>Costo operacional <span className="font-normal text-zinc-400">· {hourlyCost}</span></span>
              <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
            </summary>
            <div className="@container border-t border-zinc-800 px-4 py-3">
              {renderFields(operations, 'grid-cols-1 @sm:grid-cols-2')}
            </div>
          </details>
        </div>
        <div className={'min-w-0' + (!onQuote ? ' @4xl:sticky @4xl:top-6' : '')}>
          <ResultsPanel results={results} includesLed={isLedFrame} />
          {onQuote && (
            <button
              type="button"
              onClick={() => { if (results) onQuote(results) }}
              disabled={!results || results.productionSubtotal <= 0 || !Number.isFinite(results.recommendedPrice)}
              className="mt-3 w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
