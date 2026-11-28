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
  return (orders as StoredOrder[]).map(({ status, ...order }) =>
    status === 'PAID' ? { ...order, status: 'CONFIRMED', is_paid: true } : { ...order, status },
  )
}

export function updateOrders(update: (previous: Order[]) => Order[]): Order[] {
  const next = update(readOrders())
  localStorage.setItem(ordersStorageKey, JSON.stringify(next))
  return next
}
