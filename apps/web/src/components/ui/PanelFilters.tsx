import type { ComponentPropsWithoutRef } from 'react'
import { ChevronDown } from 'lucide-react'

const fieldClass = 'h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400'

export function PanelFilterSelect({ className = '', ...props }: ComponentPropsWithoutRef<'select'>) {
  return <span className="relative inline-flex max-w-full">
    <select {...props} className={fieldClass + ' max-w-full cursor-pointer appearance-none pr-9 ' + className} />
    <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-300" />
  </span>
}

export function PanelSearch(props: Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'className'>) {
  return <input {...props} type="search" className={fieldClass + ' w-full max-w-[280px]'} />
}
