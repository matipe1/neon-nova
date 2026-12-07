import { createFileRoute } from '@tanstack/react-router'
import { StorefrontCatalog } from '../features/storefront/StorefrontCatalog'

export const Route = createFileRoute('/catalogo')({
  validateSearch: (search: Record<string, unknown>) => ({
    pedido: search.pedido === true ? true : undefined,
    categoria: typeof search.categoria === 'string' ? search.categoria : undefined,
  }),
  component: CatalogPage,
})

function CatalogPage() {
  const { categoria, pedido } = Route.useSearch()
  return <StorefrontCatalog key={pedido ? 'cart' : categoria ?? 'categories'} category={categoria} openCart={pedido} />
}
