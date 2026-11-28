import { useQuery } from '@tanstack/react-query'
import { demoMode } from '@/lib/demoMode'
import { supabase } from '@/lib/supabase'
import type { Product } from '@/types/domain'

export type Category = { id: string; name: string; image: string | null; published: boolean }
export type CatalogProduct = Pick<Product, 'id' | 'category_id' | 'name' | 'description' | 'images' | 'sale_price' | 'variants' | 'available'>
type Catalog = { categories: Category[]; products: CatalogProduct[] }
type Inventory = { categories: Category[]; products: Product[] }

const date = '2026-11-28T00:00:00Z'
const demoInventory: Inventory = {
  categories: [
    { id: 'vasos', name: 'Vasos', image: null, published: true },
    { id: 'hogar', name: 'Hogar', image: null, published: true },
  ],
  products: [
    { id: 'catalog-chop-boca', name: 'Chop de Boca · 700 cc', category_id: 'vasos', description: 'Vaso de aluminio con exterior impreso en 3D.', sale_price: 0, unit_cost: 0 },
    { id: 'prod-1', name: 'Cartel LED Neón Batman 40x30', category_id: 'hogar', description: 'Cartel acrílico con iluminación LED.', sale_price: 25500, unit_cost: 8500 },
    { id: 'prod-2', name: 'Lámpara Minecraft Bloque LED', category_id: 'hogar', description: 'Velador impreso en 3D.', sale_price: 9800, unit_cost: 3200 },
  ].map((product) => ({ ...product, published: true, available: true, stock_quantity: 0, min_stock_alert: 0, tags: [], created_at: date, updated_at: date })),
}

const demoKey = 'neonnova.demo.inventory.v1'
function readDemo(): Inventory {
  const stored = localStorage.getItem(demoKey)
  return stored ? JSON.parse(stored) : demoInventory
}

function writeDemo(inventory: Inventory) {
  localStorage.setItem(demoKey, JSON.stringify(inventory))
}

export async function listInventory(): Promise<Inventory> {
  if (demoMode) return readDemo()
  const [categories, products] = await Promise.all([
    supabase.from('nn_categories').select('*').order('name'),
    supabase.from('nn_products').select('id, category_id, published, data').order('id'),
  ])
  if (categories.error) throw categories.error
  if (products.error) throw products.error
  return {
    categories: categories.data,
    products: products.data.map(({ id, category_id, published, data }) => ({ ...data, id, category_id: category_id ?? '', published })),
  }
}

export async function listCatalog(): Promise<Catalog> {
  if (demoMode) {
    const inventory = readDemo()
    const categories = inventory.categories.filter((category) => category.published)
    return { categories, products: inventory.products.filter((product) => product.published && categories.some(({ id }) => id === product.category_id)) }
  }
  const { data, error } = await supabase.rpc('nn_catalog')
  if (error) throw error
  return data
}

export function useInventory() {
  return useQuery({ queryKey: ['inventory-products'], queryFn: listInventory })
}

export async function saveProduct({ id, category_id, published = false, ...data }: Product) {
  if (demoMode) {
    const inventory = readDemo()
    writeDemo({ ...inventory, products: [...inventory.products.filter((item) => item.id !== id), { ...data, id, category_id, published }] })
    return
  }
  const result = await supabase.from('nn_products').upsert({ id, category_id: category_id || null, published, data })
  if (result.error) throw result.error
}

export async function deleteProduct(id: string) {
  if (demoMode) {
    const inventory = readDemo()
    writeDemo({ ...inventory, products: inventory.products.filter((product) => product.id !== id) })
    return
  }
  const result = await supabase.from('nn_products').delete().eq('id', id)
  if (result.error) throw result.error
}

export async function saveCategory(category: Category) {
  if (demoMode) {
    const inventory = readDemo()
    if (inventory.categories.some(({ id, name }) => id !== category.id && name.toLowerCase() === category.name.toLowerCase())) throw new Error('duplicate category')
    writeDemo({ ...inventory, categories: [...inventory.categories.filter(({ id }) => id !== category.id), category] })
    return
  }
  const result = await supabase.from('nn_categories').upsert(category)
  if (result.error) throw result.error
}
