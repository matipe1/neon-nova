import { PanelSearch } from '@/components/ui/PanelFilters'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog, PanelDialog, panelPrimary, panelSecondary } from '@/components/ui/PanelDialog'
import { PanelTable, RecordAction, RecordIdentity, tableCellStyle, tableRowStyle } from '@/components/ui/PanelTable'
import { panelRequest, railwayPanel } from '@/lib/panelApi'
import { listOrders } from '@/features/orders/orderRepository'
import { orderStatusLabels } from '@/features/orders/orderStatus'
import { archiveCustomer, customerName, customerTypes, saveCustomer, useCustomers, validPhone } from './customerRepository'
import type { Customer, CustomerFields } from './customerRepository'
import type { Order } from '@/types/domain'

type CustomerOrder = Pick<Order, 'id' | 'customer_id' | 'status' | 'is_paid' | 'created_at' | 'total_price'> & { net_income?: number }

const money = (value: number) => '$' + value.toLocaleString('es-AR')
const fieldClass = 'mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 focus-visible:outline-2 focus-visible:outline-violet-400'

export function CustomerManager() {
  const customers = useCustomers()
  const orders = useQuery({
    queryKey: [railwayPanel ? 'railway-customer-history' : 'orders'],
    queryFn: (): Promise<CustomerOrder[]> => railwayPanel ? panelRequest('/customers/order-history') : listOrders(),
  })
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [archive, setArchive] = useState<Customer>()
  const [archiving, setArchiving] = useState(false)
  const [error, setError] = useState('')
  const ordersByCustomer = new Map<string, CustomerOrder[]>()
  for (const order of orders.data ?? []) {
    if (!order.customer_id) continue
    const group = ordersByCustomer.get(order.customer_id)
    if (group) group.push(order)
    else ordersByCustomer.set(order.customer_id, [order])
  }
  const selected = customers.data?.find((item) => item.id === open)
  const query = search.trim().toLocaleLowerCase('es-AR')
  const rows = (customers.data ?? []).filter((item) => !item.archived_at && (
    customerName(item).toLocaleLowerCase('es-AR').includes(query) || item.phone.includes(query)
    || item.alias?.toLocaleLowerCase('es-AR').includes(query)
  ))

  async function confirmArchive() {
    if (!archive || archiving) return
    setArchiving(true)
    setError('')
    try {
      await archiveCustomer(archive.id)
      await client.invalidateQueries({ queryKey: ['customers'] })
      setArchive(undefined)
    } catch {
      setError('No se pudo archivar el cliente.')
    } finally {
      setArchiving(false)
    }
  }

  return <div className="w-full px-4 py-8 text-zinc-100 sm:px-10">
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="mb-2 text-[32px] font-black text-white">Clientes</h1>
        <p className="text-[15px] text-zinc-400">Consultá las fichas y el historial de pedidos de tus clientes.</p>
      </div>
      <button type="button" className={panelPrimary} onClick={() => setOpen('new')}>Crear cliente</button>
    </div>
    <div className="mb-5 flex justify-end">
      <PanelSearch aria-label="Buscar cliente" placeholder="Buscar cliente, teléfono o alias…" value={search}
        onChange={(event) => setSearch(event.currentTarget.value)} />
    </div>
    {customers.isPending || orders.isPending ? <p role="status">Cargando clientes…</p>
      : customers.isError || orders.isError ? <p role="alert">No se pudieron cargar los clientes y sus pedidos.{' '}
        <button type="button" className="underline" onClick={() => { void customers.refetch(); void orders.refetch() }}>Reintentar</button>
      </p> : <PanelTable headings={['Nombre', 'Tipo', 'Cantidad de pedidos', 'Ingreso', 'Acciones']}
        empty={rows.length ? undefined : query ? 'No encontramos clientes con esa búsqueda.' : 'Todavía no hay clientes activos.'}>
        {rows.map((customer) => {
          const history = ordersByCustomer.get(customer.id) ?? []
          const income = history.reduce((total, order) => total + (order.net_income ?? (order.is_paid ? order.total_price : 0)), 0)
          return <tr key={customer.id} style={tableRowStyle}>
            <td style={tableCellStyle}><RecordIdentity name={customerName(customer)} phone={customer.phone} /></td>
            <td style={tableCellStyle}>{customerTypes[customer.type]}</td>
            <td style={tableCellStyle}>{history.length}</td>
            <td style={tableCellStyle}><strong className="whitespace-nowrap text-[15px] text-green-400 tabular-nums">{money(income)}</strong></td>
            <td style={tableCellStyle}><div className="flex justify-end gap-2">
              <RecordAction action="view" label="Ver detalle" onClick={() => setOpen(customer.id)} />
              <RecordAction action="remove" label="Archivar cliente" onClick={() => { setError(''); setArchive(customer) }} />
            </div></td>
          </tr>
        })}
      </PanelTable>}
    {(open === 'new' || selected) && <CustomerDetail key={open} customer={selected}
      orders={selected ? ordersByCustomer.get(selected.id) ?? [] : []} onClose={() => setOpen(null)} />}
    {archive && <ConfirmDialog title={'¿Archivar a ' + customerName(archive) + '?'}
      description="Sus pedidos e ingresos se conservarán." label="Archivar cliente" danger busy={archiving} error={error}
      onClose={() => { if (!archiving) setArchive(undefined) }} onConfirm={() => void confirmArchive()} />}
  </div>
}

