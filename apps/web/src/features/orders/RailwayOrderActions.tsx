import BadgeStatus from '@/components/ui/BadgeStatus'
import type { OrderStatus } from '@/types/domain'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useInventory } from '@/features/products/catalogData'
import { panelRequest } from '@/lib/panelApi'
import { useQuery, useQueryClient } from '@tanstack/react-query'

const fieldClass = 'block w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100'
const buttonClass = 'rounded-lg border border-zinc-600 px-4 py-2 disabled:opacity-50'
const primaryClass = 'rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white disabled:opacity-50'

export interface BudgetLine {
  position?: number
  item_name: string
  quantity: number
  unit_sale_price: string
  product_id?: string | null
  variant_id?: string | null
  notes?: string | null
}

export interface Payment {
  id: string
  refund_of: string | null
  amount: string
  occurred_at: string
  method: string | null
}

async function orderWrite<T>(path: string, method: string, data: object): Promise<T> {
  const response = await fetch('/api/admin/orders' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.message || 'No se pudo guardar el cambio.')
  return body as T
}

function useOrderWrite() {
  const client = useQueryClient()
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save<T>(path: string, method: string, data: object) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      const saved = await orderWrite<T>(path, method, data)
      await Promise.all([client.invalidateQueries({ queryKey: ['railway-orders'] }),
        client.invalidateQueries({ queryKey: ['customers'] }), client.invalidateQueries({ queryKey: ['railway-customer-history'] }),
        client.invalidateQueries({ queryKey: ['transactions'] }),
        client.invalidateQueries({ queryKey: ['railway-inventory'] })])
      return saved
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return { save, busy, error }
}

function useRequestID() {
  const last = useRef<{ value: string; id: string } | undefined>(undefined)
  function get(data: object) {
    const value = JSON.stringify(data)
    if (last.current?.value !== value) last.current = { value, id: crypto.randomUUID() }
    return last.current.id
  }
  return { get, clear: () => { last.current = undefined } }
}

const emptyLine: BudgetLine = { item_name: '', quantity: 1, unit_sale_price: '' }

