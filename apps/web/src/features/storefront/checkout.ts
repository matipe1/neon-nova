import { storefrontEndpoint } from './storefrontApi'
import { demoMode } from '@/lib/demoMode'
import { supabase } from '@/lib/supabase'
import type { Order, OrderItem } from '@/types/domain'
import { updateOrders } from '@/features/orders/localOrders'
import { findDemoCustomerByPhone } from '@/features/customers/customerRepository'
import { listInventory, productUnitCost } from '@/features/products/catalogData'

export type CartLine = { productId: string; variantId: string; quantity: number; notes: string }
export type CheckoutLine = CartLine & { price: number; name: string }
export function checkoutLinePayload({ productId, variantId, quantity, notes, price }: CheckoutLine) {
  return { productId, variantId, quantity, notes, price }
}

type Receipt = { reference: string; total: number }

export const money = new Intl.NumberFormat('es-AR', {
  style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

export class CheckoutValidationError extends Error {
  readonly field?: string

  constructor(field?: string) {
    super('INVALID_CHECKOUT')
    this.field = field
  }
}

export async function createCatalogOrder(
  id: string, name: string, phone: string, notes: string, lines: CheckoutLine[], delivery: string, payment: string,
): Promise<Receipt> {
  if (!demoMode) {
    const payload = {
      request_id: id, customer: name, phone, notes, delivery, payment,
      lines: lines.map(checkoutLinePayload),
    }
    const endpoint = storefrontEndpoint('/api/checkout')
    if (endpoint) {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.code === 'INVALID_CHECKOUT') throw new CheckoutValidationError(result.field)
        throw new Error(result.code ?? 'CHECKOUT_FAILED')
      }
      if (typeof result.reference !== 'string' || !result.reference || !Number.isFinite(result.total)) {
        throw new Error('CHECKOUT_FAILED')
      }
      return result
    }
    const { data, error } = await supabase.rpc('nn_checkout_details', payload)
    if (error) throw new Error(error.message)
    return data
  }

  const { products, categories } = await listInventory()
  const items: OrderItem[] = lines.map((line) => {
    const product = products.find((item) => item.id === line.productId && !item.archived_at && item.published && item.available !== false)
    if (!product || !categories.some((category) => category.id === product.category_id && category.published)) throw new Error('CATALOG_CHANGED')
    const variant = product.variants?.find(({ id }) => id === line.variantId)
    const price = product.variants?.length
      ? variant?.price
      : line.variantId ? undefined : product.sale_price
    if (!price || price !== line.price) throw new Error('CATALOG_CHANGED')
    return {
      id: crypto.randomUUID(), order_id: id, product_id: product.id, variant_id: line.variantId,
      item_name: line.name, quantity: line.quantity, notes: line.notes,
      unit_cost: productUnitCost(product, variant), unit_sale_price: price,
    }
  })
  const now = new Date().toISOString()
  const order: Order = {
    id, source: 'CATALOG', status: 'UNCONFIRMED', is_paid: false,
    customer_id: findDemoCustomerByPhone(phone)?.id,
    reference: 'NN-' + id.slice(-8).toUpperCase(),
    delivery_preference: delivery, payment_preference: payment,
    customer_name: name, customer_phone: phone, customer_notes: notes, items,
    total_price: items.reduce((sum, item) => sum + item.unit_sale_price * item.quantity, 0),
    total_cost: items.some((item) => item.unit_cost == null) ? null : items.reduce((sum, item) => sum + (item.unit_cost ?? 0) * item.quantity, 0),
    created_at: now, updated_at: now,
  }
  const saved = updateOrders((orders) => orders.some((item) => item.id === id) ? orders : [order, ...orders])
  const receipt = saved.find((item) => item.id === id)!
  return { reference: receipt.reference ?? 'NN-' + id.slice(-8).toUpperCase(), total: receipt.total_price }
}
