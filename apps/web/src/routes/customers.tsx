import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/customers')({
  component: CustomersPage,
})

function CustomersPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-100">Clientes</h1>
    </div>
  )
}
