import { createFileRoute } from '@tanstack/react-router'
import { ProductEditor } from '@/features/products/ProductEditor'

export const Route = createFileRoute('/inventory/products/$productId')({
  component: EditProduct,
})

function EditProduct() {
  const { productId } = Route.useParams()
  return <ProductEditor productId={productId} />
}
