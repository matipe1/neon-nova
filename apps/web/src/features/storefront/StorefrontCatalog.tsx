import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { FormEvent, Ref } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, ShoppingBag } from 'lucide-react'
import { listCatalog } from '@/features/products/catalogData'
import type { CatalogProduct } from '@/features/products/catalogData'
import { demoMode } from '@/lib/demoMode'
import { StorefrontHeader } from './StorefrontHeader'
import { whatsappUrl } from './whatsapp'
import { createCatalogOrder, money } from './checkout'
import type { CartLine, CheckoutLine } from './checkout'
import chop from './chop-boca.jpg'
import './storefront.css'
import './catalog.css'

const cartKey = demoMode ? 'neonnova.demo.cart.v1' : 'neonnova.cart.v1'
const attemptKey = cartKey + '.attempt'
const lineKey = ({ productId, variantId, notes }: CartLine) => JSON.stringify([productId, variantId, notes])
const formatMoney = (amount: number) => money.format(Math.round(amount * 100) / 100)

function initialCart(): CartLine[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(cartKey) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter((line): line is CartLine => line && typeof line.productId === 'string'
      && typeof line.variantId === 'string' && typeof line.notes === 'string' && line.notes.length <= 150
      && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 99).slice(0, 30)
  } catch {
    return []
  }
}

function productImages(product: CatalogProduct) {
  return product.images?.length ? product.images : product.id === 'catalog-chop-boca' ? [chop] : []
}

function productPrice(product: CatalogProduct, variantId: string) {
  return product.variants?.length ? product.variants.find(({ id }) => id === variantId)?.price : variantId ? undefined : product.sale_price
}

