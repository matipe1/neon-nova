import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { demoMode } from '@/lib/demoMode';
import { Link } from '@tanstack/react-router';
import type { Order, OrderStatus } from '@/types/domain';
import { OrderTable } from './OrderTable';
import { OrderDetails } from './OrderDetails';
import { editableStatuses, orderStatusLabels } from './orderStatus';
import { useOrders, writeOrder } from './orderRepository';

export const OrderManager = () => {
  const query = useOrders();
  const orders = query.data ?? [];
  const client = useQueryClient();
  const [storageError, setStorageError] = useState(false);

  async function saveOrder(previous: Order, next?: Order) {
    setStorageError(false);
    try {
      await writeOrder(previous, next && { ...next, updated_at: new Date().toISOString() });
    } catch {
      setStorageError(true);
    } finally {
      await client.invalidateQueries({ queryKey: ['orders'] });
    }
  }
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('Todos');

  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const detailOrder = orders.find((order) => order.id === detailOrderId);

  const handleDeleteOrder = (id: string) => {
    if (confirm('¿Estás seguro de eliminar esta venta / presupuesto?')) {
      const order = orders.find((item) => item.id === id);
      if (order) void saveOrder(order);
    }
  };

  const handleChangeStatus = (id: string, newStatus: OrderStatus) => {
    const order = orders.find((item) => item.id === id);
    if (order && editableStatuses(order.status).includes(newStatus)) void saveOrder(order, { ...order, status: newStatus });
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
    const order = orders.find((item) => item.id === id);
    if (order) void saveOrder(order, { ...order, is_paid: !order.is_paid });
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
            {demoMode ? 'Demo. Los cambios se guardan en este navegador.' : 'Revisá las solicitudes del catálogo y los presupuestos del panel.'}
          </p>
        </div>

        <Link to="/orders/new" className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
          Nuevo presupuesto
        </Link>
      </div>

      {query.isPending && <p role="status">Cargando pedidos…</p>}
      {query.isError && <p role="alert">No se pudieron cargar los pedidos. <button onClick={() => void query.refetch()}>Reintentar</button></p>}
      {storageError && <p role="alert" className="mb-4 text-red-300">El cambio no se guardó. Revisá el pedido e intentá de nuevo.</p>}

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
        onView={(order) => setDetailOrderId(order.id)}
        onDelete={handleDeleteOrder}
        onTogglePaid={togglePaid}
        onChangeStatus={handleChangeStatus}
      />

      {detailOrder && (
        <OrderDetails
          order={detailOrder}
          onClose={() => setDetailOrderId(null)}
          onStatusChange={handleChangeStatus}
        />
      )}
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
