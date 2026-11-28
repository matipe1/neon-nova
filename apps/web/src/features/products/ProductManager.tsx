import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useInventory, saveProduct, deleteProduct, saveCategory } from './catalogData';
import type { Category } from './catalogData';
import type { Product } from '@/types/domain';
import { ProductTable } from './ProductTable';
import { LowStockProductBanner } from './LowStockProductBanner';
import { ProductModal } from './modals/ProductModal';

export const ProductManager = () => {
  const query = useInventory();
  const client = useQueryClient();
  const { products = [], categories = [] } = query.data ?? {};
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  function handleDeleteProduct(id: string) {
    if (confirm('¿Eliminar este producto del catálogo?')) void persist(() => deleteProduct(id));
  }

  function handleAdjustStock(id: string, delta: number) {
    const product = products.find((item) => item.id === id);
    if (product) void persist(() => saveProduct({ ...product, stock_quantity: Math.max(0, product.stock_quantity + delta) }));
  }

  // Filtrado ultra-rápido por texto y categoría
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory =
      selectedCategory === 'Todos' || p.category_id === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const lowStockCount = products.filter((p) => p.stock_quantity <= p.min_stock_alert).length;

  return (
    <div
      style={{
        width: '100%',
        padding: '32px 40px',
        boxSizing: 'border-box',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        color: '#f4f4f5',
      }}
    >
      {/* Header Principal */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '32px', fontWeight: 900, margin: '0 0 8px 0', color: '#ffffff' }}>
            Productos
          </h1>
          <p style={{ color: '#a1a1aa', margin: 0, fontSize: '15px' }}>
            Administrá los productos y su publicación en el catálogo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProduct(null);
            setIsModalOpen(true);
          }}
          style={{
            backgroundColor: '#a855f7',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            padding: '12px 20px',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(168, 85, 247, 0.3)',
          }}
        >
          Nuevo producto
        </button>
      </div>

      {query.isPending && <p role="status">Cargando productos…</p>}
      {query.isError && <p role="alert">No se pudo cargar el inventario. <button onClick={() => void query.refetch()}>Reintentar</button></p>}
      {error && <p role="alert" className="mb-4 text-red-300">{error}</p>}
      <section className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Categorías</h2>
          <button className="rounded-lg border border-zinc-700 px-3 py-2" type="button" onClick={() => setCategory({ id: crypto.randomUUID(), name: '', image: null, published: true })}>Nueva categoría</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((item) => <button key={item.id} type="button" className="rounded-lg bg-zinc-800 px-3 py-2" onClick={() => setCategory(item)}>{item.name}{!item.published && ' · Oculta'}</button>)}
        </div>
        {category && <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={async (event) => {
          event.preventDefault();
          if (await persist(() => saveCategory({ ...category, name: category.name.trim() }))) setCategory(null);
        }}>
          <label>Nombre<input required maxLength={100} className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2" value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} /></label>
          <label>URL de la portada<input type="url" className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2" value={category.image ?? ''} onChange={(event) => setCategory({ ...category, image: event.target.value || null })} /></label>
          <label><input type="checkbox" checked={category.published} onChange={(event) => setCategory({ ...category, published: event.target.checked })} /> Mostrar en el catálogo</label>
          <div className="flex gap-3"><button type="button" onClick={() => setCategory(null)}>Cancelar</button><button disabled={busy} className="rounded-lg bg-violet-600 px-3 py-2">Guardar categoría</button></div>
        </form>}
      </section>

      {/* Banner de Stock Crítico en Estantería */}
      <LowStockProductBanner lowStockCount={lowStockCount} />

      {/* Barra de Controles: Filtro de Categorías y Buscador */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        {/* Selector de Categorías (Dropdown Select) */}
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            color: '#ffffff',
            fontSize: '13px',
            outline: 'none',
            cursor: 'pointer',
          }}
        >
          <option value="Todos">Todas las categorías</option>
          {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>

        {/* Buscador Rápido por Nombre o Tag */}
        <div style={{ position: 'relative', width: '280px' }}>
          <input
            type="text"
            placeholder="Buscar por nombre o tag..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '8px',
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              color: '#ffffff',
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {/* Tabla de Productos */}
      <ProductTable
        products={filteredProducts.map((product) => ({ ...product, category_id: categories.find(({ id }) => id === product.category_id)?.name ?? 'Sin categoría' }))}
        onEdit={(p) => {
          setEditingProduct(products.find(({ id }) => id === p.id) ?? null);
          setIsModalOpen(true);
        }}
        onDelete={handleDeleteProduct}
        onAdjustStock={handleAdjustStock}
      />

      {/* Modal de Detalle / Edición / Alta */}
      <ProductModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={(product) => persist(() => saveProduct(product))}
        categories={categories}
        editingProduct={editingProduct}
      />
    </div>
  );
};

export default ProductManager;
