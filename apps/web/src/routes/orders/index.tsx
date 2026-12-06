import { createFileRoute } from '@tanstack/react-router'
import { demoMode } from '@/lib/demoMode'
import { RailwayOrderList } from '@/features/orders/RailwayOrders'
import { OrderManager } from '@/features/orders/OrderManager'

export const Route = createFileRoute('/orders/')({
  component: () => !demoMode && import.meta.env.VITE_GOOGLE_PANEL_AUTH === 'true'
    ? <RailwayOrderList /> : <OrderManager />,
})
