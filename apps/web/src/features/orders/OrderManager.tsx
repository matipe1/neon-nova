import { customerName, useCustomers } from '@/features/customers/customerRepository';
import { hasPendingCost } from './orderCosts';
import { PanelFilterSelect, PanelSearch } from '@/components/ui/PanelFilters';
import { ConfirmDialog } from '@/components/ui/PanelDialog';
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
  const customers = useCustomers();
  const customerById = new Map(customers.data?.map((customer) => [customer.id, customer]));
  function identity(order: Order) {
    const customer = order.customer_id ? customerById.get(order.customer_id) : undefined;
    return customer ? { name: customerName(customer), phone: customer.phone }
      : { name: order.customer_name, phone: order.customer_phone };
  }
  const orders = query.data ?? [];
  const client = useQueryClient();
  const [storageError, setStorageError] = useState(false);

  async function saveOrder(previous: Order, next?: Order) {
    setStorageError(false);
    try {
      await writeOrder(previous, next && { ...next, updated_at: new Date().toISOString() });
    } catch {
      setStorageError(true);
      return false;
    } finally {
      await Promise.all([client.invalidateQueries({ queryKey: ['orders'] }), client.invalidateQueries({ queryKey: ['customers'] })]);
    }
    return true;
  }
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyPendingCost, setOnlyPendingCost] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>('Todos');

  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const detailOrder = orders.find((order) => order.id === detailOrderId);

  const [confirmation, setConfirmation] = useState<{ id: string; action: 'delete' | 'paid' } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const confirmOrder = orders.find((item) => item.id === confirmation?.id);

  async function confirmAction() {
    if (!confirmOrder || !confirmation || confirmBusy) return;
    setConfirmBusy(true);
    const saved = await saveOrder(confirmOrder, confirmation.action === 'paid'
      ? { ...confirmOrder, is_paid: !confirmOrder.is_paid, paid_at: confirmOrder.is_paid ? undefined : new Date().toISOString() } : undefined);
    setConfirmBusy(false);
    if (saved) setConfirmation(null);
    else setConfirmError('No se pudo guardar el cambio.');
  }

  const handleChangeStatus = (id: string, newStatus: OrderStatus) => {
    const order = orders.find((item) => item.id === id);
    if (order && editableStatuses(order.status).includes(newStatus)) void saveOrder(order, { ...order, status: newStatus });
  };

  // Filtrado por buscador y estado
  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      identity(o).name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      identity(o).phone.includes(searchTerm) || o.customer_phone.includes(searchTerm) ||
      o.items.some((i) => i.item_name.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = selectedStatus === 'Todos' || o.status === selectedStatus;

    return matchesSearch && matchesStatus && (!onlyPendingCost || hasPendingCost(o.items));
  });

  // KPIs de Ventas y Presupuestos
  const unconfirmedSales = orders
    .filter((order) => order.status === 'UNCONFIRMED')
    .reduce((total, order) => total + order.total_price, 0);
  const confirmedSales = orders
    .filter((order) => order.status === 'CONFIRMED' || order.status === 'COMPLETED')
    .reduce((total, order) => total + order.total_price, 0);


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
        <PanelFilterSelect aria-label="Filtrar por estado" className="w-44" value={selectedStatus}
          onChange={(event) => setSelectedStatus(event.currentTarget.value)}>
          <option value="Todos">Todos los estados</option>
          {Object.entries(orderStatusLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
        </PanelFilterSelect>
        <label className="flex items-center gap-2 text-sm text-zinc-200">
          <input type="checkbox" className="size-4 accent-violet-600" checked={onlyPendingCost}
            onChange={(event) => setOnlyPendingCost(event.currentTarget.checked)} />
          Con costo pendiente
        </label>

        <PanelSearch aria-label="Buscar pedidos" placeholder="Buscar cliente, teléfono o ítem…"
          value={searchTerm} onChange={(event) => setSearchTerm(event.currentTarget.value)} />
      </div>

      {/* Tabla de Pedidos */}
      <OrderTable
        orders={filteredOrders}
        identity={identity}
        onView={(order) => setDetailOrderId(order.id)}
        onDelete={(id) => { setConfirmError(''); setConfirmation({ id, action: 'delete' }); }}
        onTogglePaid={(id) => { setConfirmError(''); setConfirmation({ id, action: 'paid' }); }}
        onChangeStatus={handleChangeStatus}
      />

      {confirmOrder && confirmation && <ConfirmDialog
        title={confirmation.action === 'delete' ? '¿Eliminar pedido?' : confirmOrder.is_paid ? '¿Quitar marca de cobrado?' : '¿Marcar como cobrado?'}
        description={identity(confirmOrder).name + ' · $' + confirmOrder.total_price.toLocaleString('es-AR')}
        label={confirmation.action === 'delete' ? 'Eliminar pedido' : confirmOrder.is_paid ? 'Quitar marca' : 'Marcar como cobrado'}
        danger={confirmation.action === 'delete'} busy={confirmBusy} error={confirmError}
        onClose={() => { if (!confirmBusy) setConfirmation(null); }} onConfirm={() => void confirmAction()}
      />}

      {detailOrder && (
        <OrderDetails
          order={detailOrder}
          identity={identity(detailOrder)}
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
