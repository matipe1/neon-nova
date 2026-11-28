import { createFileRoute } from '@tanstack/react-router'
import { ProductManager } from '@/features/products/ProductManager'

export const Route = createFileRoute('/inventory/products/')({
  component: ProductManager,
})
