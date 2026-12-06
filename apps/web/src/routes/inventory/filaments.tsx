import { InventoryManager } from '@/features/inventory/InventoryManager'
import { railwayPanel } from '@/lib/panelApi'
import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/inventory/filaments')({
  component: () => railwayPanel ? <InventoryManager initialTab="filaments" /> : <PanelWelcome section="Filamentos" />,
})
