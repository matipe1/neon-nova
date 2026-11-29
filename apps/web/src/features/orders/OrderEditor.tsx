import { hasPendingCost } from './orderCosts'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Calculator, ChevronDown, Pencil, Plus, X } from 'lucide-react'
import type { CalculationResult } from '@/types/calculator'
import type { Order, OrderItem, OrderStatus } from '@/types/domain'
import { CostCalculator } from '@/features/calculator/CostCalculator'
import { editableStatuses, orderStatusLabels } from './orderStatus'
import { chopProduct } from './orderProducts'
import { productUnitCost, useInventory } from '@/features/products/catalogData'
import { useQueryClient } from '@tanstack/react-query'
import { CustomerPicker } from './CustomerPicker'
import type { CustomerSuggestion } from './CustomerPicker'
import { useCustomers, customerName as displayCustomerName, validPhone } from '@/features/customers/customerRepository'
import { useOrders, writeOrder } from './orderRepository'

const currency = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const fieldClass = 'mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-400'
const secondaryClass = 'inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold hover:bg-zinc-800'
const disclosureClass = secondaryClass + ' focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 aria-expanded:border-violet-500 aria-expanded:bg-violet-950 aria-expanded:text-violet-200 aria-expanded:hover:bg-violet-900'
const primaryClass = 'inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500'

export function OrderEditor({ orderId }: { orderId?: string }) {
  const query = useOrders()
  const inventory = useInventory()
  const customers = useCustomers()
  if (query.isPending || inventory.isPending || customers.isPending) return <p className="p-6" role="status">Cargando pedido…</p>
  if (query.isError || customers.isError) return <p className="p-6 text-red-300" role="alert">No se pudo cargar el pedido.</p>
  const orders = query.data
  const products = (inventory.data?.products ?? []).filter((product) => !product.archived_at).flatMap<OrderProduct>((product) =>
    product.variants?.length
      ? product.variants.map((variant) => ({ id: variant.id, productId: product.id, variantId: variant.id, name: product.name + ' · ' + variant.name, unitCost: productUnitCost(product, variant), unitPrice: variant.price }))
      : [{ id: product.id, productId: product.id, variantId: undefined, name: product.name, unitCost: product.unit_cost, unitPrice: product.sale_price }],
  )

  const existing = orderId ? orders.find((order) => order.id === orderId) : undefined
  if (orderId && !existing) {
    return (
      <div className="space-y-3 p-6">
        <h1 className="text-xl font-bold">No encontramos el pedido</h1>
        <Link to="/orders" className={secondaryClass}>Volver a pedidos</Link>
      </div>
    )
  }

  return <OrderForm key={orderId ?? 'new'} existing={existing} customers={customers.data.filter((customer) => !customer.archived_at).map((customer) => ({ id: customer.id, name: displayCustomerName(customer), phone: customer.phone }))} orderProducts={products} />
}

type OrderProduct = { id: string; productId: string; variantId?: string; name: string; unitCost: number | null; unitPrice: number }

