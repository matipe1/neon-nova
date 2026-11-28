import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Order } from '@/types/domain'

type Customer = { name: string; phone: string }
const normalizeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

export function savedCustomers(orders: Order[]): Customer[] {
  const namesWithPhone = new Set(orders.filter((order) => order.customer_phone.trim()).map((order) => normalizeName(order.customer_name)))
  const seen = new Set<string>()
  const customers: Customer[] = []

  for (const order of orders) {
    const name = order.customer_name.trim()
    const phone = order.customer_phone.trim()
    const normalized = normalizeName(name)
    const key = normalized + '|' + phone.replace(/\D/g, '')
    if (!normalized || seen.has(key) || (!phone && namesWithPhone.has(normalized))) continue

    seen.add(key)
    customers.push({ name, phone })
  }
  return customers
}

export function CustomerPicker({ customers, value, onChange, onSelect, inputClass }: {
  customers: Customer[]
  value: string
  onChange: (name: string) => void
  onSelect: (customer: Customer) => void
  inputClass: string
}) {
  const id = useId()
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const query = normalizeName(value)
  const suggestions = query
    ? customers.filter(({ name }) => normalizeName(name).includes(query)).slice(0, 6)
    : []
  const expanded = showSuggestions && suggestions.length > 0

  function select(customer: Customer) {
    onSelect(customer)
    setShowSuggestions(false)
    setActiveIndex(-1)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (expanded && event.key === 'Escape') {
      event.preventDefault()
      setShowSuggestions(false)
      setActiveIndex(-1)
      return
    }
    if (!suggestions.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const offset = event.key === 'ArrowDown' ? 1 : -1
      setShowSuggestions(true)
      setActiveIndex((current) => current < 0
        ? (offset === 1 ? 0 : suggestions.length - 1)
        : (current + offset + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter' && expanded && suggestions[activeIndex]) {
      event.preventDefault()
      select(suggestions[activeIndex])
    }
  }

  return (
    <div className="relative min-w-0 text-sm">
      <label htmlFor={id}>Nombre del cliente</label>
      <input
        id={id}
        name="customer"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? id + '-list' : undefined}
        aria-activedescendant={expanded && activeIndex >= 0 ? id + '-' + activeIndex : undefined}
        autoComplete="off"
        className={inputClass}
        required
        maxLength={100}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value)
          setShowSuggestions(true)
          setActiveIndex(-1)
        }}
        onBlur={() => { setShowSuggestions(false); setActiveIndex(-1) }}
        onKeyDown={handleKeyDown}
      />
      {expanded && (
        <ul id={id + '-list'} role="listbox" aria-label="Clientes existentes" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-900 p-1 shadow-lg">
          {suggestions.map((customer, index) => (
            <li
              key={customer.name + '|' + customer.phone}
              id={id + '-' + index}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(customer)}
              className="cursor-pointer rounded-md px-3 py-2 hover:bg-zinc-800 aria-selected:bg-violet-950"
            >
              <span className="block break-words font-medium text-zinc-100">{customer.name}</span>
              {customer.phone && <span className="block text-xs text-zinc-400">{customer.phone}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
