import { useQuery } from '@tanstack/react-query'
import { panelRequest, panelWrite, railwayPanel } from '@/lib/panelApi'
import { demoMode } from '@/lib/demoMode'
import { supabase } from '@/lib/supabase'
import { readOrders, updateOrders } from '@/features/orders/localOrders'
import type { Order } from '@/types/domain'

export const customerTypes = { PARTICULAR: 'Particular', RESELLER: 'Revendedor' } as const
export type Customer = {
  id: string
  first_name: string
  last_name: string | null
  phone: string
  type: keyof typeof customerTypes
  age: number | null
  address: string | null
  notes: string | null
  alias: string | null
  created_at: string
  archived_at: string | null
}
export type CustomerFields = Omit<Customer, 'id' | 'created_at' | 'archived_at'>

export const customerName = (customer: Customer) => [customer.first_name, customer.last_name].filter(Boolean).join(' ')
export const phoneKey = (phone: string) => phone.replace(/\D/g, '').replace(/^(549|54)(\d{10})$/, '$2')
export const validPhone = (phone: string) => /^\+?[0-9 ().-]+$/.test(phone) && /^\d{7,15}$/.test(phoneKey(phone))
const demoKey = 'neonnova.customers.demo.v1'
const getDemoCustomers = (): Customer[] => JSON.parse(localStorage.getItem(demoKey) ?? '[]')

export function syncDemoCustomers(): Customer[] {
  const customers = getDemoCustomers()
  const orders = readOrders()
  const groups = new Map<string, Order[]>()
  for (const order of orders) {
    if (order.customer_id || !order.customer_name.trim() || !validPhone(order.customer_phone)) continue
    if (order.source === 'CATALOG' && !['PENDING', 'CONFIRMED', 'COMPLETED'].includes(order.status)) continue
    const key = phoneKey(order.customer_phone)
    const group = groups.get(key)
    if (group) group.push(order)
    else groups.set(key, [order])
  }

  const links = new Map<string, string>()
  const existing = new Map(customers.map((customer) => [phoneKey(customer.phone), customer]))
  const normalizedName = (name: string) => name.trim().toLocaleLowerCase('es-AR')
  for (const [key, group] of groups) {
    const [first] = group
    const name = normalizedName(first.customer_name)
    if (group.some((order) => normalizedName(order.customer_name) !== name)) continue
    let customer = existing.get(key)
    if (customer && normalizedName(customerName(customer)) !== name) continue
    if (!customer) {
      customer = {
        id: crypto.randomUUID(), first_name: first.customer_first_name || first.customer_name.trim(),
        last_name: first.customer_last_name || null, phone: first.customer_phone.trim(), type: 'PARTICULAR',
        age: null, address: null, notes: null, alias: null, archived_at: null,
        created_at: first.created_at,
      }
      customers.push(customer)
    }
    for (const order of group) links.set(order.id, customer.id)
  }

  if (links.size) {
    localStorage.setItem(demoKey, JSON.stringify(customers))
    updateOrders((current) => current.map((order) => {
      const customer_id = links.get(order.id)
      return !order.customer_id && customer_id ? { ...order, customer_id } : order
    }))
  }
  return customers
}

export function useCustomers() {
  return useQuery({
    queryKey: ['customers'],
    queryFn: async (): Promise<Customer[]> => {
      if (demoMode) return syncDemoCustomers()
      if (railwayPanel) return panelRequest<Customer[]>('/customers')
      const { data, error } = await supabase.from('nn_customers').select('*').order('first_name')
      if (error) throw error
      return data
    },
  })
}

export async function saveCustomer(fields: CustomerFields, id?: string) {
  if (demoMode) {
    const customers = getDemoCustomers()
    if (customers.some((item) => item.id !== id && phoneKey(item.phone) === phoneKey(fields.phone))) {
      throw { code: '23505' }
    }
    const existing = customers.find((item) => item.id === id)
    const customer = existing ? { ...existing, ...fields } : {
      ...fields, id: crypto.randomUUID(), created_at: new Date().toISOString(), archived_at: null,
    }
    localStorage.setItem(demoKey, JSON.stringify([...customers.filter((item) => item.id !== customer.id), customer]))
    return customer.id
  }
  if (railwayPanel) {
    const saved = await panelWrite<{ id: string }>(id ? '/customers/' + id : '/customers', id ? 'PUT' : 'POST', fields)
    return saved.id
  }
  const table = supabase.from('nn_customers')
  const result = await (id ? table.update(fields).eq('id', id) : table.insert(fields)).select('id').single()
  if (result.error) throw result.error
  return result.data.id as string
}

export function findDemoCustomerByPhone(phone: string) {
  const key = phoneKey(phone)
  return syncDemoCustomers().find((customer) => phoneKey(customer.phone) === key)
}

export async function linkDemoCustomer(name: string, phone: string, lastName?: string) {
  if (!validPhone(phone)) return
  const existing = getDemoCustomers().find((item) => phoneKey(item.phone) === phoneKey(phone))
  return existing?.id ?? saveCustomer({
    first_name: name, last_name: lastName || null, phone, type: 'PARTICULAR',
    age: null, address: null, notes: null, alias: null,
  })
}

export async function archiveCustomer(id: string) {
  const archived_at = new Date().toISOString()
  if (demoMode) {
    localStorage.setItem(demoKey, JSON.stringify(getDemoCustomers().map((item) => item.id === id ? { ...item, archived_at } : item)))
    return
  }
  if (railwayPanel) return panelWrite<void>('/customers/' + id + '/archive', 'PATCH')
  const { error } = await supabase.from('nn_customers').update({ archived_at }).eq('id', id).select('id').single()
  if (error) throw error
}
