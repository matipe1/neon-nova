import { createFileRoute } from '@tanstack/react-router'
import { StorefrontCatalog } from '../features/storefront/StorefrontCatalog'

export const Route = createFileRoute('/catalogo')({
  component: StorefrontCatalog,
})
