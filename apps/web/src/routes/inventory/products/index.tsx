import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/inventory/products/')({
  component: () => <PanelWelcome section="Productos" />,
})