function ProductImage({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState(false)
  return url && !failed
    ? <img src={url} alt={name} loading="lazy" onError={() => setFailed(true)} />
    : <div className="catalog-image-fallback" aria-hidden="true"><ShoppingBag size={28} /></div>
}

export function StorefrontCatalog() {
  const query = useQuery({ queryKey: ['public-catalog'], queryFn: listCatalog })
  const client = useQueryClient()
  const [category, setCategory] = useState('')
  const [productId, setProductId] = useState('')
  const [cart, setCart] = useState(initialCart)
  const [view, setView] = useState<'catalog' | 'cart' | 'checkout' | 'done'>('catalog')
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [contact, setContact] = useState({ name: '', phone: '', delivery: '', payment: '', notes: '' })
  const [receipt, setReceipt] = useState<{ id: string; url?: string }>()
  const activeSubmission = useRef(false)
  const attempt = useRef<{ id: string; fingerprint: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const products = query.data?.products ?? []
  const categories = query.data?.categories ?? []
  const selectedCategory = categories.find(({ id }) => id === category)
  const categoryProducts = products.filter((product) => product.category_id === selectedCategory?.id)
  const selectedProduct = products.find(({ id }) => id === productId)
  const entries = cart.map((line) => {
    const product = products.find(({ id }) => id === line.productId)
    const variant = product?.variants?.find(({ id }) => id === line.variantId)
    const price = product && product.available !== false ? productPrice(product, line.variantId) : undefined
    return { line, product, name: [product?.name ?? 'Producto no disponible', variant?.name].filter(Boolean).join(' · '), price }
  })
  const total = entries.reduce((sum, { line, price }) => sum + line.quantity * (price ?? 0), 0)
  const canCheckout = cart.length > 0 && entries.every(({ price }) => price && price > 0)
  const unitCount = cart.reduce((sum, line) => sum + line.quantity, 0)

  function navigate(next: typeof view) {
    setView(next)
    setNotice('')
    setError('')
    requestAnimationFrame(() => heading.current?.focus())
  }

  function saveCart(next: CartLine[]) {
    setCart(next)
    try {
      localStorage.setItem(cartKey, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  function addToCart(line: CartLine) {
    const existing = cart.find((item) => lineKey(item) === lineKey(line))
    if (existing ? existing.quantity + line.quantity > 99 : cart.length >= 30) {
      setNotice('Podés agregar hasta 99 unidades por ítem y 30 ítems distintos.')
      return
    }
    saveCart(existing
      ? cart.map((item) => item === existing ? { ...item, quantity: item.quantity + line.quantity } : item)
      : [...cart, line])
    setNotice('Agregaste el producto al carrito.')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeSubmission.current || !canCheckout) return
    const name = contact.name.trim()
    const phone = contact.phone.trim()
    const notes = [
      contact.delivery && 'Entrega preferida: ' + contact.delivery,
      contact.payment && 'Pago preferido: ' + contact.payment,
      contact.notes.trim(),
    ].filter(Boolean).join('\n')
    if (name.length < 2 || !/^\+?[0-9 ().-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g, ''))) {
      setError('Ingresá tu nombre completo y un número de WhatsApp válido con código de área.')
      return
    }
    if (!whatsappUrl && !demoMode) {
      setError('WhatsApp no está disponible en este momento. Tu carrito sigue guardado.')
      return
    }

    const lines: CheckoutLine[] = entries.map(({ line, name, price }) => ({ ...line, name, price: price! }))
    // Reserve the tab during the click so browsers allow navigation after the async save.
    const whatsappTab = whatsappUrl && !demoMode ? window.open('about:blank', '_blank') : null
    if (whatsappTab) whatsappTab.opener = null
    activeSubmission.current = true
    setBusy(true)
    setError('')
    try {
      const payload = new TextEncoder().encode(JSON.stringify({ name, phone, notes, lines }))
      const digest = await crypto.subtle.digest('SHA-256', payload)
      const fingerprint = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
      if (!attempt.current) {
        try { attempt.current = JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null') } catch { /* In-memory retry is still available. */ }
      }
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { id: crypto.randomUUID(), fingerprint }
      try { sessionStorage.setItem(attemptKey, JSON.stringify(attempt.current)) } catch { /* Keep the key in memory. */ }
      const { id } = attempt.current
      const saved = await createCatalogOrder(id, name, phone, notes, lines)
      const message = [
        '¡Hola! Armé un pedido en NeonNova 3D.',
        'Pedido ' + saved.id,
        'Cliente: ' + name,
        'WhatsApp: ' + phone,
        '',
        ...lines.map((line) => line.quantity + ' × ' + line.name + ' — ' + formatMoney(line.price * line.quantity)
          + (line.notes ? '\n  ' + line.notes : '')),
        '',
        'Total: ' + formatMoney(saved.total),
        ...(notes ? ['Observaciones: ' + notes] : []),
      ].join('\n')
      const url = whatsappUrl && whatsappUrl + '?text=' + encodeURIComponent(message)
      setReceipt({ id: saved.id, url })
      saveCart([])
      attempt.current = null
      try { sessionStorage.removeItem(attemptKey) } catch { /* The saved order remains available. */ }
      navigate('done')
      setContact({ name: '', phone: '', delivery: '', payment: '', notes: '' })
      void client.invalidateQueries({ queryKey: ['orders'] })
      if (url && whatsappTab && !whatsappTab.closed) whatsappTab.location.replace(url)
    } catch (reason) {
      whatsappTab?.close()
      if (reason instanceof Error && reason.message === 'CATALOG_CHANGED') {
        navigate('cart')
        setError('Cambió un precio o la disponibilidad. Revisá el carrito antes de continuar.')
        await query.refetch()
      } else {
        setError('No pudimos verificar el guardado. Reintentá con los mismos datos para evitar duplicados.')
      }
    } finally {
      activeSubmission.current = false
      setBusy(false)
    }
  }

  const title = view === 'cart' ? 'Mi pedido' : view === 'checkout' ? 'Datos del pedido'
    : view === 'done' ? 'Pedido guardado' : selectedProduct?.name ?? selectedCategory?.name ?? 'Categorías'

  return (
    <div className="storefront catalog-store">
      <div className="catalog-header"><StorefrontHeader /></div>
      <main className="shell catalog">
        {view === 'catalog' && (selectedProduct || category) && (
          <button className="catalog-back" onClick={() => { if (selectedProduct) setProductId(''); else setCategory(''); navigate('catalog') }}>
            <ArrowLeft size={18} /> {selectedProduct && category ? 'Volver a la categoría' : 'Volver a categorías'}
          </button>
        )}
        {(view === 'cart' || view === 'checkout') && (
          <button className="catalog-back" disabled={busy} onClick={() => navigate(view === 'cart' ? 'catalog' : 'cart')}>
            <ArrowLeft size={18} /> {view === 'cart' ? 'Seguir explorando' : 'Volver al pedido'}
          </button>
        )}
        {!(view === 'catalog' && selectedProduct) && <h1 ref={heading} tabIndex={-1}>{title}</h1>}
        {query.isPending && <p role="status">Cargando catálogo…</p>}
        {query.isError && <p role="alert">No se pudo cargar el catálogo. <button onClick={() => void query.refetch()}>Reintentar</button></p>}
        {storageError && <p role="alert">El navegador no pudo actualizar el guardado local del carrito.</p>}
        {error && <p className="catalog-alert" role="alert">{error}</p>}
        {view === 'catalog' && query.data && (selectedProduct ? (
          <ProductDetail key={selectedProduct.id} product={selectedProduct} onAdd={addToCart} headingRef={heading} />
        ) : (
          selectedCategory ? (
            <section className="catalog-products" aria-label="Productos">
              <div className="catalog-grid">
                {categoryProducts.map((product) => {
                  const prices = product.variants?.map(({ price }) => price).filter((price) => price > 0) ?? []
                  const price = prices.length ? Math.min(...prices) : product.sale_price
                  const image = productImages(product)[0]
                  return <article key={product.id} className="catalog-product">
                    <div className="catalog-media"><ProductImage key={image} url={image} name={product.name} /></div>
                    <div className="catalog-product-body">
                      <h3>{product.name}</h3>
                      <p>{product.available === false ? 'No disponible' : price > 0 ? (prices.length > 1 && new Set(prices).size > 1 ? 'Desde ' : '') + formatMoney(price) : 'A cotizar'}</p>
                      <button className="button primary" aria-label={'Ver producto: ' + product.name} onClick={() => { setProductId(product.id); setNotice(''); requestAnimationFrame(() => heading.current?.focus()) }}>
                        Ver producto <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                })}
              </div>
              {categoryProducts.length === 0 && <p>Todavía no hay productos publicados acá.</p>}
            </section>
          ) : (
            <section className="catalog-categories" aria-label="Categorías">
              <div className="catalog-grid">
                {categories.map((item) => (
                  <button key={item.id} className="catalog-category" onClick={() => { setCategory(item.id); navigate('catalog') }}>
                    <ProductImage key={item.image} url={item.image ?? undefined} name="" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
              {categories.length === 0 && <p>Todavía no hay categorías publicadas.</p>}
            </section>
          )
        ))}
        {notice && <p role="status" className="catalog-notice">{notice}</p>}
        {view === 'cart' && (
          <section className="catalog-box">
            {!cart.length && <p>Tu carrito está vacío.</p>}
            <ul className="catalog-cart-lines">
              {entries.map(({ line, product, name, price }) => (
                <li key={lineKey(line)}>
                  <div className="catalog-cart-product">
                    <div className="catalog-media"><ProductImage key={product && productImages(product)[0]} url={product && productImages(product)[0]} name="" /></div>
                    <div><strong>{name}</strong>{line.notes && <p>{line.notes}</p>}
                      <p>{price ? formatMoney(price) + ' por unidad' : 'Ya no se puede agregar al pedido'}</p>
                    </div>
                  </div>
                  <label className="catalog-units"><input aria-label={'Cantidad de ' + name} type="number" min={1} max={99} value={line.quantity} onChange={(event) => {
                    const quantity = event.target.valueAsNumber
                    if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 99) saveCart(cart.map((item) => item === line ? { ...item, quantity } : item))
                  }} /><span aria-hidden="true">u.</span></label>
                  <strong>{price ? formatMoney(price * line.quantity) : '—'}</strong>
                  <button className="catalog-secondary" type="button" onClick={() => saveCart(cart.filter((item) => item !== line))}>Quitar<span className="sr-only"> {name}</span></button>
                </li>
              ))}
            </ul>
            {cart.length > 0 && <div className="catalog-actions">
              <strong>Total {formatMoney(total)}</strong>
              <button className="button primary" disabled={!canCheckout} onClick={() => navigate('checkout')}>Completar pedido</button>
            </div>}
          </section>
        )}
        {view === 'checkout' && (
          <form className="catalog-box catalog-form" onSubmit={submit}>
            <div className="catalog-form-fields">
              <label>Nombre y apellido<input required autoComplete="name" maxLength={100} value={contact.name} disabled={busy} onChange={(event) => setContact({ ...contact, name: event.target.value })} /></label>
              <label>Teléfono / WhatsApp<input required type="tel" autoComplete="tel" maxLength={28} placeholder="Ej. 351 234 5678" value={contact.phone} disabled={busy} onChange={(event) => setContact({ ...contact, phone: event.target.value })} /></label>
            </div>
            <div className="catalog-form-fields">
              <label>Entrega preferida
                <span className="catalog-select">
                  <select value={contact.delivery} disabled={busy} onChange={(event) => setContact({ ...contact, delivery: event.target.value })}>
                    <option value="">A coordinar</option><option>Retiro</option><option>Envío</option>
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </span>
              </label>
              <label>Pago preferido
                <span className="catalog-select">
                  <select value={contact.payment} disabled={busy} onChange={(event) => setContact({ ...contact, payment: event.target.value })}>
                    <option value="">A coordinar</option><option>Transferencia</option><option>Efectivo</option>
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </span>
              </label>
            </div>
            <label>Observaciones (opcional)<textarea rows={3} maxLength={400} value={contact.notes} disabled={busy} onChange={(event) => setContact({ ...contact, notes: event.target.value })} /></label>
            <p>Coordinamos la entrega y el pago por WhatsApp.</p>
            <div className="catalog-actions">
              <strong>Total {formatMoney(total)}</strong>
              <button className="button primary" disabled={busy || !canCheckout}>{busy ? 'Guardando…' : 'Confirmar pedido'}</button>
            </div>
          </form>
        )}
        {view === 'done' && receipt && <div className="catalog-box catalog-form">
          <p>Tu pedido quedó pendiente de confirmación.</p>
          <small className="break-all">Referencia {receipt.id}</small>
          {receipt.url && <><p>Enviá el mensaje en WhatsApp para que podamos coordinar.</p><a className="button primary" href={receipt.url} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a></>}
          <button className="catalog-back" onClick={() => { setProductId(''); setCategory(''); navigate('catalog') }}>Volver a categorías</button>
        </div>}
      </main>
      <footer className="shell footer home-footer">
        <span>© NeonNova 3D</span>
        <Link to="/" hash="como-pedir">Cómo hacer un pedido</Link>
      </footer>
      {view === 'catalog' && unitCount > 0 && (
        <div className="catalog-cart-bar"><div className="shell catalog-actions">
          <button className="button primary" onClick={() => navigate('cart')}><ShoppingBag size={18} aria-hidden="true" /> <span>Ver mi pedido ({unitCount})</span></button>
          <strong>{formatMoney(total)}</strong>
        </div></div>
      )}
    </div>
  )
}

function ProductDetail({ product, onAdd, headingRef }: { product: CatalogProduct; onAdd: (line: CartLine) => void; headingRef: Ref<HTMLHeadingElement> }) {
  const [variantId, setVariantId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const [imageIndex, setImageIndex] = useState(0)
  const images = productImages(product)
  const price = productPrice(product, variantId)
  const variantPrices = product.variants?.map((variant) => variant.price).filter((value) => value > 0) ?? []
  const startingPrice = variantPrices.length ? Math.min(...variantPrices) : product.sale_price
  const hasPrice = startingPrice > 0
  return (
    <div className="catalog-detail">
      <div className="catalog-media catalog-main-photo"><ProductImage key={images[imageIndex]} url={images[imageIndex]} name={product.name} /></div>
      {images.length > 1 && <div className="catalog-thumbnails">
        {images.map((url, index) => <button key={index} type="button" aria-label={'Foto ' + (index + 1)} aria-pressed={imageIndex === index} onClick={() => setImageIndex(index)}><ProductImage url={url} name="" /></button>)}
      </div>}
      <div className="catalog-box catalog-form">
        <h1 ref={headingRef} tabIndex={-1}>{product.name}</h1>
        {product.available !== false && hasPrice && (
          <p className="catalog-detail-price">{price ? formatMoney(price) : 'Desde ' + formatMoney(startingPrice)}</p>
        )}
        {product.description && <p>{product.description}</p>}
        {product.available === false ? <strong>No disponible</strong> : !hasPrice ? (
          <>
            <strong>A cotizar</strong>
            {whatsappUrl ? <a className="button primary" href={whatsappUrl + '?text=' + encodeURIComponent('¡Hola! Quiero consultar por ' + product.name + '.')}>Consultar por WhatsApp</a>
              : <Link className="button primary" to="/" hash="contacto">Ver contacto</Link>}
          </>
        ) : (
          <form className="catalog-form" onSubmit={(event) => {
            event.preventDefault()
            if (price && Number.isInteger(quantity) && quantity >= 1 && quantity <= 99) onAdd({ productId: product.id, variantId, quantity, notes: notes.trim() })
          }}>
            <div className="catalog-form-fields">
              {!!product.variants?.length && <label>Presentación<select required value={variantId} onChange={(event) => setVariantId(event.target.value)}>
                <option value="">Elegí una presentación</option>
                {product.variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name} · {formatMoney(variant.price)}</option>)}
              </select></label>}
              <label>Cantidad<input required type="number" min={1} max={99} value={Number.isNaN(quantity) ? '' : quantity} onChange={(event) => setQuantity(event.target.valueAsNumber)} /></label>
            </div>
            <label>Observaciones del producto (opcional)<textarea rows={2} maxLength={150} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
            <button className="button primary" disabled={!price || !quantity}>Agregá al carrito</button>
          </form>
        )}
      </div>
    </div>
  )
}
