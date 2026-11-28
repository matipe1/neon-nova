import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/panel')({
  component: () => <PanelWelcome section="Home" />,
})
