import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Order, OrderStatus, Product, Filament, Supply } from '@/types/domain';
import { OrderTable } from './OrderTable';
import { OrderModal } from './modals/OrderModal';
import { demoMode } from '@/lib/demoMode';
import { editableStatuses, orderStatusLabels } from './orderStatus';
import { ordersStorageKey, readOrders, updateOrders } from './localOrders';

const mockProducts: Product[] = [
  {
    id: 'prod-1',
    name: 'Cartel LED Neón Batman 40x30',
    description: '',
    category_id: 'Carteles Neón',
    stock_quantity: 4,
    min_stock_alert: 2,
    unit_cost: 8500,
    sale_price: 25500,
    tags: ['neon'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'prod-2',
    name: 'Lámpara Minecraft Bloque LED',
    description: '',
    category_id: 'Lámparas 3D',
    stock_quantity: 1,
    min_stock_alert: 3,
    unit_cost: 3200,
    sale_price: 9800,
    tags: ['minecraft'],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const mockFilaments: Filament[] = [
  {
    id: 'fil-1',
    brand: 'Grilon3',
    type: 'PLA',
    color: 'Negro',
    cost_per_gram: 18,
    stock_grams: 850,
    min_stock_alert: 200,
    created_at: new Date().toISOString(),
  },
];

const mockSupplies: Supply[] = [
  {
    id: 'sup-1',
    name: 'Fuente 12V 5A',
    unit_cost: 4500,
    stock_quantity: 5,
    unit_of_measure: 'unit',
    min_stock_alert: 2,
    created_at: new Date().toISOString(),
  },
];

export const OrderManager = () => {
  const [orders, setOrders] = useState<Order[]>(() => {
    try { return readOrders(); } catch { return []; }
  });
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    function refreshOrders(event: StorageEvent) {
      if (event.key !== ordersStorageKey && event.key !== null) return;
      try { setOrders(readOrders()); } catch { setStorageError(true); }
    }
    window.addEventListener('storage', refreshOrders);
    return () => window.removeEventListener('storage', refreshOrders);
  }, []);

  function saveOrders(update: (previous: Order[]) => Order[]) {
    try {
      setOrders(updateOrders(update));
      setStorageError(false);
      return true;
    } catch {
      setStorageError(true);
      return false;
    }
  }
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('Todos');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  // Handlers CRUD
  const handleSaveOrder = (savedItem: Order) => {
    const saved = saveOrders((prev) => {
      const exists = prev.some((o) => o.id === savedItem.id);
      if (exists) {
        return prev.map((o) => (o.id === savedItem.id ? { ...savedItem, is_paid: o.is_paid } : o));
      }
      return [savedItem, ...prev];
    });
    if (saved && !editingOrder) {
      setSearchTerm('');
      setSelectedStatus('Todos');
    }
    return saved;
  };

  const handleDeleteOrder = (id: string) => {
    if (confirm('¿Estás seguro de eliminar esta venta / presupuesto?')) {
      saveOrders((prev) => prev.filter((o) => o.id !== id));
    }
  };

  const handleChangeStatus = (id: string, newStatus: OrderStatus) => {
    saveOrders((prev) =>
      prev.map((o) => o.id === id && editableStatuses(o.status).includes(newStatus)
        ? { ...o, status: newStatus, updated_at: new Date().toISOString() } : o)
    );
  };

  // Filtrado por buscador y estado
  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (o.customer_phone && o.customer_phone.includes(searchTerm)) ||
      o.items.some((i) => i.item_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = selectedStatus === 'Todos' || o.status === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  // KPIs de Ventas y Presupuestos
  const unconfirmedSales = orders
    .filter((order) => order.status === 'UNCONFIRMED')
    .reduce((total, order) => total + order.total_price, 0);
  const confirmedSales = orders
    .filter((order) => order.status === 'CONFIRMED' || order.status === 'COMPLETED')
    .reduce((total, order) => total + order.total_price, 0);

  function togglePaid(id: string) {
    saveOrders((previous) => previous.map((order) =>
      order.id === id ? { ...order, is_paid: !order.is_paid, updated_at: new Date().toISOString() } : order,
    ));
  }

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
            Pedidos y presupuestos
          </h1>
          <p style={{ color: '#a1a1aa', margin: 0, fontSize: '15px' }}>
            Los cambios se guardan en este navegador.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingOrder(null);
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
          Nuevo presupuesto
        </button>
      </div>

      {storageError && <p role="alert" className="mb-4 text-red-300">No se pudo acceder al guardado del navegador.</p>}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {[
          { label: 'Ventas sin confirmar', value: '$' + unconfirmedSales.toLocaleString('es-AR') },
          { label: 'Ventas confirmadas', value: '$' + confirmedSales.toLocaleString('es-AR') },
          { label: 'Cantidad total de pedidos', value: orders.length.toLocaleString('es-AR') },
        ].map(({ label, value }) => (
          <div style={kpiCardStyle} key={label}>
            <span style={kpiLabelStyle}>{label}</span>
            <strong className="text-2xl font-bold text-white tabular-nums">{value}</strong>
          </div>
        ))}
      </div>

      {/* Barra de Controles: Filtro de Estado y Buscador */}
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
        <label className="relative inline-flex">
          <span className="sr-only">Filtrar por estado</span>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-9 w-44 cursor-pointer appearance-none rounded-lg border border-zinc-800 bg-zinc-900 px-3 pr-9 text-sm text-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            <option value="Todos">Todos los estados</option>
            {Object.entries(orderStatusLabels).map(([status, label]) => (
              <option key={status} value={status}>{label}</option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-300" />
        </label>

        {/* Buscador Rápido por Nombre o Ítem */}
        <div style={{ position: 'relative', width: '280px' }}>
          <input
            type="text"
            placeholder="Buscar cliente, teléfono o ítem..."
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

      {/* Tabla de Pedidos */}
      <OrderTable
        orders={filteredOrders}
        onView={(ord) => {
          setEditingOrder(ord);
          setIsModalOpen(true);
        }}
        onDelete={handleDeleteOrder}
        onTogglePaid={togglePaid}
        onChangeStatus={handleChangeStatus}
      />

      {/* Modal de Alta / Edición de Pedido */}
      <OrderModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingOrder(null);
        }}
        onSave={handleSaveOrder}
        editingOrder={editingOrder}
        availableProducts={demoMode ? mockProducts : []}
        availableFilaments={demoMode ? mockFilaments : []}
        availableSupplies={demoMode ? mockSupplies : []}
      />
    </div>
  );
};

const kpiCardStyle: React.CSSProperties = {
  backgroundColor: '#18181b',
  borderRadius: '12px',
  padding: '16px 20px',
  border: '1px solid #27272a',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const kpiLabelStyle: React.CSSProperties = {
  fontSize: '12px',
  color: '#a1a1aa',
  fontWeight: 600,
};

export default OrderManager;
