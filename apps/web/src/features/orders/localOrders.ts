import type { Order } from '@/types/domain'
import { demoMode } from '@/lib/demoMode'
import { demoOrders } from './demoOrders'

export const ordersStorageKey = demoMode ? 'neonnova.orders.demo.v1' : 'neonnova.orders.local.v1'

type StoredOrder = Omit<Order, 'status'> & { status: Order['status'] | 'PAID' }

export function readOrders(): Order[] {
  const stored = localStorage.getItem(ordersStorageKey)
  if (stored === null) return demoMode ? demoOrders : []
  const orders: unknown = JSON.parse(stored)
  if (!Array.isArray(orders)) throw new Error('Invalid local orders')
  return (orders as StoredOrder[]).map(({ status, ...order }) => {
    const normalized: Order = status === 'PAID' ? { ...order, status: 'CONFIRMED', is_paid: true } : { ...order, status }
    if (normalized.source !== 'CATALOG') return {
      ...normalized, internal_notes: normalized.internal_notes ?? normalized.customer_notes, customer_notes: undefined,
    }
    if ('delivery_preference' in normalized || 'payment_preference' in normalized) return normalized
    let notes = normalized.customer_notes ?? ''
    const delivery = notes.match(/^Entrega preferida: (Retiro|Envío)(?:\n|$)/)
    if (delivery) notes = notes.slice(delivery[0].length)
    const payment = notes.match(/^Pago preferido: (Transferencia|Efectivo)(?:\n|$)/)
    if (payment) notes = notes.slice(payment[0].length)
    return {
      ...normalized, customer_notes: notes, delivery_preference: delivery?.[1] ?? '', payment_preference: payment?.[1] ?? '',
    }
  })
}

export function updateOrders(update: (previous: Order[]) => Order[]): Order[] {
  const next = update(readOrders())
  localStorage.setItem(ordersStorageKey, JSON.stringify(next))
  return next
}
