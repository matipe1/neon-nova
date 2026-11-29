import { createFileRoute } from '@tanstack/react-router'
import { ProductEditor } from '@/features/products/ProductEditor'

export const Route = createFileRoute('/inventory/products/$productId')({
  component: () => <ProductEditor productId={Route.useParams().productId} />,
})
