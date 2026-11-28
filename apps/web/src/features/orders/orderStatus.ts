import type { OrderStatus } from '@/types/domain'

export const orderStatusLabels = {
  UNCONFIRMED: 'Sin confirmar',
  BUDGETED: 'Presupuestado',
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmado',
  COMPLETED: 'Finalizado',
  PAID: 'Cobrado',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
} satisfies Record<OrderStatus, string>

const staffStatuses = Object.keys(orderStatusLabels).filter(
  (status) => status !== 'UNCONFIRMED' && status !== 'REJECTED',
) as OrderStatus[]

export function editableStatuses(status: OrderStatus): OrderStatus[] {
  return status === 'UNCONFIRMED'
    ? ['UNCONFIRMED', 'PENDING', 'REJECTED']
    : status === 'REJECTED' ? ['REJECTED', ...staffStatuses] : staffStatuses
}
