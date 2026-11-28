import { CircleCheck, Eye, Trash2 } from 'lucide-react';
import type { Order, OrderStatus } from '@/types/domain';
import BadgeStatus from '@/components/ui/BadgeStatus';

interface OrderTableProps {
  orders: Order[];
  onView: (order: Order) => void;
  onDelete: (id: string) => void;
  onTogglePaid: (id: string) => void;
  onChangeStatus: (id: string, newStatus: OrderStatus) => void;
}

export const OrderTable = ({
  orders,
  onView,
  onDelete,
  onTogglePaid,
  onChangeStatus,
}: OrderTableProps) => {
  if (orders.length === 0) {
    return (
      <div
        style={{
          padding: '40px',
          textAlign: 'center',
          backgroundColor: '#18181b',
          borderRadius: '12px',
          border: '1px solid #27272a',
          color: '#a1a1aa',
        }}
      >
        No hay ventas o presupuestos registrados.
      </div>
    );
  }

  return (
    <div
      style={{
        overflowX: 'auto',
        backgroundColor: '#18181b',
        borderRadius: '12px',
        border: '1px solid #27272a',
      }}
    >
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          textAlign: 'left',
          fontSize: '14px',
        }}
      >
        <thead>
          <tr
            style={{
              borderBottom: '1px solid #27272a',
              backgroundColor: '#09090b',
              color: '#a1a1aa',
              fontSize: '12px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            <th style={thStyle}>Cliente</th>
            <th style={thStyle}>Ítems del Pedido</th>
            <th style={thStyle}>Total</th>
            <th style={thStyle}>Estado</th>
            <th style={thStyle}>Fecha</th>
            <th style={{ ...thStyle, textAlign: 'right' }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((item) => {
            const itemsSummary = item.items
              ? item.items.map((i) => `${i.quantity}x ${i.item_name}`).join(', ')
              : 'Sin ítems';
            const needsQuote = item.source === 'CATALOG' && item.total_price === 0;

            return (
              <tr
                key={item.id}
                style={{
                  borderBottom: '1px solid #27272a',
                  transition: 'background-color 0.15s ease',
                }}
              >
                <td style={tdStyle}>
                  <strong className="block text-[15px] text-white">{item.customer_name}</strong>
                  <span className="mt-0.5 block whitespace-nowrap text-sm text-zinc-400">
                    {item.customer_phone || 'Sin teléfono'}
                  </span>
                </td>
                <td style={tdStyle}>
                  <span
                    style={{
                      fontSize: '13px',
                      color: '#a1a1aa',
                      maxWidth: '220px',
                      display: 'block',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={itemsSummary}
                  >
                    {itemsSummary}
                  </span>
                </td>
                <td style={tdStyle}>
                  <span className={needsQuote ? 'whitespace-nowrap text-zinc-400' : 'whitespace-nowrap text-[15px] font-bold text-green-400 tabular-nums'}>
                    {needsQuote ? 'A cotizar' : '$' + item.total_price.toLocaleString('es-AR')}
                  </span>
                </td>
                <td style={tdStyle}>
                  <BadgeStatus
                    status={item.status}
                    size="sm"
                    onChange={(newStatus) => onChangeStatus(item.id, newStatus)}
                  />
                </td>
                <td style={tdStyle}>
                  <span style={{ fontSize: '12px', color: '#71717a' }}>
                    {new Date(item.created_at).toLocaleDateString('es-AR')}
                  </span>
                </td>
                <td style={{ ...tdStyle, textAlign: 'right' }}>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onTogglePaid(item.id)}
                      aria-label="Cobrado"
                      aria-pressed={item.is_paid === true}
                      title={item.is_paid ? 'Cobrado · quitar marca' : 'Marcar como cobrado'}
                      className={actionClass + ' border-zinc-700 text-zinc-300 hover:bg-zinc-800 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-950 aria-pressed:text-emerald-300'}
                    >
                      <CircleCheck size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onView(item)}
                      aria-label="Ver detalle"
                      title="Ver detalle"
                      className={actionClass + ' border-zinc-700 text-zinc-200 hover:bg-zinc-800'}
                    >
                      <Eye size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label="Eliminar"
                      title="Eliminar"
                      className={actionClass + ' border-red-900/70 text-red-300 hover:bg-red-950/60'}
                    >
                      <Trash2 size={17} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const thStyle: React.CSSProperties = {
  padding: '12px 16px',
  fontWeight: 600,
};

const tdStyle: React.CSSProperties = {
  padding: '14px 16px',
  color: '#e4e4e7',
};

const actionClass = 'grid size-9 shrink-0 place-items-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400';

export default OrderTable;
