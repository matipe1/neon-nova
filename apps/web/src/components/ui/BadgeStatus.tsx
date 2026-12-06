import { ChevronDown } from 'lucide-react';
import type { OrderStatus } from '../../types/domain';
import { editableStatuses, orderStatusLabels } from '@/features/orders/orderStatus';

interface Props {
  status: OrderStatus;
  size?: 'sm' | 'md' | 'lg';
  options?: OrderStatus[];
  disabled?: boolean;
  onChange?: (newStatus: OrderStatus) => void;
}

interface StatusConfig {
  bgColor: string;
  textColor: string;
  borderColor: string;
}

const statusConfig = {
  UNCONFIRMED: { bgColor: 'rgba(63, 63, 70, 0.5)', textColor: '#d4d4d8', borderColor: '#71717a' },
  COMPLETED: { bgColor: 'rgba(13, 148, 136, 0.2)', textColor: '#5eead4', borderColor: '#0f766e' },
  REJECTED: { bgColor: 'rgba(239, 68, 68, 0.15)', textColor: '#f87171', borderColor: '#991b1b' },
  BUDGETED: {
    bgColor: 'rgba(59, 130, 246, 0.15)',
    textColor: '#60a5fa',
    borderColor: 'rgba(59, 130, 246, 0.3)',
  },
  PENDING: {
    bgColor: 'rgba(245, 158, 11, 0.15)',
    textColor: '#fbbf24',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  CONFIRMED: {
    bgColor: 'rgba(168, 85, 247, 0.15)',
    textColor: '#c4b5fd',
    borderColor: 'rgba(168, 85, 247, 0.3)',
  },
  CANCELLED: {
    bgColor: 'rgba(239, 68, 68, 0.15)',
    textColor: '#f87171',
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
} satisfies Record<OrderStatus, StatusConfig>;

export const BadgeStatus = ({ status, size = 'md', options, disabled, onChange }: Props) => {
  const config = statusConfig[status] || statusConfig.BUDGETED;

  const sizeStyles: Record<string, React.CSSProperties> = {
    sm: { padding: '4px 10px', fontSize: '12px' },
    md: { padding: '6px 14px', fontSize: '13px' },
    lg: { padding: '8px 18px', fontSize: '15px' },
  };

  const commonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    fontWeight: 700,
    borderRadius: '9999px',
    border: `1px solid ${config.borderColor}`,
    backgroundColor: config.bgColor,
    color: config.textColor,
    letterSpacing: '0.02em',
    transition: 'all 0.2s ease',
    ...sizeStyles[size],
  };

  if (onChange) {
    return (
      <span className="relative inline-flex w-36 shrink-0">
        <select
          aria-label="Cambiar estado del pedido"
          value={status}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as OrderStatus)}
          className="w-full cursor-pointer appearance-none pr-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          style={{ ...commonStyle, paddingRight: '28px' }}
        >
          {(options ?? editableStatuses(status)).map((option) => (
            <option key={option} value={option} style={{ backgroundColor: '#18181b', color: statusConfig[option].textColor }}>
              {orderStatusLabels[option]}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" style={{ color: config.textColor }} />
      </span>
    );
  }

  return (
    <span style={commonStyle}>
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: config.textColor,
          marginRight: '6px',
        }}
      />
      {orderStatusLabels[status]}
    </span>
  );
};

export default BadgeStatus;