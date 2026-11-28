import { createFileRoute } from '@tanstack/react-router'
import { StorefrontHome } from '../features/storefront/StorefrontHome'

export const Route = createFileRoute('/')({
  component: StorefrontHome,
})