export function RailwayBudgetForm({ order }: {
  order?: { id: string; version: number; internal_notes: string | null; items: BudgetLine[] }
}) {
  const inventory = useInventory()
  const products = inventory.data?.products.filter((product) => !product.archived_at) ?? []
  const [lines, setLines] = useState<BudgetLine[]>(order?.items.length ? order.items : [emptyLine])
  const writer = useOrderWrite()
  const requestID = useRequestID()
  const navigate = useNavigate()

  function change(index: number, update: Partial<BudgetLine>) {
    setLines((current) => current.map((line, position) => position === index ? { ...line, ...update } : line))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const data = {
      internal_notes: String(form.get('internal_notes') ?? ''),
      items: lines.map(({ item_name, quantity, unit_sale_price, product_id, variant_id, notes }) => ({
        item_name, quantity, unit_sale_price, product_id: product_id ?? '',
        variant_id: variant_id ?? '', notes: notes ?? '',
      })),
    }
    if (order) {
      await writer.save('/' + order.id + '/budget', 'PUT', { ...data, version: order.version })
      return
    }
    const input = {
      ...data, status: String(form.get('status')), customer_name: String(form.get('customer_name')),
      customer_phone: String(form.get('customer_phone')),
    }
    const created = await writer.save<{ id: string }>('', 'POST', { ...input, request_id: requestID.get(input) })
    if (created) await navigate({ to: '/orders/$orderId', params: { orderId: created.id } })
  }

  return (
    <form className="max-w-3xl space-y-4 rounded-xl border border-zinc-800 p-5" onSubmit={submit}>
      {!order && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Cliente<input className={fieldClass} name="customer_name" required maxLength={180} /></label>
          <label>Teléfono<input className={fieldClass} name="customer_phone" type="tel" required maxLength={60} /></label>
          <label>Estado<select className={fieldClass} name="status" defaultValue="BUDGETED">
            <option value="BUDGETED">Presupuestado</option><option value="CONFIRMED">Confirmado</option>
          </select></label>
        </div>
      )}
      <label className="block">Notas internas<textarea className={fieldClass} name="internal_notes" defaultValue={order?.internal_notes ?? ''} maxLength={4000} /></label>
      <div className="space-y-3">
        {lines.map((line, index) => (
          <fieldset key={index} className="grid gap-3 rounded-lg border border-zinc-800 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
            <legend className="px-1">Ítem {index + 1}</legend>
            <div className="grid gap-3 sm:col-span-4 sm:grid-cols-2">
              <label>Producto
                <select className={fieldClass} value={line.product_id ?? ''} onChange={(event) => {
                  const product = products.find(({ id }) => id === event.target.value)
                  const variant = product?.variants?.[0]
                  change(index, { product_id: product?.id, variant_id: variant?.id,
                    ...(product ? { item_name: variant ? product.name + ' · ' + variant.name : product.name,
                      unit_sale_price: String(variant?.price ?? product.sale_price) } : {}) })
                }}>
                  <option value="">Ítem personalizado</option>
                  {line.product_id && !products.some(({ id }) => id === line.product_id) &&
                    <option value={line.product_id}>{line.item_name}</option>}
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
              </label>
              {products.find(({ id }) => id === line.product_id)?.variants?.length ? (
                <label>Presentación
                  <select className={fieldClass} value={line.variant_id ?? ''} onChange={(event) => {
                    const product = products.find(({ id }) => id === line.product_id)
                    const variant = product?.variants?.find(({ id }) => id === event.target.value)
                    if (product && variant) change(index, {
                      variant_id: variant.id, item_name: product.name + ' · ' + variant.name, unit_sale_price: String(variant.price),
                    })
                  }}>
                    <option value="">Elegí una presentación</option>
                    {products.find(({ id }) => id === line.product_id)?.variants?.map((variant) => (
                      <option key={variant.id} value={variant.id}>{variant.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            <label>Descripción<input className={fieldClass} required maxLength={240} value={line.item_name} onChange={(event) => change(index, { item_name: event.target.value })} /></label>
            <label>Cantidad<input className={fieldClass} required type="number" min="1" max="99" value={line.quantity || ''} onChange={(event) => change(index, { quantity: Number(event.target.value) })} /></label>
            <label>Precio unitario<input className={fieldClass} required inputMode="decimal" value={line.unit_sale_price} onChange={(event) => change(index, { unit_sale_price: event.target.value.replace(',', '.') })} /></label>
            <button className={buttonClass + ' self-end'} type="button" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, position) => index !== position))}>Quitar</button>
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <button className={buttonClass} type="button" disabled={lines.length >= 100} onClick={() => setLines([...lines, emptyLine])}>Agregar ítem</button>
        <button className={primaryClass} disabled={writer.busy}>{writer.busy ? 'Guardando…' : order ? 'Guardar presupuesto' : 'Crear pedido'}</button>
      </div>
      {writer.error && <p role="alert">{writer.error}</p>}
    </form>
  )
}

export function RailwayNewOrder() {
  return <div className="space-y-5"><Link className="underline" to="/orders">Volver a pedidos</Link><h1 className="text-3xl font-bold">Crear pedido</h1><RailwayBudgetForm /></div>
}

const actions: Partial<Record<OrderStatus, [OrderStatus, string][]>> = {
  UNCONFIRMED: [['CONFIRMED', 'Confirmar pedido'], ['REJECTED', 'Rechazar solicitud']],
  BUDGETED: [['CONFIRMED', 'Confirmar pedido'], ['REJECTED', 'Rechazar presupuesto']],
  CONFIRMED: [['CANCELLED', 'Cancelar pedido']],
}

export function RailwayOrderStatusActions({ order }: { order: { id: string; status: OrderStatus; version: number } }) {
  const writer = useOrderWrite()
  const [completing, setCompleting] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-3">
      {order.status === 'CONFIRMED' && (
        <button type="button" className={buttonClass} onClick={() => setCompleting(!completing)}>Finalizar pedido</button>
      )}
      {actions[order.status]?.map(([status, label]) => (
        <button type="button" className={buttonClass} key={status} disabled={writer.busy}
          onClick={() => void writer.save('/' + order.id + '/status', 'PATCH', { status, version: order.version })}>{label}</button>
      ))}
      {writer.error && <p role="alert">{writer.error}</p>}
      {order.status === 'CONFIRMED' && completing && <CompletionForm order={order} />}
    </div>
  )
}

export function RailwayOrderPayments({ order }: {
  order: { id: string; status: string; balance: string; payments: Payment[] }
}) {
  const writer = useOrderWrite()
  const requestID = useRequestID()
  const [refundOf, setRefundOf] = useState('')
  const canCollect = order.status === 'CONFIRMED' && Number(order.balance) > 0
  const refund = refundOf !== ''
  const format = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget
    const fields = new FormData(element)
    const data = {
      amount: String(fields.get('amount')).replace(',', '.'),
      occurred_at: new Date(String(fields.get('occurred_at'))).toISOString(),
      ...(refund ? {} : { method: String(fields.get('method')) }),
    }
    const path = '/' + order.id + '/payments' + (refund ? '/' + refundOf + '/refunds' : '')
    const saved = await writer.save(path, 'POST', { ...data, request_id: requestID.get({ path, ...data }) })
    if (saved) {
      requestID.clear()
      element.reset()
      setRefundOf('')
    }
  }

  return (
    <section id="cobros" className="max-w-3xl scroll-mt-5 space-y-4 rounded-xl border border-zinc-800 p-5">
      <h2 className="text-xl font-bold">Cobros y devoluciones</h2>
      <p>Saldo pendiente · {format.format(Number(order.balance))}</p>
      {order.payments.length > 0 && (
        <ul className="space-y-2">
          {order.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center gap-3">
              <span>{payment.refund_of ? 'Devolución' : 'Cobro'} · {format.format(Number(payment.amount))}</span>
              {!payment.refund_of && <button type="button" className="underline" onClick={() => setRefundOf(payment.id)}>Devolver</button>}
            </li>
          ))}
        </ul>
      )}
      <form className="space-y-3" onSubmit={submit}>
        {refund && <p>Registrar devolución <button type="button" className="ml-2 underline" onClick={() => setRefundOf('')}>Cancelar</button></p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Importe<input className={fieldClass} name="amount" required inputMode="decimal" /></label>
          <label>Fecha y hora<input className={fieldClass} type="datetime-local" name="occurred_at" required /></label>
          {!refund && <label>Medio<select className={fieldClass} name="method" defaultValue="TRANSFER">
            <option value="TRANSFER">Transferencia</option><option value="CASH">Efectivo</option><option value="CARD">Tarjeta</option><option value="OTHER">Otro</option>
          </select></label>}
        </div>
        <button className={primaryClass} disabled={writer.busy || (!refund && !canCollect)} aria-describedby={!refund && !canCollect ? 'payment-disabled' : undefined}>
          {refund ? 'Registrar devolución' : 'Registrar seña o pago'}
        </button>
        {!refund && !canCollect && <p id="payment-disabled">{Number(order.balance) <= 0 ? 'El pedido está saldado.' : 'Confirmá el pedido para registrar una seña.'}</p>}
        {writer.error && <p role="alert">{writer.error}</p>}
      </form>
    </section>
  )
}

function CompletionForm({ order }: { order: { id: string; version: number } }) {
  const writer = useOrderWrite()
  const [lines, setLines] = useState<{ material_id: string; quantity: string }[]>([])
  const materials = useQuery({
    queryKey: ['railway-inventory', 'completion-options'],
    queryFn: async () => {
      type Material = { id: string; name: string; unit_of_measure: string; stock_quantity: number }
      const lists = await Promise.all([
        panelRequest<Material[]>('/inventory/filaments'), panelRequest<Material[]>('/inventory/supplies'),
      ])
      return lists.flat()
    },
  })
  function change(index: number, field: 'material_id' | 'quantity', value: string) {
    setLines((current) => current.map((line, position) => position === index ? { ...line, [field]: value } : line))
  }
  return (
    <form className="w-full max-w-3xl space-y-3 rounded-lg border border-zinc-800 p-4" onSubmit={(event) => {
      event.preventDefault()
      void writer.save('/' + order.id + '/status', 'PATCH', {
        status: 'COMPLETED', version: order.version, materials: lines,
      })
    }}>
      <h2 className="font-semibold">Consumo real de materiales</h2>
      {materials.isError && <p role="alert">No se pudieron cargar los materiales.</p>}
      {lines.map((line, index) => (
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]" key={index}>
          <label>Material<select className={fieldClass} required value={line.material_id} onChange={(event) => change(index, 'material_id', event.target.value)}>
            <option value="">Elegí un material</option>
            {materials.data?.map((material) => (
              <option key={material.id} value={material.id}>
                {material.name} · {material.stock_quantity} {material.unit_of_measure}
              </option>
            ))}
          </select></label>
          <label>Cantidad<input className={fieldClass} inputMode="decimal" required value={line.quantity}
            onChange={(event) => change(index, 'quantity', event.target.value.replace(',', '.'))} /></label>
          <button className={buttonClass + ' self-end'} type="button"
            onClick={() => setLines(lines.filter((_, position) => position !== index))}>Quitar</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        <button className={buttonClass} type="button" disabled={!materials.data?.length}
          onClick={() => setLines([...lines, { material_id: '', quantity: '' }])}>Agregar material</button>
        <button className={primaryClass} disabled={writer.busy}>
          {lines.length ? 'Finalizar y descontar materiales' : 'Finalizar sin consumo de materiales'}
        </button>
      </div>
      {writer.error && <p role="alert">{writer.error}</p>}
    </form>
  )
}

export function RailwayQuickOrderStatus({ id, status }: { id: string; status: OrderStatus }) {
  const writer = useOrderWrite()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const next = actions[status]?.map(([value]) => value) ?? []

  async function update(value: OrderStatus) {
    setError('')
    setChecking(true)
    try {
      const current = await panelRequest<{ status: OrderStatus; version: number }>('/orders/' + id)
      if (current.status !== status) {
        setError('El estado cambió. Actualizá el listado.')
        return
      }
      await writer.save('/' + id + '/status', 'PATCH', { status: value, version: current.version })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo comprobar el pedido.')
    } finally {
      setChecking(false)
    }
  }

  if (!next.length) return <BadgeStatus status={status} size="sm" />
  return (
    <>
      <BadgeStatus status={status} size="sm" options={[status, ...next]} disabled={checking || writer.busy}
        onChange={(value) => void update(value)} />
      {(error || writer.error) && <p className="mt-1 text-xs text-red-300" role="alert">{error || writer.error}</p>}
    </>
  )
}
