import { demoMode } from '@/lib/demoMode'
import type { CartLine } from './checkout'

export const cartKey = demoMode ? 'neonnova.demo.cart.v1' : 'neonnova.cart.v1'

export function readCart(): CartLine[] {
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

export function countCartUnits(cart: CartLine[]) {
  return cart.reduce((sum, line) => sum + line.quantity, 0)
}