function OrderForm({ existing, customers, orderProducts }: { existing?: Order; customers: CustomerSuggestion[]; orderProducts: OrderProduct[] }) {
  const client = useQueryClient()
  const [saving, setSaving] = useState(false)
  const navigate = useNavigate()
  const [customerName, setCustomerName] = useState(existing?.customer_first_name ?? existing?.customer_name ?? '')
  const [selectedCustomerId, setSelectedCustomerId] = useState(existing?.customer_id)
  const [lastName, setLastName] = useState(existing?.customer_last_name ?? '')
  const [customerPhone, setCustomerPhone] = useState(existing?.customer_phone ?? '')
  const [items, setItems] = useState<OrderItem[]>(existing?.items ?? [])
  const [itemEditorId, setItemEditorId] = useState<string | null>(null)
  const [adding, setAdding] = useState<'catalog' | 'quote' | 'manual' | null>(null)
  const [manual, setManual] = useState({ name: '', quantity: '1', price: '' })
  const [manualError, setManualError] = useState('')
  const manualQuantity = Number(manual.quantity)
  const manualPrice = Number(manual.price.replace(',', '.'))
  const validManualQuantity = /^\d+$/.test(manual.quantity.trim()) && Number.isSafeInteger(manualQuantity) && manualQuantity > 0
  const validManualPrice = /^\d+(?:[.,]\d{1,2})?$/.test(manual.price.trim())
    && Number.isFinite(manualPrice) && Number.isFinite(manualQuantity * manualPrice)
  const [productId, setProductId] = useState('')
  const [quoteName, setQuoteName] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)

  const total = items.reduce((sum, item) => sum + item.unit_sale_price * item.quantity, 0)
  const estimatedCost = hasPendingCost(items) ? null : items.reduce((sum, item) => sum + (item.unit_cost ?? 0) * item.quantity, 0)

  function addItem(item: Pick<OrderItem, 'item_name' | 'product_id' | 'variant_id' | 'unit_cost' | 'unit_sale_price'>, quantity = 1) {
    const id = crypto.randomUUID()
    setItems((previous) => [...previous, { ...item, id, order_id: existing?.id ?? '', quantity }])
    setAdding(null)
    setDirty(true)
  }

  function addManualItem() {
    if (!manual.name.trim() || !validManualQuantity || !validManualPrice) {
      setManualError('Ingresá un nombre, una cantidad entera positiva y un precio válido.')
      return
    }
    addItem({ item_name: manual.name.trim(), unit_sale_price: manualPrice, unit_cost: null }, manualQuantity)
    setManual({ name: '', quantity: '1', price: '' })
    setManualError('')
  }

  function addProduct() {
    const product = orderProducts.find(({ id }) => id === productId)
    if (!product) return
    addItem({ item_name: product.name, product_id: product.productId, variant_id: product.variantId, unit_cost: product.unitCost, unit_sale_price: product.unitPrice })
    setProductId('')
  }

  function addQuote(result: CalculationResult) {
    if (!quoteName.trim()) {
      setQuoteError('Ingresá un nombre para la pieza.')
      return
    }
    addItem({ item_name: quoteName.trim(), unit_cost: Math.ceil(result.productionSubtotal), unit_sale_price: Math.ceil(result.recommendedPrice) })
    setQuoteName('')
    setQuoteError('')
  }

  function changeItem(id: string, changes: Partial<Pick<OrderItem, 'item_name' | 'quantity' | 'unit_sale_price' | 'unit_cost'>>) {
    setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...changes } : item))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    const customer = [customerName.trim(), lastName.trim()].filter(Boolean).join(' ')
    if (!existing && !validPhone(customerPhone.trim())) {
      setError('Ingresá un teléfono válido para guardar el cliente.')
      return
    }
    const status = existing ? fields.get('status') as OrderStatus : 'PENDING'
    if (!customer || !items.length || items.some((item) => !item.item_name.trim()
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1
      || !Number.isFinite(item.unit_sale_price) || item.unit_sale_price < 0
      || (item.unit_cost != null && (!Number.isFinite(item.unit_cost) || item.unit_cost < 0)))
      || !Number.isFinite(total) || (estimatedCost != null && !Number.isFinite(estimatedCost))) {
      setError('Revisá el nombre del cliente y agregá al menos un ítem con cantidad y precios válidos.')
      return
    }

    const id = existing?.id ?? crypto.randomUUID()
    const now = new Date().toISOString()
    const order: Order = {
      id,
      source: existing?.source ?? 'PANEL',
      customer_name: existing?.source === 'CATALOG' ? existing.customer_name : customer,
      customer_id: selectedCustomerId,
      customer_first_name: selectedCustomerId ? undefined : customerName.trim(),
      customer_last_name: selectedCustomerId ? undefined : lastName.trim() || undefined,
      customer_phone: existing?.source === 'CATALOG' ? existing.customer_phone : customerPhone.trim(),
      customer_notes: existing?.source === 'CATALOG' ? existing.customer_notes : undefined,
      internal_notes: String(fields.get('notes')).trim(),
      delivery_preference: existing?.delivery_preference,
      payment_preference: existing?.payment_preference,
      reference: existing?.reference,
      paid_at: existing?.paid_at,
      status,
      total_cost: estimatedCost,
      total_price: total,
      created_at: existing?.created_at ?? now,
      updated_at: now,
      items: items.map((item) => ({ ...item, item_name: item.item_name.trim(), order_id: id })),
    }

    setSaving(true)
    try {
      await writeOrder(existing, { ...order, is_paid: existing?.is_paid })
      await Promise.all([client.invalidateQueries({ queryKey: ['orders'] }), client.invalidateQueries({ queryKey: ['customers'] })])
      void navigate({ to: '/orders' })
    } catch (reason) {
      setError(reason instanceof Error && reason.message === 'stale order'
        ? 'El pedido cambió mientras lo editabas. Volvé a abrirlo para revisar la última versión.'
        : 'No se pudo guardar el pedido.')
    } finally {
      setSaving(false)
    }
  }

  function cancel() {
    if (!dirty || window.confirm('¿Salir sin guardar los cambios?')) void navigate({ to: '/orders' })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <button type="button" onClick={cancel} className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Volver a pedidos
      </button>
      <h1 className="mb-6 text-3xl font-bold">{existing ? 'Editar pedido' : 'Nuevo presupuesto'}</h1>

      <form onSubmit={save} onChange={() => setDirty(true)} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5" aria-labelledby="customer-heading">
            <h2 id="customer-heading" className="mb-4 text-lg font-semibold">Datos del cliente</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <CustomerPicker
                customers={customers}
                value={customerName}
                onChange={(name) => { setCustomerName(name); if (!existing) setSelectedCustomerId(undefined) }}
                inputClass={fieldClass}
                onSelect={({ id, name, phone }) => {
                  setSelectedCustomerId(id)
                  setLastName('')
                  setCustomerName(name)
                  setCustomerPhone(phone)
                  setDirty(true)
                }}
              />
              {!selectedCustomerId && <label className="text-sm">Apellido (opcional)
                <input className={fieldClass} value={lastName} onChange={(event) => setLastName(event.currentTarget.value)} maxLength={100} />
              </label>}
              <label className="text-sm">Teléfono / WhatsApp <input name="phone" type="tel" className={fieldClass} value={customerPhone} onChange={(event) => { setCustomerPhone(event.currentTarget.value); if (!existing) setSelectedCustomerId(undefined) }} required={!existing} maxLength={35} /></label>
              <label className="text-sm sm:col-span-2">Notas internas (opcional) <textarea name="notes" rows={2} className={fieldClass} defaultValue={existing?.internal_notes} /></label>
            </div>
          </section>

          <section className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5" aria-labelledby="items-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="items-heading" className="text-lg font-semibold">Ítems del pedido</h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={disclosureClass} aria-expanded={adding === 'catalog'}
                  onClick={() => setAdding(adding === 'catalog' ? null : 'catalog')}>
                  <Plus size={16} aria-hidden="true" /> Agregar del catálogo
                  <ChevronDown size={16} aria-hidden="true" className={adding === 'catalog' ? 'rotate-180' : undefined} />
                </button>
                <button type="button" className={disclosureClass} aria-expanded={adding === 'manual'}
                  onClick={() => setAdding(adding === 'manual' ? null : 'manual')}>
                  <Plus size={16} aria-hidden="true" /> Agregar ítem manual
                  <ChevronDown size={16} aria-hidden="true" className={adding === 'manual' ? 'rotate-180' : undefined} />
                </button>
                <button type="button" className={disclosureClass} aria-expanded={adding === 'quote'}
                  onClick={() => setAdding(adding === 'quote' ? null : 'quote')}>
                  <Calculator size={16} aria-hidden="true" /> Cotizar pieza
                  <ChevronDown size={16} aria-hidden="true" className={adding === 'quote' ? 'rotate-180' : undefined} />
                </button>
              </div>
            </div>

            {adding === 'catalog' && (
              <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                <label className="min-w-0 flex-1 text-sm">Producto
                  <span className="relative block">
                    <select value={productId} onChange={(event) => setProductId(event.currentTarget.value)} className={fieldClass + ' appearance-none pr-9'}>
                      <option value="">Elegí un producto</option>
                      {orderProducts.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                    </select>
                    <ChevronDown aria-hidden="true" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-300" />
                  </span>
                </label>
                <button type="button" className={primaryClass + ' disabled:opacity-50'} onClick={addProduct} disabled={!productId}>Agregar producto</button>
              </div>
            )}

            {adding === 'manual' && (
              <div className="mt-4 space-y-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4" onKeyDown={(event) => {
                if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
                  event.preventDefault()
                  addManualItem()
                }
              }}>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <label className="text-sm">Nombre del ítem<input className={fieldClass} maxLength={150} value={manual.name}
                    onChange={(event) => setManual({ ...manual, name: event.currentTarget.value })} /></label>
                  <label className="text-sm">Cantidad<input className={fieldClass} inputMode="numeric" value={manual.quantity}
                    onChange={(event) => setManual({ ...manual, quantity: event.currentTarget.value })} /></label>
                  <label className="text-sm">Precio unitario<input className={fieldClass} inputMode="decimal" value={manual.price}
                    onChange={(event) => setManual({ ...manual, price: event.currentTarget.value })} /></label>
                </div>
                {manualError && <p role="alert" className="text-sm text-red-300">{manualError}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-zinc-300">Subtotal <strong className="tabular-nums">{validManualQuantity && validManualPrice ? currency.format(manualQuantity * manualPrice) : '—'}</strong></p>
                  <button type="button" className={primaryClass} onClick={addManualItem}>Agregar ítem</button>
                </div>
              </div>
            )}

            {adding === 'quote' && (
              <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950" onKeyDown={(event) => {
                if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
              }}>
                <div className="px-4 pt-4 sm:px-6">
                  <label className="block text-sm">Nombre de la pieza <input className={fieldClass} value={quoteName} onChange={(event) => { setQuoteName(event.currentTarget.value); setQuoteError('') }} /></label>
                  {quoteError && <p className="mt-2 text-sm text-red-300" role="alert">{quoteError}</p>}
                </div>
                <CostCalculator onQuote={addQuote} />
              </div>
            )}

            {items.length === 0 ? (
              <p className="mt-4 py-3 text-sm text-zinc-400">Agregá un producto del catálogo, un ítem manual o cotizá una pieza.</p>
            ) : (
              <ul className="mt-4 divide-y divide-zinc-800">
                {items.map((item) => {
                  const isChop = item.product_id === chopProduct.id
                    || (existing?.source === 'CATALOG' && item.item_name === chopProduct.itemName)
                  const unpriced = isChop && item.unit_sale_price === 0
                  return (
                    <li key={item.id} className="py-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_minmax(6rem,7rem)_auto_auto]">
                        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{item.item_name}</p>
                            {item.unit_cost == null && <p className="text-xs text-amber-300">Costo pendiente</p>}
                          </div>
                          <button type="button" className="grid size-9 shrink-0 place-items-center rounded text-zinc-300 hover:bg-zinc-800 hover:text-white" title="Editar ítem" aria-label={'Editar ' + item.item_name} aria-expanded={itemEditorId === item.id} onClick={() => setItemEditorId(itemEditorId === item.id ? null : item.id)}><Pencil size={15} aria-hidden="true" /></button>
                        </div>
                        <label className="text-xs text-zinc-300">Cantidad <input className={fieldClass} type="number" min={1} required step={1} value={item.quantity || ''} onChange={(e) => changeItem(item.id, { quantity: Number(e.currentTarget.value) })} /></label>
                        <label className="text-xs text-zinc-300">Precio unitario <input className={fieldClass} type="number" min={0} required={!isChop} step="any" value={unpriced ? '' : item.unit_sale_price} placeholder={isChop ? 'A cotizar' : undefined} onChange={(e) => changeItem(item.id, { unit_sale_price: Number(e.currentTarget.value) })} /></label>
                        <div className="pb-1 text-sm tabular-nums sm:text-right"><p className="text-xs text-zinc-400">Subtotal</p><strong className={unpriced ? 'font-medium text-zinc-400' : undefined}>{unpriced ? 'A cotizar' : currency.format(item.quantity * item.unit_sale_price)}</strong></div>
                        <button type="button" className="col-start-2 row-start-1 grid size-9 shrink-0 place-items-center self-center rounded text-red-300 hover:bg-red-950/60 hover:text-red-200 sm:col-start-5" title="Quitar ítem" aria-label={'Quitar ' + item.item_name}
                          onClick={() => { setItems((previous) => previous.filter(({ id }) => id !== item.id)); setDirty(true) }}>
                          <X size={17} aria-hidden="true" />
                        </button>
                      </div>
                      {itemEditorId === item.id && (
                        <div className="mt-3 grid gap-3 rounded-lg bg-zinc-950 p-3 sm:grid-cols-2">
                          <label className="text-xs">Nombre del ítem <input className={fieldClass} required value={item.item_name} onChange={(e) => changeItem(item.id, { item_name: e.currentTarget.value })} /></label>
                          <label className="text-xs">Costo unitario <input className={fieldClass} type="number" min={0} step="any" value={item.unit_cost ?? ''} placeholder="Sin informar" onChange={(e) => changeItem(item.id, { unit_cost: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })} /></label>
                        </div>
                    )}
                  </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="sticky bottom-0 z-10 self-end rounded-xl border border-zinc-800 bg-zinc-950 p-4 xl:top-6 xl:bottom-auto xl:self-start" aria-labelledby="order-total-heading">
          <h2 id="order-total-heading" className="text-sm font-semibold text-zinc-300">Total del pedido</h2>
          <p className="my-1 text-3xl font-bold tabular-nums">{currency.format(total)}</p>
          <dl className="my-3 space-y-1 border-y border-zinc-800 py-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-zinc-400">Costo estimado</dt><dd>{estimatedCost == null ? 'Pendiente' : currency.format(estimatedCost)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-zinc-400">Ganancia estimada</dt><dd className={estimatedCost == null ? 'text-amber-300' : undefined}>{estimatedCost == null ? 'Por calcular' : currency.format(total - estimatedCost)}</dd></div>
          </dl>
          {existing ? (
            <label className="mb-3 block text-sm">Estado
              <select name="status" defaultValue={existing.status} className={fieldClass}>
                {editableStatuses(existing.status).map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}
              </select>
            </label>
          ) : <p className="mb-3 text-sm text-zinc-400">Se guarda como <strong className="text-amber-300">Pendiente</strong>.</p>}
          {error && <p role="alert" className="mb-3 text-sm text-red-300">{error}</p>}
          <button type="submit" disabled={saving} className={primaryClass + ' w-full'}>{existing ? 'Guardar pedido' : 'Crear presupuesto'}</button>
        </aside>
      </form>
    </div>
  )
}