const defaultFields: CustomerFields = {
  first_name: '', last_name: null, phone: '', type: 'PARTICULAR', age: null, address: null, notes: null, alias: null,
}

function CustomerDetail({ customer, orders, onClose }: { customer?: Customer; orders: CustomerOrder[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(!customer)
  const [dirty, setDirty] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function close() {
    if (saving) return
    if (dirty) setDiscard(true)
    else onClose()
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const read = (key: string) => String(data.get(key) ?? '').trim()
    const phone = read('phone')
    const first_name = read('first_name')
    if (!first_name || !validPhone(phone)) {
      setError('Ingresá un nombre y un teléfono válido.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveCustomer({
        first_name, phone, last_name: read('last_name') || null, type: read('type') === 'RESELLER' ? 'RESELLER' : 'PARTICULAR',
        age: read('age') ? Number(read('age')) : null, address: read('address') || null,
        notes: read('notes') || null, alias: read('alias') || null,
      }, customer?.id)
      await queryClient.invalidateQueries({ queryKey: ['customers'] })
      setDirty(false)
      if (customer) setEditing(false)
      else onClose()
    } catch (reason) {
      setError(typeof reason === 'object' && reason && 'code' in reason && reason.code === '23505'
        ? 'Ese teléfono ya está asociado a otro cliente, incluso si está archivado.' : 'No se pudo guardar el cliente.')
    } finally {
      setSaving(false)
    }
  }

  const fields = customer ?? defaultFields
  return <>
    <PanelDialog title={customer ? customerName(customer) : 'Crear cliente'} onClose={close}>
      {editing ? <form onSubmit={save} onChange={() => setDirty(true)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Nombre<input name="first_name" className={fieldClass} defaultValue={fields.first_name} maxLength={100} required /></label>
          <label>Apellido (opcional)<input name="last_name" className={fieldClass} defaultValue={fields.last_name ?? ''} maxLength={100} /></label>
          <label>Teléfono<input name="phone" className={fieldClass} type="tel" defaultValue={fields.phone} maxLength={35} required /></label>
          <label>Tipo<select name="type" className={fieldClass} defaultValue={fields.type}>
            {Object.entries(customerTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Alias<input name="alias" className={fieldClass} defaultValue={fields.alias ?? ''} maxLength={100} /></label>
          <label>Edad<input name="age" type="number" min={0} max={130} className={fieldClass} defaultValue={fields.age ?? ''} /></label>
        </div>
        <label className="block">Domicilio<input name="address" className={fieldClass} defaultValue={fields.address ?? ''} maxLength={250} /></label>
        <label className="block">Observaciones<textarea name="notes" className={fieldClass} defaultValue={fields.notes ?? ''} rows={3} maxLength={1000} /></label>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={panelSecondary} type="button" disabled={saving} onClick={() => {
            if (dirty) setDiscard(true)
            else if (customer) setEditing(false)
            else onClose()
          }}>Cancelar</button>
          <button className={panelPrimary} disabled={saving}>{saving ? 'Guardando…' : customer ? 'Guardar cambios' : 'Crear cliente'}</button>
        </div>
      </form> : customer && <>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          {[
            ['Teléfono', customer.phone], ['Tipo', customerTypes[customer.type]], ['Alias', customer.alias],
            ['Edad', customer.age], ['Domicilio', customer.address], ['Fecha de creación', new Date(customer.created_at).toLocaleDateString('es-AR')],
            ['Observaciones', customer.notes],
          ].map(([label, value]) => <div key={label} className="min-w-0 break-words"><dt className="text-zinc-400">{label}</dt><dd className="whitespace-pre-wrap">{value ?? '—'}</dd></div>)}
        </dl>
        <h3 className="mt-6 mb-2 font-semibold">Historial de pedidos</h3>
        {orders.length ? <ul className="divide-y divide-zinc-800 text-sm">
          {orders.map((order) => <li key={order.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>{new Date(order.created_at).toLocaleDateString('es-AR')} · {orderStatusLabels[order.status]}{order.is_paid && ' · Cobrado'}</span>
            <strong>{money(order.total_price)}</strong>
          </li>)}
        </ul> : <p className="text-sm text-zinc-400">Este cliente todavía no tiene pedidos asociados.</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={panelSecondary} onClick={onClose}>Cerrar</button>
          <button type="button" className={panelPrimary} onClick={() => { setError(''); setEditing(true) }}>Editar</button>
        </div>
      </>}
    </PanelDialog>
    {discard && <ConfirmDialog title="¿Descartar los cambios?" label="Descartar cambios" danger
      onClose={() => setDiscard(false)} onConfirm={() => {
        setDiscard(false)
        setDirty(false)
        if (customer) setEditing(false)
        else onClose()
      }} />}
  </>
}
