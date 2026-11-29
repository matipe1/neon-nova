import { createFileRoute } from '@tanstack/react-router'
import { CustomerManager } from '@/features/customers/CustomerManager'

export const Route = createFileRoute('/customers')({ component: CustomerManager })
