export type ProductCategory = string;

export type CategoryPricingMode = "burgers" | "single";

export interface CategoryConfig {
  id: string;
  name: string;
  pricing_mode: CategoryPricingMode;
  is_system: boolean;
  sort_order: number;
}

export interface ProductVariant {
  id: string;
  label: string;
  patties: number;
  price: number;
  compareAtPrice?: number | null;
}

export interface ComboComponentItem {
  productId: string;
  name: string;
  category: ProductCategory;
  bread: string | null;
  variantId: string;
  variantLabel: string;
  patties: number;
  quantity: number;
}

export interface ProductSupplyItem {
  name: string;
  quantity: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  bread: string | null;
  description: string;
  image_url: string;
  variants: ProductVariant[];
  combo_items?: ComboComponentItem[] | null;
  trays_per_unit?: number | null;
  extra_supplies?: ProductSupplyItem[] | null;
  is_available: boolean;
  sort_order: number;
}

export interface StoreSettings {
  id: number;
  is_open: boolean;
  delivery_fee: number;
  whatsapp_number: string;
  transfer_alias: string;
  pickup_address: string;
  burgers_section_title: string;
  combo_papas_discount_pct: number;
  categories: CategoryConfig[];
  schedule_label: string;
  closed_message: string;
  admin_pin?: string;
  updated_at: string;
}

export type FulfillmentType = "delivery" | "pickup";
export type PaymentMethod = "transfer" | "cash";
export type OrderStatus = "pending_wsp" | "preparing" | "delivering" | "completed" | "cancelled";

export interface OrderItem {
  productId: string;
  name: string;
  category: ProductCategory;
  bread: string | null;
  variantId: string;
  variantLabel: string;
  patties: number;
  unitPrice: number;
  quantity: number;
  comment: string;
  combo_items?: ComboComponentItem[] | null;
}

export interface Order {
  id: string;
  code: string;
  source?: "web" | "pos";
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  address: string | null;
  address_notes: string | null;
  payment_method: PaymentMethod;
  cash_tendered: number | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  whatsapp_message: string;
  wsp_confirmed?: boolean;
  closure_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CashClosureItemSummary {
  name: string;
  variantLabel: string;
  quantity: number;
  revenue: number;
}

export interface CashClosureOrderDetail {
  code: string;
  customer_name: string;
  customer_phone?: string;
  payment_method: PaymentMethod;
  fulfillment_type: FulfillmentType;
  address?: string | null;
  address_notes?: string | null;
  subtotal?: number;
  delivery_fee?: number;
  cash_tendered?: number | null;
  total: number;
  created_at: string;
  items: OrderItem[];
}

export interface CashClosureSupplyEntry {
  name: string;
  quantity: number;
}

export interface CashClosureSuppliesSummary {
  total_patties: number;
  breads: CashClosureSupplyEntry[];
  total_trays: number;
  extras: CashClosureSupplyEntry[];
}

export interface CashClosure {
  id: string;
  closed_at: string;
  date_key: string;
  orders_count: number;
  total_amount: number;
  cash_amount: number;
  transfer_amount: number;
  delivery_fees_total: number;
  items_summary: CashClosureItemSummary[];
  orders_detail: CashClosureOrderDetail[];
  supplies_summary?: CashClosureSuppliesSummary | null;
}

export interface AppStateSnapshot {
  mode: "supabase" | "local";
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  cash_closures: CashClosure[];
  updatedAt: string;
}
