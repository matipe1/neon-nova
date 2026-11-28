import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/inventory/supplies')({
  component: () => <PanelWelcome section="Insumos" />,
})
