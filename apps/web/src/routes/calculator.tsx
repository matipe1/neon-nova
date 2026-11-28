import { createFileRoute } from '@tanstack/react-router'
import { CostCalculator } from '@/features/calculator/CostCalculator'

export const Route = createFileRoute('/calculator')({
  component: CostCalculator,
})
