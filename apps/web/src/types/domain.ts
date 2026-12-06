export type OrderStatus = 'UNCONFIRMED' | 'COMPLETED' | 'REJECTED' | 'BUDGETED' | 'PENDING' | 'CONFIRMED' | 'CANCELLED';

export interface PrintComponent {
  id?: string;
  name: string;
  filament_id: string;
  grams_required: number;
  print_time_hours: number;
}

export interface SupplyComponent {
  supply_id: string;
  quantity_required: number;
}

export type Fulfillment = 'MADE_TO_ORDER' | 'STOCK_ONLY'

export interface ProductVariant {
  fulfillment?: Fulfillment
  stock_quantity?: number
  unit_cost?: number | null;
  id: string;
  name: string;
  price: number;
}

export interface Product {
  fulfillment?: Fulfillment
  slug?: string
  archived_at?: string | null;
  published?: boolean;
  available?: boolean;
  variants?: ProductVariant[];
  id: string;
  name: string;
  description: string;
  category_id: string;
  stock_quantity: number;
  min_stock_alert: number;
  unit_cost: number | null;
  sale_price: number;
  tags: string[];
  images?: string[];
  components?: PrintComponent[];
  supplies?: SupplyComponent[];
  created_at: string;
  updated_at: string;
}

export interface Supply {
  updated_at?: string
  id: string;
  name: string;
  unit_cost: number;
  stock_quantity: number;
  unit_of_measure: 'unit' | 'ml' | 'grams';
  min_stock_alert: number;
  created_at: string;
}

export interface Filament {
  updated_at?: string
  id: string;
  brand: string;
  type: string;
  color: string;
  cost_per_gram: number;
  stock_grams: number;
  min_stock_alert: number;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id?: string;
  item_name: string;
  variant_id?: string;
  notes?: string;
  quantity: number;
  unit_cost: number | null;
  unit_sale_price: number;
  calculation_snapshot?: {
    components: PrintComponent[];
    supplies: SupplyComponent[];
    energy_cost: number;
    wear_cost: number;
    labor_cost: number;
    profit_margin: number;
  };
}

export interface Order {
  reference?: string;
  internal_notes?: string;
  delivery_preference?: string;
  payment_preference?: string;
  paid_at?: string;
  customer_id?: string;
  customer_first_name?: string;
  customer_last_name?: string;
    source?: 'CATALOG' | 'PANEL';
    is_paid?: boolean;
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_notes?: string;
  status: OrderStatus;
  total_cost: number | null;
  total_price: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}
