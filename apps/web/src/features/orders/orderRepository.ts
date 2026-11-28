import { useQuery } from '@tanstack/react-query'
import type { Order } from '@/types/domain'
import { demoMode } from '@/lib/demoMode'
import { supabase } from '@/lib/supabase'
import { readOrders, updateOrders } from './localOrders'

async function listOrders(): Promise<Order[]> {
  if (demoMode) return readOrders()
  const { data, error } = await supabase.from('nn_orders').select('data').order('data->>created_at', { ascending: false })
  if (error) throw error
  const remote = data.map((row) => row.data as Order)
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
    updateOrders((orders) => {
      const current = orders.find((order) => order.id === id)
      if (previous && current?.updated_at !== previous.updated_at) throw new Error('stale order')
      return next ? [next, ...orders.filter((order) => order.id !== id)] : orders.filter((order) => order.id !== id)
    })
    return
  }

  const table = supabase.from('nn_orders')
  if (!previous && next) {
    const { error } = await table.insert({ id, data: next })
    if (error) throw error
    return
  }
  const change = next ? table.update({ data: next }) : table.delete()
  const { data, error } = await change.eq('id', id).eq('data->>updated_at', previous?.updated_at).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new Error('stale order')
}
