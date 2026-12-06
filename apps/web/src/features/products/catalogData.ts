import { useQuery } from '@tanstack/react-query'
import { storefrontEndpoint } from '@/features/storefront/storefrontApi'
import { demoMode } from '@/lib/demoMode'
import { panelRequest, panelWrite, railwayPanel } from '@/lib/panelApi'
import { supabase } from '@/lib/supabase'
import type { Product, ProductVariant } from '@/types/domain'

export type Category = { id: string; name: string; image: string | null; published: boolean }
export type CatalogProduct = Pick<Product, 'id' | 'slug' | 'category_id' | 'name' | 'description' | 'images' | 'sale_price' | 'available'> & { variants?: Pick<ProductVariant, 'id' | 'name' | 'price'>[] }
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
function productSlug(name: string) {
  return name.toLowerCase().replace(/[áàäâãéèëêíìïîóòöôõúùüûñç]/g,
    (letter) => 'aaaaaeeeeiiiiooooouuuunc'['áàäâãéèëêíìïîóòöôõúùüûñç'.indexOf(letter)])
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function readDemo(): Inventory {
  const stored = localStorage.getItem(demoKey)
  const inventory: Inventory = stored ? JSON.parse(stored) : demoInventory
  const occupied = new Set(inventory.products.flatMap(({ slug }) => slug ? [slug] : []))
  let changed = false
  const products = inventory.products.map((product) => {
    if (product.slug) return product
    const base = product.id === 'catalog-chop-boca' ? 'chop-de-boca' : productSlug(product.name) || 'producto'
    const slug = occupied.has(base) ? base + '--' + product.id : base
    occupied.add(slug)
    changed = true
    return { ...product, slug }
  })
  const result = { ...inventory, products }
  if (changed) {
    try { writeDemo(result) } catch { /* The catalog can still be read. */ }
  }
  return result
}

function writeDemo(inventory: Inventory) {
  localStorage.setItem(demoKey, JSON.stringify(inventory))
}

export function productUnitCost(product: Product, variant?: ProductVariant) {
  return variant?.unit_cost === undefined ? product.unit_cost : variant.unit_cost
}

export async function listInventory(): Promise<Inventory> {
  if (demoMode) return readDemo()
  if (railwayPanel) return panelRequest<Inventory>('/catalog')
  const [categories, products] = await Promise.all([
    supabase.from('nn_categories').select('*').order('name'),
    supabase.from('nn_products').select('id, slug, category_id, published, data').order('id'),
  ])
  if (categories.error) throw categories.error
  if (products.error) throw products.error
  return {
    categories: categories.data,
    products: products.data.map(({ id, slug, category_id, published, data }) => ({ ...data, id, slug, category_id: category_id ?? '', published })),
  }
}

export async function listCatalog(): Promise<Catalog> {
  if (demoMode) {
    const inventory = readDemo()
    const categories = inventory.categories.filter((category) => category.published)
    return { categories, products: inventory.products.filter((product) => !product.archived_at && product.published && categories.some(({ id }) => id === product.category_id)).map(({ id, slug, category_id, name, description, images, sale_price, available, variants }) => ({
      id, slug, category_id, name, description, images, sale_price, available,
      variants: variants?.map(({ id, name, price }) => ({ id, name, price })),
    })) }
  }
  const endpoint = storefrontEndpoint('/api/catalog')
  if (endpoint) {
    const response = await fetch(endpoint)
    if (!response.ok) throw new Error('CATALOG_UNAVAILABLE')
    const catalog: Catalog = await response.json()
    return {
      ...catalog,
      products: catalog.products.flatMap((product) => {
        if (!product.variants?.length) return product.sale_price > 0 ? [product] : []
        const variants = product.variants.filter(({ price }) => price > 0)
        return variants.length ? [{ ...product, variants }] : []
      }),
    }
  }
  const { data, error } = await supabase.rpc('nn_catalog')
  if (error) throw error
  return data
}

export function useInventory() {
  return useQuery({ queryKey: ['inventory-products'], queryFn: listInventory })
}

export async function saveProduct(product: Product, previous?: Product) {
  const { id, slug, category_id, published = false, ...fields } = product
  const data = { ...fields, updated_at: new Date().toISOString() }
  const row = { id, category_id: category_id || null, published: published && !data.archived_at, data }
  if (demoMode) {
    const inventory = readDemo()
    const current = inventory.products.find((item) => item.id === id)
    if (previous && current?.updated_at !== previous.updated_at) throw new Error('stale product')
    const nameKey = productSlug(product.name)
    if (!nameKey) throw new Error('NN_INVALID_PRODUCT_NAME')
    if ((!current || productSlug(current.name) !== nameKey) && inventory.products.some((item) =>
      item.id !== id && (item.slug === nameKey || productSlug(item.name) === nameKey))) {
      throw new Error('NN_DUPLICATE_PRODUCT_NAME')
    }
    writeDemo({ ...inventory, products: [...inventory.products.filter((item) => item.id !== id),
      { ...data, id, slug: current?.slug ?? slug ?? nameKey, category_id, published: row.published }] })
    return
  }
  if (railwayPanel) {
    const stock = [
      { variant_id: '', available: product.stock_quantity, expected: previous?.stock_quantity ?? 0 },
      ...(product.variants ?? []).map((variant) => ({
        variant_id: variant.id, available: variant.stock_quantity ?? 0,
        expected: previous?.variants?.find(({ id }) => id === variant.id)?.stock_quantity ?? 0,
      })),
    ].filter(({ available, expected }) => available !== expected)
    return panelWrite<void>('/catalog/products/' + encodeURIComponent(id), 'PUT', {
      ...row, expected_at: previous?.updated_at ?? null, create: !previous, stock,
    })
  }
  const table = supabase.from('nn_products')
  const result = previous
    ? await table.update(row).eq('id', id).eq('data->>updated_at', previous.updated_at).select('id').single()
    : await table.insert(row)
  if (result.error) throw result.error
}

export function setProductArchived(product: Product, archived: boolean) {
  return saveProduct({ ...product, published: false, archived_at: archived ? new Date().toISOString() : null }, product)
}

export async function saveCategory(category: Category) {
  if (demoMode) {
    const inventory = readDemo()
    if (inventory.categories.some(({ id, name }) => id !== category.id && name.toLowerCase() === category.name.toLowerCase())) throw new Error('duplicate category')
    writeDemo({ ...inventory, categories: [...inventory.categories.filter(({ id }) => id !== category.id), category] })
    return
  }
  if (railwayPanel) return panelWrite<void>('/catalog/categories/' + encodeURIComponent(category.id), 'PUT', category)
  const result = await supabase.from('nn_categories').upsert(category)
  if (result.error) throw result.error
}

export async function deleteCategory(id: string) {
  if (demoMode) {
    const inventory = readDemo()
    writeDemo({
      categories: inventory.categories.filter((category) => category.id !== id),
      products: inventory.products.map((product) => product.category_id === id
        ? { ...product, category_id: '', updated_at: new Date().toISOString() }
        : product),
    })
    return
  }

  if (railwayPanel) return panelWrite<void>('/catalog/categories/' + encodeURIComponent(id), 'DELETE')
  const { error } = await supabase.from('nn_categories').delete().eq('id', id).select('id').single()
  if (error) throw error
}
