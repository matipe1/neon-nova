import { Link } from '@tanstack/react-router'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { PanelFilterSelect } from '@/components/ui/PanelFilters'
import { PanelTable, RecordIdentity, tableCellStyle, tableRowStyle } from '@/components/ui/PanelTable'
import BadgeStatus from '@/components/ui/BadgeStatus'
import type { OrderStatus } from '@/types/domain'
import { RailwayBudgetForm, RailwayOrderPayments, RailwayOrderStatusActions, type BudgetLine, type Payment } from './RailwayOrderActions'
import { orderStatusLabels } from './orderStatus'

interface OrderSummary {
  id: string
  reference: string
  source: string
  status: OrderStatus
  customer_name: string
  customer_phone: string
  created_at: string
  total_price: string
  items_summary?: string
}

interface OrderDetail extends OrderSummary {
  customer_notes: string | null
  delivery_preference: string | null
  payment_preference: string | null
  version: number
  internal_notes: string | null
  original_web_total?: string
  quoted_total?: string
  agreed_total?: string
  balance: string
  payments: Payment[]
  items: (BudgetLine & { position: number })[]
}

interface OrderPage {
  orders: OrderSummary[]
  next_cursor: string | null
}

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const date = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Cordoba' })

export async function getAdminOrderData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch('/api/admin/orders' + path, { signal })
  if (!response.ok) throw new Error('No se pudieron consultar los pedidos.')
  return response.json() as Promise<T>
}

export function RailwayOrderList() {
  const [status, setStatus] = useState('')
  const query = useInfiniteQuery({
    queryKey: ['railway-orders', status],
    initialPageParam: '',
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams()
      if (status) params.set('status', status)
      if (pageParam) params.set('cursor', pageParam)
      return getAdminOrderData<OrderPage>('?' + params, signal)
    },
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    retry: false,
  })
  const orders = query.data?.pages.flatMap((page) => page.orders) ?? []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Pedidos y presupuestos</h1>
        <Link className="rounded-lg bg-violet-700 px-4 py-2 text-white" to="/orders/new">Crear pedido</Link>
      </div>
      <PanelFilterSelect aria-label="Estado del pedido" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">Todos los estados</option>
        {Object.entries(orderStatusLabels).filter(([key]) => key !== 'PENDING').map(([key, label]) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </PanelFilterSelect>
      {query.isPending && <p role="status">Cargando pedidos…</p>}
      {query.isError && <p role="alert">No se pudieron consultar los pedidos. <button className="underline" onClick={() => void query.refetch()}>Reintentar</button></p>}
      {query.data && (
        <PanelTable headings={['Referencia', 'Cliente', 'Ítems', 'Total', 'Estado', 'Fecha']} empty={orders.length ? undefined : 'No hay pedidos para este filtro.'}>
          {orders.map((order) => (
            <tr key={order.id} style={tableRowStyle}>
              <td style={tableCellStyle}><Link className="underline" to="/orders/$orderId" params={{ orderId: order.id }}>{order.reference}</Link></td>
              <td style={tableCellStyle}><RecordIdentity name={order.customer_name} phone={order.customer_phone} /></td>
              <td style={tableCellStyle}>{order.items_summary || 'Sin ítems'}</td>
              <td style={tableCellStyle}>{money.format(Number(order.total_price))}</td>
              <td style={tableCellStyle}><BadgeStatus status={order.status} size="sm" /></td>
              <td style={tableCellStyle}>{date.format(new Date(order.created_at))}</td>
            </tr>
          ))}
        </PanelTable>
      )}
      {query.hasNextPage && (
        <button className="rounded-lg border border-zinc-600 px-4 py-2" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Cargando…' : 'Ver más pedidos'}
        </button>
      )}
    </div>
  )
}

export function RailwayOrderDetail({ orderId }: { orderId: string }) {
  const query = useQuery({
    queryKey: ['railway-orders', 'detail', orderId],
    queryFn: ({ signal }) => getAdminOrderData<OrderDetail>('/' + encodeURIComponent(orderId), signal),
    retry: false,
  })
  const order = query.data
  return (
    <div className="space-y-5">
      <Link className="underline" to="/orders">Volver a pedidos</Link>
      {query.isPending && <p role="status">Cargando pedido…</p>}
      {query.isError && <p role="alert">No se pudo consultar este pedido. <button className="underline" onClick={() => void query.refetch()}>Reintentar</button></p>}
      {order && (
        <>
          <h1 className="text-3xl font-bold">Pedido {order.reference}</h1>
          <BadgeStatus status={order.status} />
          <div><RecordIdentity name={order.customer_name} phone={order.customer_phone} /></div>
          {order.customer_notes && <p>{order.customer_notes}</p>}
          {order.delivery_preference && <p>Entrega · {order.delivery_preference}</p>}
          {order.payment_preference && <p>Preferencia de pago · {order.payment_preference}</p>}
          <PanelTable headings={['Ítem', 'Cantidad', 'Precio unitario']} empty={order.items.length ? undefined : 'Sin ítems.'}>
            {order.items.map((line) => (
              <tr key={line.position} style={tableRowStyle}>
                <td style={tableCellStyle}>{line.item_name}</td>
                <td style={tableCellStyle}>{line.quantity}</td>
                <td style={tableCellStyle}>{money.format(Number(line.unit_sale_price))}</td>
              </tr>
            ))}
          </PanelTable>
          <p className="font-semibold">Total · {money.format(Number(order.total_price))}</p>
          {order.original_web_total && <p>Total original web · {money.format(Number(order.original_web_total))}</p>}
          <RailwayOrderStatusActions order={order} />
          {(order.status === 'UNCONFIRMED' || order.status === 'BUDGETED') && (
            <details className="space-y-3">
              <summary className="cursor-pointer underline">Editar presupuesto</summary>
              <RailwayBudgetForm key={order.version} order={order} />
            </details>
          )}
          <RailwayOrderPayments order={order} />
        </>
      )}
    </div>
  )
}
