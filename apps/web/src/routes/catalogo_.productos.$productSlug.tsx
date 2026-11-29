import { createFileRoute } from '@tanstack/react-router'
import { StorefrontCatalog } from '../features/storefront/StorefrontCatalog'

export const Route = createFileRoute('/catalogo_/productos/$productSlug')({
  validateSearch: (search: Record<string, unknown>) => ({
    presentacion: typeof search.presentacion === 'string' ? search.presentacion : undefined,
  }),
  component: ProductPage,
})

function ProductPage() {
  const { productSlug } = Route.useParams()
  const { presentacion } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <StorefrontCatalog key={productSlug} productSlug={productSlug} presentation={presentacion}
    onPresentationChange={(value) => void navigate({ search: { presentacion: value }, replace: true, resetScroll: false })} />
}
