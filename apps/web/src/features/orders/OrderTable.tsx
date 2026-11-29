import { hasPendingCost } from './orderCosts';
import { CircleCheck } from 'lucide-react';
import type { Order, OrderStatus } from '@/types/domain';
import { PanelTable, RecordAction, RecordIdentity, tableCellStyle as tdStyle, tableRowStyle, tableActionClass as actionClass } from '@/components/ui/PanelTable';
import BadgeStatus from '@/components/ui/BadgeStatus';

interface OrderTableProps {
  orders: Order[];
  identity: (order: Order) => { name: string; phone: string };
  onView: (order: Order) => void;
  onDelete: (id: string) => void;
  onTogglePaid: (id: string) => void;
  onChangeStatus: (id: string, newStatus: OrderStatus) => void;
}

export const OrderTable = ({
  orders,
  identity,
  onView,
  onDelete,
  onTogglePaid,
  onChangeStatus,
}: OrderTableProps) => {
  return (
    <PanelTable headings={['Cliente', 'Ítems del Pedido', 'Total', 'Estado', 'Fecha', 'Acciones']}
      empty={orders.length ? undefined : 'No hay ventas o presupuestos registrados.'}>
          {orders.map((item) => {
            const itemsSummary = item.items
              ? item.items.map((i) => `${i.quantity}x ${i.item_name}`).join(', ')
              : 'Sin ítems';
            const needsQuote = item.source === 'CATALOG' && item.total_price === 0;

            return (
              <tr
                key={item.id}
                style={tableRowStyle}
              >
                <td style={tdStyle}>
                  <RecordIdentity {...identity(item)} />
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
                  {hasPendingCost(item.items ?? []) && <span className="mt-1 block whitespace-nowrap text-xs font-medium text-amber-300">Costo pendiente</span>}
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
                    <RecordAction action="view" label="Ver detalle" onClick={() => onView(item)} />
                    <RecordAction action="remove" label="Eliminar" onClick={() => onDelete(item.id)} />
                  </div>
                </td>
              </tr>
            );
          })}
    </PanelTable>
  );
};

export default OrderTable;
