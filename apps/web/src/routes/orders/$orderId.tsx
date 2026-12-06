import { createFileRoute } from '@tanstack/react-router'
import { demoMode } from '@/lib/demoMode'
import { RailwayOrderDetail } from '@/features/orders/RailwayOrders'
import { OrderEditor } from '@/features/orders/OrderEditor'

export const Route = createFileRoute('/orders/$orderId')({
  component: EditOrder,
})

function EditOrder() {
  const { orderId } = Route.useParams()
  if (!demoMode && import.meta.env.VITE_GOOGLE_PANEL_AUTH === 'true') return <RailwayOrderDetail orderId={orderId} />
  return <OrderEditor orderId={orderId} />
}
