import { useState } from 'react'
import type { FormEvent } from 'react'
import { updateOrders } from '@/features/orders/localOrders'
import { chopProduct } from '@/features/orders/orderProducts'
import type { Order } from '@/types/domain'

export function DemoCatalogRequest() {
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitted) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const quantity = Number(data.get('quantity'))
    if (!name || !Number.isSafeInteger(quantity) || quantity < 1) return
    const id = crypto.randomUUID()
    const date = new Date().toISOString()
    const order: Order = {
      id,
      source: 'CATALOG',
      customer_name: name,
      customer_phone: String(data.get('phone')).trim(),
      customer_notes: String(data.get('notes')).trim(),
      status: 'UNCONFIRMED',
      total_cost: 0,
      total_price: 0,
      created_at: date,
      updated_at: date,
      items: [{
        id: crypto.randomUUID(), order_id: id, product_id: chopProduct.id, item_name: chopProduct.itemName,
        quantity, unit_cost: 0, unit_sale_price: 0,
      }],
    }
    try {
      updateOrders((previous) => [order, ...previous])
      setSubmitted(true)
    } catch {
      setError(true)
    }
  }

  if (submitted) {
    return <p role="status">Solicitud guardada como «Sin confirmar». Podés revisarla en Pedidos.</p>
  }

  const input = 'mt-1 block w-full rounded-lg border border-zinc-400 bg-white px-3 py-2'
  return (
    <details className="mt-5 rounded-xl border border-zinc-300 p-4">
      <summary className="cursor-pointer font-semibold">Armar pedido de prueba</summary>
      <form onSubmit={submit} className="mt-4 grid gap-3">
        <label className="text-sm font-medium">Nombre <input className={input} name="name" required maxLength={100} /></label>
        <label className="text-sm font-medium">WhatsApp (opcional) <input className={input} name="phone" type="tel" maxLength={35} /></label>
        <label className="text-sm font-medium">Cantidad <input className={input} name="quantity" type="number" defaultValue={1} required min={1} max={999} step={1} /></label>
        <label className="text-sm font-medium">Detalles (opcional) <textarea className={input} name="notes" rows={2} maxLength={300} /></label>
        <button className="primary justify-self-start" type="submit">Guardar solicitud de prueba</button>
        {error && <p role="alert">No pudimos guardar la solicitud en este navegador.</p>}
      </form>
    </details>
  )
}
