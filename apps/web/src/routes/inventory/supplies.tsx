import { InventoryManager } from '@/features/inventory/InventoryManager'
import { railwayPanel } from '@/lib/panelApi'
import { createFileRoute } from '@tanstack/react-router'
import { PanelWelcome } from '@/components/layout/PanelWelcome'

export const Route = createFileRoute('/inventory/supplies')({
  component: () => railwayPanel ? <InventoryManager initialTab="supplies" /> : <PanelWelcome section="Insumos" />,
})
