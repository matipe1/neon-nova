import { createFileRoute } from '@tanstack/react-router'
import { OrderEditor } from '@/features/orders/OrderEditor'

export const Route = createFileRoute('/orders/$orderId')({
  component: EditOrder,
})

function EditOrder() {
  const { orderId } = Route.useParams()
  return <OrderEditor orderId={orderId} />
}
