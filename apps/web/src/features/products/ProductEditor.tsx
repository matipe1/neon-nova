import { railwayPanel } from '@/lib/panelApi'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Calculator, ChevronDown, Plus, X } from 'lucide-react'
import { ConfirmDialog, PanelDialog, panelPrimary, panelSecondary } from '@/components/ui/PanelDialog'
import { ImageUploader } from '@/components/ui/ImageUploader'
import { CostCalculator } from '@/features/calculator/CostCalculator'
import type { Product, ProductVariant } from '@/types/domain'
import { productUnitCost, saveProduct, useInventory } from './catalogData'
import type { Category } from './catalogData'

const field = 'mt-1.5 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-400'
const box = 'min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5'
const heading = 'mb-4 text-lg font-semibold'
const numeric = ' [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2, minimumFractionDigits: 0 })

export function ProductEditor({ productId }: { productId?: string }) {
  const query = useInventory()
  if (query.isPending) return <p className="p-6" role="status">Cargando producto…</p>
  if (query.isError) return <p className="p-6" role="alert">No se pudo cargar el inventario. <button onClick={() => void query.refetch()} className="underline">Reintentar</button></p>
  const existing = query.data.products.find((item) => item.id === productId && !item.archived_at)
  if (productId && !existing) return <div className="space-y-3 p-6">
    <h1 className="text-xl font-semibold">Producto no disponible</h1>
    <Link to="/inventory/products" className="underline">Volver a productos</Link>
  </div>
  return <ProductForm key={productId ?? 'new'} initial={existing} categories={query.data.categories} />
}

