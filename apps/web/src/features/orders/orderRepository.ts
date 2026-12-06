import { useQuery } from '@tanstack/react-query'
import type { Order } from '@/types/domain'
import { demoMode } from '@/lib/demoMode'
import { supabase } from '@/lib/supabase'
import { linkDemoCustomer, syncDemoCustomers } from '@/features/customers/customerRepository'
import { readOrders, updateOrders } from './localOrders'

export async function listOrders(): Promise<Order[]> {
  if (demoMode) {
    syncDemoCustomers()
    return readOrders()
  }
  const { data, error } = await supabase.from('nn_orders').select('data, customer_id, reference, submitted_name, submitted_phone, customer_notes, internal_notes, delivery_preference, payment_preference, source, status, is_paid, paid_at, created_at, updated_at, total_price, total_cost, nn_order_items(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  const remote = data.map(({ data: document, submitted_name, submitted_phone, nn_order_items, ...row }): Order => ({
    ...document as Order,
    ...row,
    customer_id: row.customer_id ?? undefined,
    customer_name: submitted_name ?? '',
    customer_phone: submitted_phone ?? '',
    items: nn_order_items.sort((left, right) => left.position - right.position),
  }))
  const remoteIds = new Set(remote.map(({ id }) => id))
  let local: Order[] = []
  try { local = readOrders().filter(({ id }) => !remoteIds.has(id)) } catch { /* Legacy storage can be unavailable. */ }
  return [...remote, ...local]
}

export function useOrders() {
  return useQuery({ queryKey: ['orders'], queryFn: listOrders })
}

export async function writeOrder(previous: Order | undefined, next: Order | undefined) {
  const id = previous?.id ?? next?.id
  if (!id) return
  let legacy = false
  if (!demoMode && previous) {
    try { legacy = readOrders().some((order) => order.id === id && order.updated_at === previous.updated_at) } catch { /* Server orders remain editable. */ }
  }
  if (demoMode || legacy) {
    const link = demoMode && next && !next.customer_id && ((!previous && next.source === 'PANEL')
      || (previous?.source === 'CATALOG' && ['UNCONFIRMED', 'REJECTED'].includes(previous.status)
        && ['PENDING', 'CONFIRMED', 'COMPLETED'].includes(next.status)))
    const customerId = link && next ? await linkDemoCustomer(next.customer_first_name ?? next.customer_name, next.customer_phone, next.customer_last_name) : next?.customer_id
    updateOrders((orders) => {
      const current = orders.find((order) => order.id === id)
      if (previous && current?.updated_at !== previous.updated_at) throw new Error('stale order')
      return next ? [{ ...next, customer_id: customerId }, ...orders.filter((order) => order.id !== id)] : orders.filter((order) => order.id !== id)
    })
    return
  }

  const table = supabase.from('nn_orders')
  if (!previous && next) {
    const { error } = await table.insert({ id, data: next, customer_id: next.customer_id })
    if (error) throw error
    return
  }
  const change = next ? table.update({ data: next, customer_id: next.customer_id ?? null }) : table.delete()
  const { data, error } = await change.eq('id', id).eq('data->>updated_at', previous?.updated_at).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('stale order')
}
