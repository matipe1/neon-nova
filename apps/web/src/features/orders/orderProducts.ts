import { demoMode } from '@/lib/demoMode'

export const chopProduct = {
  id: 'catalog-chop-boca',
  name: 'Chop de Boca',
  itemName: 'Chop de Boca · 700 cc',
  description: '700 cc, vaso de aluminio y exterior impreso en 3D con escudo en relieve.',
}

export const orderProducts = [
  { id: chopProduct.id, name: chopProduct.itemName, unitCost: 0, unitPrice: 0 },
  ...(demoMode ? [
    { id: 'prod-1', name: 'Cartel LED Neón Batman 40x30', unitCost: 8500, unitPrice: 25500 },
    { id: 'prod-2', name: 'Lámpara Minecraft Bloque LED', unitCost: 3200, unitPrice: 9800 },
  ] : []),
]
