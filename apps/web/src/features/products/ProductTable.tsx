import { Minus, Plus } from 'lucide-react'
import { PanelTable, RecordAction, tableActionClass, tableCellStyle, tableRowStyle } from '@/components/ui/PanelTable'
import { productUnitCost } from './catalogData'
import type { Category } from './catalogData'
import type { Product } from '@/types/domain'

interface ProductTableProps {
  products: Product[]
  categories: Category[]
  busy: boolean
  empty: string
  onEdit: (product: Product) => void
  onArchive: (product: Product) => void
  onRestore: (product: Product) => void
  onAdjustStock: (id: string, delta: number) => void
}

const money = (value: number) => '$' + value.toLocaleString('es-AR')
const stockAction = tableActionClass + ' border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:opacity-40'

export function ProductTable({ products, categories, busy, empty, onEdit, onArchive, onRestore, onAdjustStock }: ProductTableProps) {
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  return <PanelTable headings={['Producto', 'Categoría', 'Stock interno', 'Costo de producción', 'Precio de venta', 'Catálogo', 'Acciones']}
    empty={products.length ? undefined : empty}>
    {products.map((product) => {
      const category = categoryById.get(product.category_id)
      const visible = !product.archived_at && product.published && category?.published
      const low = product.stock_quantity <= product.min_stock_alert
      const variantPrices = product.variants?.map((variant) => variant.price).filter((price) => price > 0) ?? []
      const price = variantPrices.length ? Math.min(...variantPrices) : product.sale_price
      const costs = product.variants?.length ? product.variants.map((variant) => productUnitCost(product, variant)) : [product.unit_cost]
      const knownCosts = costs.filter((cost): cost is number => cost != null)
      const costLabel = costs.length !== knownCosts.length ? 'Pendiente'
        : new Set(knownCosts).size > 1 ? 'Desde ' + money(Math.min(...knownCosts)) : money(knownCosts[0])
      const from = variantPrices.some((variantPrice) => variantPrice !== price)
      return <tr key={product.id} style={tableRowStyle}>
        <td style={tableCellStyle}><strong className="block min-w-32 text-[15px] text-white">{product.name}</strong></td>
        <td style={tableCellStyle}><span className="whitespace-nowrap rounded-md bg-zinc-800 px-2 py-1 text-xs font-medium text-zinc-200">{category?.name ?? 'Sin categoría'}</span></td>
        <td style={tableCellStyle}>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <strong className={low ? 'text-red-300 tabular-nums' : 'text-white tabular-nums'}>{product.stock_quantity} u.</strong>
            <button type="button" className={stockAction} aria-label={'Restar una unidad de ' + product.name} title="Restar una unidad"
              disabled={busy || !!product.archived_at || product.stock_quantity === 0} onClick={() => onAdjustStock(product.id, -1)}><Minus size={16} aria-hidden="true" /></button>
            <button type="button" className={stockAction} aria-label={'Sumar una unidad de ' + product.name} title="Sumar una unidad"
              disabled={busy || !!product.archived_at} onClick={() => onAdjustStock(product.id, 1)}><Plus size={16} aria-hidden="true" /></button>
          </div>
        </td>
        <td style={tableCellStyle}><span className="whitespace-nowrap text-zinc-400 tabular-nums">{costLabel}</span></td>
        <td style={tableCellStyle}>
          {price > 0
            ? <strong className="whitespace-nowrap text-[15px] text-green-400 tabular-nums">{from && 'Desde '}{money(price)}</strong>
            : <span className="whitespace-nowrap text-zinc-400">A cotizar</span>}
        </td>
        <td style={tableCellStyle}>
          <span className={'whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ' + (visible
            ? 'border-emerald-900 bg-emerald-950/60 text-emerald-300'
            : 'border-zinc-700 bg-zinc-900 text-zinc-300')}>
            {product.archived_at ? 'Archivado' : visible ? 'Publicado' : 'Oculto'}
          </span>
          {visible && product.available === false && <span className="mt-2 block whitespace-nowrap text-xs text-zinc-400">No acepta pedidos</span>}
        </td>
        <td style={tableCellStyle}><div className="flex justify-end gap-2">
          {product.archived_at
            ? <RecordAction action="restore" label="Restaurar producto" onClick={() => onRestore(product)} />
            : <>
              <RecordAction action="edit" label="Editar producto" onClick={() => onEdit(product)} />
              <RecordAction action="archive" label="Archivar producto" onClick={() => onArchive(product)} />
            </>}
        </div></td>
      </tr>
    })}
  </PanelTable>
}