function ProductForm({ initial, categories }: { initial?: Product; categories: Category[] }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const [original] = useState(initial)
  const [draft, setDraft] = useState<Product>(() => initial ?? {
    id: crypto.randomUUID(), name: '', description: '', category_id: '', stock_quantity: 0, min_stock_alert: 0,
    unit_cost: null, sale_price: 0, tags: [], images: [], variants: [], published: false, available: true,
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  })
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '')
  const [calculatorRow, setCalculatorRow] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<Record<string, number>>({})
  const [dirty, setDirty] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [processingImages, setProcessingImages] = useState(false)
  const [error, setError] = useState('')
  const variants = draft.variants ?? []

  function change(fields: Partial<Product>) {
    setDraft((previous) => ({ ...previous, ...fields }))
    setDirty(true)
  }

  function changeVariant(id: string, fields: Partial<ProductVariant>) {
    change({ variants: variants.map((variant) => variant.id === id ? { ...variant, ...fields } : variant) })
  }

  function addVariant() {
    const next: ProductVariant = { id: crypto.randomUUID(), name: '', price: 0, unit_cost: null }
    if (variants.length) {
      change({ variants: [...variants, next] })
      return
    }
    const firstId = crypto.randomUUID()
    change({ variants: [{ id: firstId, name: '', price: draft.sale_price, unit_cost: draft.unit_cost }, next] })
    if (suggestions.base !== undefined) setSuggestions({ [firstId]: suggestions.base })
  }

  function removeVariant(id: string) {
    const remaining = variants.filter((variant) => variant.id !== id)
    if (remaining.length === 0) {
      const variant = variants[0]
      change({ variants: [], sale_price: variant.price, unit_cost: productUnitCost(draft, variant) })
      setSuggestions(suggestions[id] === undefined ? {} : { base: suggestions[id] })
    } else {
      change({ variants: remaining })
    }
  }

  const calculatorVariant = variants.find((variant) => variant.id === calculatorRow)

  function leave() {
    if (saving || processingImages) return
    if (dirty) setDiscard(true)
    else void navigate({ to: '/inventory/products' })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || processingImages) return
    if (!draft.name.trim() || (draft.published && !draft.category_id)
      || variants.some((variant) => !variant.name.trim() || variant.price <= 0)) {
      setError('Ingresá el nombre, elegí una categoría si vas a publicar y revisá las presentaciones.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveProduct({
        ...draft, name: draft.name.trim(), description: draft.description.trim(),
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        variants: variants.map((variant) => ({ ...variant, name: variant.name.trim(), unit_cost: productUnitCost(draft, variant) })),
      }, original)
      await Promise.all([client.invalidateQueries({ queryKey: ['inventory-products'] }), client.invalidateQueries({ queryKey: ['public-catalog'] })])
      void navigate({ to: '/inventory/products' })
    } catch (reason) {
      const message = reason && typeof reason === 'object' && 'message' in reason ? String(reason.message) : ''
      if (message === 'NN_INVALID_PRODUCT_NAME') setError('Ingresá un nombre con letras o números.')
      else if (message === 'NN_DUPLICATE_PRODUCT_NAME' || /nn_products_(slug|name_key)_key/.test(message)) {
        setError('Ya existe un producto con ese nombre o con una URL equivalente. Elegí otro nombre.')
      } else setError('No se pudo guardar el producto. Si cambió en otra pestaña, volvé a abrirlo antes de editar.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
    <button type="button" disabled={saving || processingImages} onClick={leave} className="mb-3 inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
      <ArrowLeft size={16} aria-hidden="true" /> Volver a productos
    </button>
    <h1 className="mb-6 text-3xl font-bold">{original ? 'Editar producto' : 'Nuevo producto'}</h1>

    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <section className={box} aria-labelledby="product-data-title">
          <h2 id="product-data-title" className={heading}>Datos del producto</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Nombre<input required maxLength={150} className={field} value={draft.name}
              onChange={(event) => change({ name: event.currentTarget.value })} /></label>
            <label className="text-sm">Categoría
              <span className="relative block">
                <select className={field + ' appearance-none pr-9'} value={draft.category_id} onChange={(event) => change({ category_id: event.currentTarget.value })}>
                  <option value="">Sin categoría</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-300" />
              </span>
            </label>
            <label className="text-sm sm:col-span-2">Descripción <textarea rows={3} className={field} value={draft.description}
              onChange={(event) => change({ description: event.currentTarget.value })} /></label>
            <label className="text-sm sm:col-span-2">Etiquetas <input className={field} placeholder="Separadas por comas" value={tags}
              onChange={(event) => { setTags(event.currentTarget.value); setDirty(true) }} /></label>
          </div>
        </section>
        <section className={box + ' flex flex-col'} aria-labelledby="product-photos-title">
          <h2 id="product-photos-title" className={heading}>Fotos del producto</h2>
          <ImageUploader images={draft.images ?? []} onChange={(images) => change({ images })} onProcessingChange={setProcessingImages} />
        </section>
      </div>

      <section className={box} aria-labelledby="product-price-title">
        <h2 id="product-price-title" className={heading}>Precio y costo</h2>
        <div className="divide-y divide-zinc-800">
          {(variants.length ? variants : [{ id: 'base', name: '', unit_cost: draft.unit_cost, price: draft.sale_price }]).map((row, index) => {
            const isBase = row.id === 'base'
            const variant = variants.find(({ id }) => id === row.id)
            const unitCost = productUnitCost(draft, row)
            const name = isBase ? 'producto' : row.name.trim() || 'presentación ' + (index + 1)
            const suggestion = suggestions[row.id]
            const updateCost = (value: number | null) => isBase ? change({ unit_cost: value }) : changeVariant(row.id, { unit_cost: value })
            const updatePrice = (value: number) => isBase ? change({ sale_price: value }) : changeVariant(row.id, { price: value })
            return <div key={row.id} className="py-3 first:pt-0">
              <div className={'grid items-end gap-3 ' + (isBase ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]')}>
                {!isBase && <label className="text-sm">Presentación<input className={field} maxLength={70} placeholder={index === 0 ? 'Ej. 700 cc' : 'Ej. 500 cc'}
                  value={row.name} onChange={(event) => changeVariant(row.id, { name: event.currentTarget.value })} /></label>}
                <label className="text-sm">Costo unitario (ARS)<input type="number" min={0} step=".01" className={field + numeric}
                  value={unitCost ?? ''} placeholder="Sin informar" onChange={(event) => updateCost(event.currentTarget.value === '' ? null : event.currentTarget.valueAsNumber)} /></label>
                <label className="text-sm">Precio de venta (ARS)<input type="number" min={0} max={9999999999} step=".01" className={field + numeric}
                  value={row.price || ''} placeholder={isBase ? 'A cotizar' : '0'} onChange={(event) => updatePrice(Number(event.currentTarget.value))} /></label>
                <div className="flex justify-end gap-2">
                  <button type="button" className={'grid size-10 place-items-center rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800'} aria-label={'Calcular costo de ' + name} title={'Calcular costo de ' + name}
                    onClick={() => setCalculatorRow(row.id)}><Calculator size={17} aria-hidden="true" /></button>
                  {!isBase && <button type="button" className="grid size-10 place-items-center rounded-lg border border-red-900 text-red-300 hover:bg-red-950"
                    aria-label={'Quitar ' + name} title={'Quitar ' + name} onClick={() => removeVariant(row.id)}><X size={17} aria-hidden="true" /></button>}
                </div>
              </div>
              {railwayPanel && variant && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">Modalidad de esta presentación
                    <select className={field} value={variant.fulfillment ?? ''} onChange={(event) => {
                      const value = event.currentTarget.value
                      changeVariant(variant.id, { fulfillment: value === 'STOCK_ONLY' || value === 'MADE_TO_ORDER' ? value : undefined })
                    }}>
                      <option value="">Usar modalidad del producto</option>
                      <option value="MADE_TO_ORDER">Fabricación a pedido</option>
                      <option value="STOCK_ONLY">Solo con stock de la presentación</option>
                    </select>
                  </label>
                  {variant.fulfillment === 'STOCK_ONLY' && <label className="text-sm">Unidades disponibles
                    <input className={field} type="number" min={0} step={1} value={variant.stock_quantity ?? 0}
                      onChange={(event) => changeVariant(variant.id, { stock_quantity: Number(event.currentTarget.value) })} />
                  </label>}
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                <span className="text-zinc-400">Ganancia por unidad <strong className="text-zinc-200">{unitCost == null || row.price <= 0 ? 'Por calcular' : money.format(row.price - unitCost)}</strong></span>
                {suggestion !== undefined && <>
                  <span className="text-violet-200">Precio sugerido {money.format(suggestion)}</span>
                  <button className={panelSecondary} type="button" onClick={() => updatePrice(suggestion)}>Usar precio sugerido</button>
                </>}
              </div>
            </div>
          })}
        </div>
        <button type="button" className={panelSecondary + ' mt-1 inline-flex items-center gap-2'} onClick={addVariant}>
          <Plus size={16} aria-hidden="true" /> Agregar presentación
        </button>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={box} aria-labelledby="product-catalog-title">
          <h2 id="product-catalog-title" className={heading}>Catálogo</h2>
          <div className="grid gap-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-violet-600" checked={draft.published ?? false}
              onChange={(event) => change({ published: event.currentTarget.checked })} /> Publicar en catálogo</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-violet-600" checked={draft.available !== false}
              onChange={(event) => change({ available: event.currentTarget.checked })} /> Disponible para pedidos</label>
          </div>
        </section>
        <section className={box} aria-labelledby="product-stock-title">
          <h2 id="product-stock-title" className={heading}>Stock interno</h2>
          {railwayPanel && <label className="mb-3 block text-sm">Modalidad de venta
            <select className={field} value={draft.fulfillment ?? 'MADE_TO_ORDER'}
              onChange={(event) => change({ fulfillment: event.currentTarget.value === 'STOCK_ONLY' ? 'STOCK_ONLY' : 'MADE_TO_ORDER' })}>
              <option value="MADE_TO_ORDER">Fabricación a pedido</option>
              <option value="STOCK_ONLY">Solo con stock</option>
            </select>
          </label>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Unidades terminadas<input type="number" min={0} step={1} className={field + numeric} value={draft.stock_quantity}
              onChange={(event) => change({ stock_quantity: Number(event.currentTarget.value) })} /></label>
            <label className="text-sm">Avisar cuando queden<input type="number" min={0} step={1} className={field + numeric} value={draft.min_stock_alert}
              onChange={(event) => change({ min_stock_alert: Number(event.currentTarget.value) })} /></label>
          </div>
        </section>
      </div>

      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
        {error && <p role="alert" className="mr-auto text-sm text-red-300">{error}</p>}
        <button type="button" className={panelSecondary} disabled={saving || processingImages} onClick={leave}>Cancelar</button>
        <button type="submit" className={panelPrimary} disabled={saving || processingImages}>
          {saving ? 'Guardando…' : original ? 'Guardar cambios' : 'Crear producto'}
        </button>
      </footer>
    </form>

    {calculatorRow && <PanelDialog side title={'Calcular costo · ' + (calculatorVariant?.name.trim() || (calculatorVariant ? 'Presentación' : draft.name.trim() || 'Producto'))}
      onClose={() => setCalculatorRow(null)}>
      <CostCalculator actionLabel="Aplicar costo" onQuote={(result) => {
        const unit_cost = Math.ceil(result.productionSubtotal)
        if (calculatorRow === 'base') change({ unit_cost })
        else changeVariant(calculatorRow, { unit_cost })
        setSuggestions((previous) => ({ ...previous, [calculatorRow]: Math.ceil(result.recommendedPrice) }))
        setCalculatorRow(null)
      }} />
    </PanelDialog>}
    {discard && <ConfirmDialog title="¿Descartar los cambios?" label="Descartar cambios" danger
      onClose={() => setDiscard(false)} onConfirm={() => void navigate({ to: '/inventory/products' })} />}
  </div>
}
