import type { OrderItem } from '@/types/domain'

export function hasPendingCost(items: OrderItem[]): boolean {
  return items.some((item) => item.unit_cost == null)
}
