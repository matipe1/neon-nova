import { RecordAction } from '@/components/ui/PanelTable';
import { ConfirmDialog, panelPrimary, panelSecondary } from '@/components/ui/PanelDialog';
import { PanelFilterSelect, PanelSearch } from '@/components/ui/PanelFilters';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useInventory, saveProduct, setProductArchived, saveCategory, deleteCategory } from './catalogData';
import type { Category } from './catalogData';
import type { Product } from '@/types/domain';
import { ProductTable } from './ProductTable';
import { LowStockProductBanner } from './LowStockProductBanner';
import { Link, useNavigate } from '@tanstack/react-router';

export const ProductManager = () => {
  const query = useInventory();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { products = [], categories = [] } = query.data ?? {};
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [category, setCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [error, setError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const savedCategory = categories.find(({ id }) => id === category?.id);
  const categoryField = 'mt-1.5 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400';

  async function persist(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
      await Promise.all([
        client.invalidateQueries({ queryKey: ['inventory-products'] }),
        client.invalidateQueries({ queryKey: ['public-catalog'] }),
      ]);
      return true;
    } catch {
      setError('No se pudo guardar. Revisá los datos y volvé a intentar.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleAdjustStock(id: string, delta: number) {
    const product = products.find((item) => item.id === id);
    if (product) void persist(() => saveProduct({ ...product, stock_quantity: Math.max(0, product.stock_quantity + delta) }, product));
  }

  // Filtrado ultra-rápido por texto y categoría
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory =
      selectedCategory === 'Todos' || p.category_id === selectedCategory;

    return matchesSearch && matchesCategory && Boolean(p.archived_at) === showArchived;
  });

  const lowStockCount = products.filter((p) => !p.archived_at && p.stock_quantity <= p.min_stock_alert).length;

  return (
    <div className="w-full px-4 py-8 text-zinc-100 sm:px-10">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-2 text-[32px] font-black text-white">Productos</h1>
          <p className="text-[15px] text-zinc-400">Administrá los productos y su publicación en el catálogo.</p>
        </div>
        <Link to="/inventory/products/new" className={panelPrimary}>Nuevo producto</Link>
      </div>

      {query.isPending && <p role="status">Cargando productos…</p>}
      {query.isError && <p role="alert">No se pudo cargar el inventario. <button onClick={() => void query.refetch()}>Reintentar</button></p>}
      {error && !archiveTarget && !categoryToDelete && <p role="alert" className="mb-4 text-red-300">{error}</p>}
      <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Categorías</h2>
          <button className={panelSecondary} type="button" onClick={() => setCategory({ id: crypto.randomUUID(), name: '', image: null, published: true })}>Nueva categoría</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((item) => (
            <button key={item.id} type="button" aria-pressed={category?.id === item.id}
              className={panelSecondary + ' aria-pressed:border-violet-500 aria-pressed:bg-violet-950 aria-pressed:text-violet-200 aria-pressed:hover:bg-violet-900'}
              onClick={() => { setError(''); setCategory(item); }}>
              {item.name}{!item.published && ' · Oculta'}
            </button>
          ))}
        </div>
        {category && <form className="mt-4 border-t border-zinc-800 pt-4" onSubmit={async (event) => {
          event.preventDefault();
          if (await persist(() => saveCategory({ ...category, name: category.name.trim() }))) setCategory(null);
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-zinc-200">Nombre
              <input required maxLength={100} className={categoryField} value={category.name}
                onChange={(event) => setCategory({ ...category, name: event.currentTarget.value })} />
            </label>
            <label className="text-sm font-medium text-zinc-200">URL de la portada
              <input type="url" className={categoryField} value={category.image ?? ''}
                onChange={(event) => setCategory({ ...category, image: event.currentTarget.value || null })} />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-zinc-200">
              <input type="checkbox" className="size-4 accent-violet-600" checked={category.published}
                onChange={(event) => setCategory({ ...category, published: event.currentTarget.checked })} />
              Mostrar en el catálogo
            </label>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {savedCategory && <div className="mr-1 border-r border-zinc-800 pr-3">
                <RecordAction action="remove" label="Eliminar categoría" disabled={busy}
                  onClick={() => { setError(''); setCategoryToDelete(savedCategory); }} />
              </div>}
              <button type="button" className={panelSecondary} onClick={() => setCategory(null)}>Cancelar</button>
              <button disabled={busy} className={panelPrimary}>Guardar cambios</button>
            </div>
          </div>
        </form>}
      </section>

      {/* Banner de Stock Crítico en Estantería */}
      {!showArchived && <LowStockProductBanner lowStockCount={lowStockCount} />}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <PanelFilterSelect aria-label="Filtrar por categoría" className="w-52" value={selectedCategory}
          onChange={(event) => setSelectedCategory(event.currentTarget.value)}>
          <option value="Todos">Todas las categorías</option>
          <option value="">Sin categoría</option>
          {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </PanelFilterSelect>
        <label className="flex items-center gap-2 text-sm text-zinc-200">
          <input type="checkbox" className="size-4 accent-violet-600" checked={showArchived}
            onChange={(event) => setShowArchived(event.currentTarget.checked)} />
          Ver archivados
        </label>
        <PanelSearch aria-label="Buscar productos" placeholder="Buscar por nombre o etiqueta…"
          value={searchTerm} onChange={(event) => setSearchTerm(event.currentTarget.value)} />
      </div>

      {query.isSuccess && <ProductTable products={filteredProducts} categories={categories}
        empty={showArchived ? 'No hay productos archivados para estos filtros.' : 'No hay productos activos para estos filtros.'}
        busy={busy} onEdit={(product) => void navigate({ to: '/inventory/products/$productId', params: { productId: product.id } })}
        onArchive={(product) => { setError(''); setArchiveTarget(product); }}
        onRestore={(product) => { if (!busy) void persist(() => setProductArchived(product, false)); }}
        onAdjustStock={handleAdjustStock} />}

      {categoryToDelete && <ConfirmDialog title={'¿Eliminar la categoría ' + categoryToDelete.name + '?'}
        description="Los productos se conservarán y quedarán sin categoría. Volverán a aparecer en el catálogo público cuando les asignes una categoría visible, si siguen marcados para publicar."
        label="Eliminar categoría" danger busy={busy} error={error}
        onClose={() => { if (!busy) { setCategoryToDelete(null); setError(''); } }}
        onConfirm={async () => {
          const id = categoryToDelete.id;
          if (await persist(() => deleteCategory(id))) {
            setCategoryToDelete(null);
            setCategory(null);
            setSelectedCategory((current) => current === id ? '' : current);
          }
        }} />}

      {archiveTarget && <ConfirmDialog title={'¿Archivar ' + archiveTarget.name + '?'}
        description="Se ocultará del catálogo y del listado activo. Su ficha y los pedidos asociados se conservarán."
        label="Archivar producto" danger busy={busy} error={error}
        onClose={() => { if (!busy) { setArchiveTarget(null); setError(''); } }}
        onConfirm={async () => { if (await persist(() => setProductArchived(archiveTarget, true))) setArchiveTarget(null); }} />}

    </div>
  );
};

export default ProductManager;
