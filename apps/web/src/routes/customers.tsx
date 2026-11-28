import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/customers')({
  component: () => <PanelWelcome section="Clientes" />,
})
