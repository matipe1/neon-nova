import { hasPendingCost } from './orderCosts'
import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import BadgeStatus from '@/components/ui/BadgeStatus'
import type { Order, OrderStatus } from '@/types/domain'

const currency = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 })

interface Props {
  order: Order
  identity: { name: string; phone: string }
  onClose: () => void
  onStatusChange: (id: string, status: OrderStatus) => void
}

export function OrderDetails({ order, identity, onClose, onStatusChange }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const pendingCost = hasPendingCost(order.items) || order.total_cost == null
  const unconfirmed = order.status === 'UNCONFIRMED'
  const needsQuote = order.source === 'CATALOG' && order.total_price === 0

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="order-detail-heading"
      className="fixed inset-y-0 right-0 left-auto m-0 max-h-none h-dvh w-full max-w-[32rem] border-l border-zinc-800 bg-zinc-950 p-0 text-zinc-100 backdrop:bg-black/65"
    >
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-zinc-800 bg-zinc-950 px-5 py-4">
          <div className="min-w-0">
            <h2 id="order-detail-heading" className="text-xl font-bold">Detalle del pedido</h2>
            <p className="mt-1 text-sm text-zinc-400">{new Date(order.created_at).toLocaleDateString('es-AR')}{order.reference && ' · ' + order.reference}</p>
          </div>
          <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Cerrar detalle" className="grid size-9 shrink-0 place-items-center rounded-lg border border-zinc-700 hover:bg-zinc-800">
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-6 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="break-words text-lg font-semibold">{identity.name}</h3>
              {identity.name !== order.customer_name && <p className="text-sm text-zinc-400">Nombre ingresado: {order.customer_name}</p>}
              <p className="text-sm text-zinc-400">{identity.phone || 'Sin teléfono'}</p>
              {identity.phone !== order.customer_phone && order.customer_phone && <p className="text-sm text-zinc-400">Teléfono ingresado: {order.customer_phone}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <BadgeStatus status={order.status} size="sm" />
              {order.is_paid && <span className="rounded-md bg-emerald-950 px-2 py-1 text-xs font-medium text-emerald-300">Cobrado</span>}
            </div>
          </div>
          {order.source === 'CATALOG' && <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-zinc-400">Entrega preferida</dt><dd>{order.delivery_preference || 'A coordinar'}</dd></div>
            <div><dt className="text-zinc-400">Pago preferido</dt><dd>{order.payment_preference || 'A coordinar'}</dd></div>
          </dl>}
          {order.paid_at && <p className="text-sm text-zinc-400">Cobrado el {new Date(order.paid_at).toLocaleDateString('es-AR')}</p>}
          {[
            ['Observaciones del cliente', order.customer_notes],
            ['Notas internas', order.internal_notes],
          ].map(([label, notes]) => notes && <div key={label}>
            <h3 className="text-sm font-semibold">{label}</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-300">{notes}</p>
          </div>)}

          <div>
            <h3 className="mb-2 text-sm font-semibold">Ítems</h3>
            <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
              {order.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-medium">{item.item_name}</p>
                    {item.unit_cost == null && <p className="text-xs text-amber-300">Costo pendiente</p>}
                    {item.notes && <p className="break-words text-zinc-400">{item.notes}</p>}
                    <p className="text-zinc-400">
                      {item.quantity} u.{(!needsQuote || item.unit_sale_price > 0) && ' · ' + currency.format(item.unit_sale_price) + ' por unidad'}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {needsQuote && item.unit_sale_price === 0 ? 'A cotizar' : currency.format(item.quantity * item.unit_sale_price)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
            <div>
              <p className="font-medium">Total del pedido</p>
              {pendingCost ? <p className="mt-1 text-sm text-amber-300">Ganancia por calcular</p>
                : !needsQuote && <p className="mt-1 text-sm text-zinc-400">Ganancia estimada {currency.format(order.total_price - (order.total_cost ?? 0))}</p>}
            </div>
            <strong className="tabular-nums">{needsQuote ? 'A cotizar' : currency.format(order.total_price)}</strong>
          </div>
        </div>

        <footer className="sticky bottom-0 flex flex-wrap justify-between gap-3 border-t border-zinc-800 bg-zinc-950 px-5 py-4">
          <Link to="/orders/$orderId" params={{ orderId: order.id }} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold hover:bg-zinc-800">Editar pedido</Link>
          {unconfirmed && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onStatusChange(order.id, 'REJECTED')} className="rounded-lg border border-red-900 px-3 py-2 text-sm font-semibold text-red-300 hover:bg-red-950">Rechazar</button>
              <button type="button" onClick={() => onStatusChange(order.id, 'PENDING')} className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500">Aceptar pedido</button>
            </div>
          )}
        </footer>
      </div>
    </dialog>
  )
}
