import { createFileRoute } from '@tanstack/react-router'
import { OrderEditor } from '@/features/orders/OrderEditor'

export const Route = createFileRoute('/orders/new')({
  component: OrderEditor,
})
