import type { WeeklySchedule } from "@/lib/store-schedule";
export type ProductCategory = string;

export type CategoryPricingMode = "burgers" | "single";

export interface CategoryConfig {
  id: string;
  name: string;
  pricing_mode: CategoryPricingMode;
  is_system: boolean;
  sort_order: number;
}

export interface DeliveryZone {
  id: string;
  name: string;
  price: number;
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

export interface ProductIngredientModule {
  id: string;
  name: string;
  quantity: number;
  scaleWithPatties?: boolean;
  isCheddarSlices?: boolean;
  removableByCustomer?: boolean;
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
  includes_fries?: boolean | null;
  ingredients?: ProductIngredientModule[] | null;
  combo_items?: ComboComponentItem[] | null;
  trays_per_unit?: number | null;
  extra_supplies?: ProductSupplyItem[] | null;
  is_available: boolean;
  sort_order: number;
}

export interface StoreSettings {
  id: number;
  /** Switch manual. Con `auto_schedule`, vale solo mientras dure el pisado (`manual_override_until`). */
  is_open: boolean;
  /** Si está activo, el local abre y cierra solo según `weekly_schedule`. */
  auto_schedule: boolean;
  weekly_schedule: WeeklySchedule;
  /** Hasta cuándo el switch manual pisa al horario automático (ISO). */
  manual_override_until: string | null;
  delivery_fee: number;
  delivery_zones: DeliveryZone[];
  whatsapp_number: string;
  transfer_alias: string;
  pickup_address: string;
  burgers_section_title: string;
  categories: CategoryConfig[];
  schedule_label: string;
  closed_message: string;
  admin_pin?: string;
  updated_at: string;
}

export type FulfillmentType = "delivery" | "pickup";
export type PaymentMethod = "transfer" | "cash";
export type OrderStatus =
  | "pending_wsp"
  | "preparing"
  | "ready_pickup"
  | "delivering"
  | "completed"
  | "cancelled";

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
  removed_ingredients?: string[] | null;
  combo_items?: ComboComponentItem[] | null;
}

export interface Order {
  id: string;
  code: string;
  source?: "web" | "pos";
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  delivery_zone_id?: string | null;
  delivery_zone_name?: string | null;
  address: string | null;
  address_notes: string | null;
  /** Horario de entrega/retiro pedido por el cliente ("HH:MM"). null = lo antes posible. */
  scheduled_time?: string | null;
  payment_method: PaymentMethod;
  cash_tendered: number | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  whatsapp_message: string;
  wsp_confirmed?: boolean;
  /** El empleado ya mandó por WhatsApp el pedido de confirmación al cliente. */
  wsp_requested?: boolean;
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
  delivery_zone_id?: string | null;
  delivery_zone_name?: string | null;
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
  total_cheddar_slices?: number;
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
  /** `public`: sin pedidos ni cierres (visitantes). `admin`: snapshot completo (PIN válido). */
  scope?: "public" | "admin";
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  cash_closures: CashClosure[];
  updatedAt: string;
}

/** Reportes de problemas (panel, pantalla de PIN, tienda o errores automáticos del servidor). */
export type ErrorReportOrigin = "panel" | "pin" | "tienda" | "sistema";
export type ErrorReportKind = "bug" | "order" | "suggestion" | "system";
export type ErrorReportUrgency = "low" | "high";
export type ErrorReportStatus = "open" | "resolved";

export interface ErrorReportContext {
  /** Sección del panel o pantalla donde pasó. */
  section?: string;
  /** Ruta sin datos sensibles (el link de seguimiento se recorta). */
  path?: string;
  user_agent?: string;
  viewport?: string;
  /** Commit desplegado (Vercel). */
  app_version?: string;
  /** Últimos errores técnicos que registró esa pantalla. */
  recent_errors?: string[];
  /** Solo errores automáticos: ruta de la API. */
  route?: string;
}

export interface ErrorReport {
  id: string;
  number: number;
  code: string;
  created_at: string;
  origin: ErrorReportOrigin;
  kind: ErrorReportKind;
  urgency: ErrorReportUrgency;
  description: string;
  order_code: string | null;
  context: ErrorReportContext;
  has_screenshot: boolean;
  /** Solo en el detalle (`GET /api/error-reports/[code]`): data URL de la captura. */
  screenshot?: string | null;
  fingerprint?: string | null;
  status: ErrorReportStatus;
  note: string | null;
  resolved_at: string | null;
}
