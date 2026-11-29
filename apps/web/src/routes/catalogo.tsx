import { createFileRoute } from '@tanstack/react-router'
import { StorefrontCatalog } from '../features/storefront/StorefrontCatalog'

export const Route = createFileRoute('/catalogo')({
  validateSearch: (search: Record<string, unknown>) => ({
    categoria: typeof search.categoria === 'string' ? search.categoria : undefined,
  }),
  component: CatalogPage,
})

function CatalogPage() {
  const { categoria } = Route.useSearch()
  return <StorefrontCatalog key={categoria ?? 'categories'} category={categoria} />
}
