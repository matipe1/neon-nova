import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/inventory/products/$productId')({
  component: () => <PanelWelcome section="Producto" />,
})
