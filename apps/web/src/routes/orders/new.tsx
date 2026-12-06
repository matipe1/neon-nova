import { demoMode } from '@/lib/demoMode'
import { RailwayNewOrder } from '@/features/orders/RailwayOrderActions'
import { createFileRoute } from '@tanstack/react-router'
import { OrderEditor } from '@/features/orders/OrderEditor'

export const Route = createFileRoute('/orders/new')({
  component: () => !demoMode && import.meta.env.VITE_GOOGLE_PANEL_AUTH === 'true' ? <RailwayNewOrder /> : <OrderEditor />,
})
