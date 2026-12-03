import { normalizeScheduledTime, safeScheduledTime } from "@/lib/scheduled-time";
import { promises as fs } from "node:fs";
import {
  normalizeWeeklySchedule,
  overrideUntilForToggle,
  resolveStoreOpen,
} from "@/lib/store-schedule";
import path from "node:path";
import crypto from "node:crypto";
import { DEFAULT_CATEGORIES, INITIAL_PRODUCTS, INITIAL_SETTINGS } from "@/data/initial-catalog";
import {
  DEFAULT_DELIVERY_ZONES,
  mergeRemovedIntoComment,
} from "@/lib/burger-modules";
import {
  hasValidImageSignature,
  sanitizeText,
  setSystemErrorReporter,
  validateSafeImageInput,
} from "@/lib/security";
import {
  ERROR_REPORT_RETENTION_DAYS,
  isReportKind,
  MAX_REPORT_DESCRIPTION,
  MAX_SCREENSHOT_BYTES,
  sanitizeReportPath,
} from "@/lib/error-reports";
import { buildItemsSummaryFromOrders, calculateSuppliesSummary } from "@/lib/supplies";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase-client";
import {
  ANONYMIZED_MESSAGE,
  ANONYMOUS_CUSTOMER_NAME,
  anonymizeClosureDetail,
  anonymizeOrder,
  CUSTOMER_DATA_RETENTION_DAYS,
  hasPersonalData,
  retentionCutoff,
} from "@/lib/retention";
import { buildWhatsappMessage } from "@/lib/whatsapp";
import type {
  AppStateSnapshot,
  CashClosure,
  CashClosureOrderDetail,
  CategoryConfig,
  CategoryPricingMode,
  ComboComponentItem,
  DeliveryZone,
  ErrorReport,
  ErrorReportContext,
  ErrorReportKind,
  ErrorReportOrigin,
  ErrorReportStatus,
  ErrorReportUrgency,
  FulfillmentType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductIngredientModule,
  ProductSupplyItem,
  ProductVariant,
  StoreSettings,
} from "@/types/domain";

interface LocalDbSchema {
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  cash_closures: CashClosure[];
  lastOrderNumber: number;
  error_reports?: ErrorReport[];
  lastReportNumber?: number;
  updatedAt: string;
}

/** `CB_DATA_DIR` permite usar otra carpeta para la base local (los tests usan una temporal). */
const DATA_DIR = process.env.CB_DATA_DIR?.trim() || path.join(process.cwd(), "data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "data-demo-unused");
const ACTUAL_LOCAL_DB_PATH = path.join(DATA_DIR, "demo-db.json");
void LOCAL_DB_PATH;
const UPLOADS_DIR = path.join(process.cwd(), "public", "images", "uploads");

/** Registra el detalle del error de la base y devuelve uno genérico (no se filtran detalles internos al cliente). */
function dbError(error: { message?: string; code?: string } | null | undefined): Error {
  console.error("[db]", error?.code ?? "", error?.message ?? "");
  const err = new Error("No se pudo completar la operación en la base de datos. Probá de nuevo.");
  // Marca para el reporte automático de errores (ver `recordSystemError`).
  (err as Error & { systemDetail?: string }).systemDetail = `[db ${error?.code ?? "?"}] ${error?.message ?? ""}`;
  return err;
}

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

export function normalizeDeliveryZones(raw?: DeliveryZone[] | null): DeliveryZone[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DELIVERY_ZONES.map((z) => ({ ...z }));
  }

  const seen = new Set<string>();
  const cleaned: DeliveryZone[] = [];

  for (const item of raw) {
    if (!item || typeof item.name !== "string") continue;
    const rawName = sanitizeText(item.name, 60);
    if (!rawName) continue;
    const name = /^despu[eé]s\s+de\s+adelina$/i.test(rawName) ? "Adelina" : rawName;
    const rawId = typeof item.id === "string" && item.id.trim() ? item.id.trim() : slugifyName(name);
    const id = seen.has(rawId) ? `${rawId}-${cleaned.length + 1}` : rawId;
    seen.add(id);
    const price = Math.max(0, Math.round(Number(item.price) || 0));
    cleaned.push({ id, name, price });
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_DELIVERY_ZONES.map((z) => ({ ...z }));
}

export function normalizeCategories(raw?: CategoryConfig[] | null): CategoryConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_CATEGORIES;
  }

  const seen = new Set<string>();
  const normalized: CategoryConfig[] = [];

  for (const item of raw) {
    if (!item || typeof item.id !== "string" || typeof item.name !== "string") continue;
    const id = item.id.trim();
    const name = sanitizeText(item.name, 40);
    if (!id || !name || id === "combos" || seen.has(id)) continue;
    seen.add(id);

    if (id === "titulares") {
      normalized.push({
        id: "titulares",
        name: "Hamburguesas",
        pricing_mode: "burgers",
        is_system: true,
        sort_order: typeof item.sort_order === "number" ? item.sort_order : 2,
      });
    } else {
      normalized.push({
        id,
        name,
        pricing_mode: item.pricing_mode === "single" ? "single" : "burgers",
        is_system: Boolean(item.is_system),
        sort_order: typeof item.sort_order === "number" ? item.sort_order : normalized.length + 1,
      });
    }
  }

  if (!seen.has("titulares")) {
    normalized.push({
      id: "titulares",
      name: "Hamburguesas",
      pricing_mode: "burgers",
      is_system: true,
      sort_order: 2,
    });
  }

  return normalized.sort((a, b) => a.sort_order - b.sort_order);
}

export function sanitizePublicSettings(settings: StoreSettings): StoreSettings {
  const zones = normalizeDeliveryZones(settings.delivery_zones);

  return {
    ...INITIAL_SETTINGS,
    ...settings,
    delivery_zones: zones,
    delivery_fee:
      typeof settings.delivery_fee === "number" && Number.isFinite(settings.delivery_fee)
        ? settings.delivery_fee
        : zones[0]?.price ?? 1500,
    burgers_section_title: sanitizeText(settings.burgers_section_title, 60) || "Hamburguesas",
    categories: normalizeCategories(settings.categories),
    auto_schedule: Boolean(settings.auto_schedule),
    weekly_schedule: normalizeWeeklySchedule(settings.weekly_schedule),
    manual_override_until: settings.manual_override_until ?? null,
    admin_pin: "",
  };
}

function mergeMissingSimpleVariants(products: Product[]): { products: Product[]; changed: boolean } {
  let changed = false;
  const initialMap = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
  const merged = products.map((product) => {
    if (product.category === "papas" || product.category === "combos") return product;
    const hasSimple = product.variants.some((v) => v.id === "simple");
    if (hasSimple) return product;
    const seedProduct = initialMap.get(product.id);
    const simpleVariant = seedProduct?.variants.find((v) => v.id === "simple");
    if (!simpleVariant) return product;
    changed = true;
    return {
      ...product,
      variants: [simpleVariant, ...product.variants],
    };
  });
  return { products, changed };
}

async function readLocalDb(): Promise<LocalDbSchema> {
  try {
    const raw = await fs.readFile(ACTUAL_LOCAL_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as LocalDbSchema;
    const rawProducts = parsed.products?.length ? parsed.products : INITIAL_PRODUCTS;
    const { products, changed } = mergeMissingSimpleVariants(rawProducts);
    const zones = normalizeDeliveryZones(parsed.settings?.delivery_zones);
    const mergedSettings: StoreSettings = {
      ...INITIAL_SETTINGS,
      ...parsed.settings,
      delivery_zones: zones,
      burgers_section_title:
        sanitizeText(parsed.settings?.burgers_section_title, 60) ||
        INITIAL_SETTINGS.burgers_section_title,
      categories: normalizeCategories(parsed.settings?.categories),
      weekly_schedule: normalizeWeeklySchedule(parsed.settings?.weekly_schedule),
    };
    const db: LocalDbSchema = {
      settings: mergedSettings,
      products,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      cash_closures: Array.isArray(parsed.cash_closures) ? parsed.cash_closures : [],
      lastOrderNumber: parsed.lastOrderNumber ?? 0,
      error_reports: Array.isArray(parsed.error_reports) ? parsed.error_reports : [],
      lastReportNumber: parsed.lastReportNumber || 0,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
    if (changed) {
      await writeLocalDb(db);
    }
    return db;
  } catch {
    const seed: LocalDbSchema = {
      settings: INITIAL_SETTINGS,
      products: INITIAL_PRODUCTS,
      orders: [],
      cash_closures: [],
      lastOrderNumber: 0,
      updatedAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(ACTUAL_LOCAL_DB_PATH, JSON.stringify(seed, null, 2), "utf-8");
    return seed;
  }
}

async function writeLocalDb(db: LocalDbSchema): Promise<void> {
  db.updatedAt = new Date().toISOString();
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(ACTUAL_LOCAL_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

async function ensureSupabaseSeeded(): Promise<void> {
  const supabase = createSupabaseServerClient();
  if (!supabase) return;

  const { data: settingsRow } = await supabase
    .from("store_settings")
    .select("id")
    .eq("id", 1)
    .maybeSingle();

  if (!settingsRow) {
    await supabase.from("store_settings").upsert({
      id: INITIAL_SETTINGS.id,
      is_open: INITIAL_SETTINGS.is_open,
      delivery_fee: INITIAL_SETTINGS.delivery_fee,
      whatsapp_number: INITIAL_SETTINGS.whatsapp_number,
      transfer_alias: INITIAL_SETTINGS.transfer_alias,
      pickup_address: INITIAL_SETTINGS.pickup_address,
      schedule_label: INITIAL_SETTINGS.schedule_label,
      closed_message: INITIAL_SETTINGS.closed_message,
      admin_pin: INITIAL_SETTINGS.admin_pin,
    });
  }

  const { count } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true });

  if (!count || count === 0) {
    const legacySeedProducts = INITIAL_PRODUCTS.map(
      ({ includes_fries: _f, ingredients: _i, ...rest }) => {
        void _f;
        void _i;
        return rest;
      }
    );
    await supabase.from("products").upsert(legacySeedProducts);
  }
}

export async function getRawAdminPin(): Promise<string> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      try {
        await ensureSupabaseSeeded();
        const { data, error } = await supabase
          .from("store_settings")
          .select("admin_pin")
          .eq("id", 1)
          .maybeSingle();
        if (!error && data && typeof data.admin_pin === "string") {
          return data.admin_pin.trim();
        }
      } catch {
        // Falla cerrado
      }
      // En modo Supabase JAMÁS se cae a un PIN por defecto: si no se puede leer, se deniega el acceso.
      return "";
    }
  }

  const db = await readLocalDb();
  return db.settings.admin_pin?.trim() || INITIAL_SETTINGS.admin_pin || "2022";
}

export async function getAppState(
  options: { includePrivate?: boolean } = {}
): Promise<AppStateSnapshot> {
  const includePrivate = options.includePrivate !== false;
  const emptyRows = { data: [] as unknown[], error: null as null };
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      try {
        await ensureSupabaseSeeded();
        const [settingsRes, productsRes, ordersRes, closuresRes] = await Promise.all([
          supabase.from("store_settings").select("*").eq("id", 1).single(),
          supabase.from("products").select("*").order("sort_order", { ascending: true }),
          includePrivate
            ? supabase
                .from("orders")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(120)
            : Promise.resolve(emptyRows),
          includePrivate
            ? supabase
                .from("cash_closures")
                .select("*")
                .order("closed_at", { ascending: false })
                .limit(60)
            : Promise.resolve(emptyRows),
        ]);

        if (!settingsRes.error && !productsRes.error && !ordersRes.error) {
          return {
            mode: "supabase",
            settings: sanitizePublicSettings(settingsRes.data as StoreSettings),
            products: ((productsRes.data as Product[]) || INITIAL_PRODUCTS).sort(
              (a, b) => a.sort_order - b.sort_order
            ),
            orders: (ordersRes.data as Order[]) || [],
            cash_closures: !closuresRes.error && closuresRes.data
              ? (closuresRes.data as CashClosure[])
              : [],
            updatedAt: new Date().toISOString(),
          };
        }
      } catch {
        // Fallback automático a respaldo local en servidor si falla conexión cloud
      }
    }
  }

  const db = await readLocalDb();
  return {
    mode: "local",
    settings: sanitizePublicSettings(db.settings),
    products: [...db.products].sort((a, b) => a.sort_order - b.sort_order),
    orders: includePrivate
      ? [...db.orders].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      : [],
    cash_closures: includePrivate
      ? [...db.cash_closures].sort(
          (a, b) => new Date(b.closed_at).getTime() - new Date(a.closed_at).getTime()
        )
      : [],
    updatedAt: db.updatedAt,
  };
}

export interface CreateOrderInput {
  source?: "web" | "pos";
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  delivery_zone_id?: string | null;
  address?: string | null;
  address_notes?: string | null;
  scheduled_time?: string | null;
  payment_method: PaymentMethod;
  cash_tendered?: number | null;
  items: Array<{
    productId: string;
    variantId: string;
    quantity: number;
    comment?: string;
    removed_ingredients?: string[] | null;
  }>;
}

/** Código visible del pedido: el primero es CB-001 (con 3 dígitos mínimo). */
export function formatOrderCode(n: number): string {
  return `CB-${String(n).padStart(3, "0")}`;
}

function getMaxOrderNumber(orders: Order[]): number {
  let maxNum = 0;
  for (const order of orders) {
    const match = /^CB-(\d+)$/i.exec(order.code.trim());
    if (!match) continue;
    const num = Number.parseInt(match[1], 10);
    if (Number.isFinite(num) && num < 100000 && num > maxNum) {
      maxNum = num;
    }
  }
  return maxNum;
}

function sanitizeRemovedIngredients(raw?: string[] | null): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const cleaned = raw
    .map((item) => sanitizeText(item, 50))
    .filter((item) => item.length > 0)
    .slice(0, 15);
  return cleaned.length > 0 ? cleaned : null;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const state = await getAppState();
  const settings = state.settings;
  const isPos = input.source === "pos";

  if (!isPos && !resolveStoreOpen(settings).open) {
    throw new Error("El local está cerrado en este momento. No se reciben pedidos.");
  }

  const customerName = sanitizeText(input.customer_name, 80);
  const customerPhone = sanitizeText(input.customer_phone, 32);

  if (!customerName) {
    throw new Error("Ingresá el nombre del cliente para registrar el pedido.");
  }

  if (!isPos && !customerPhone) {
    throw new Error("Ingresá tu nombre y teléfono para armar el pedido.");
  }

  const cleanAddress =
    input.fulfillment_type === "delivery" ? sanitizeText(input.address, 180) : null;
  if (input.fulfillment_type === "delivery" && !cleanAddress) {
    throw new Error("Ingresá la dirección de entrega.");
  }
  const cleanNotes =
    input.fulfillment_type === "delivery" ? sanitizeText(input.address_notes, 180) || null : null;
  const cleanScheduledTime = normalizeScheduledTime(input.scheduled_time);

  const zones = settings.delivery_zones?.length
    ? settings.delivery_zones
    : DEFAULT_DELIVERY_ZONES;
  // Pedidos de la web: sin zona ni costo de envío (el local lo informa por WhatsApp).
  // Solo el mostrador (POS) puede asignar una zona.
  const selectedZone =
    input.fulfillment_type === "delivery" && input.source === "pos"
      ? zones.find((z) => z.id === input.delivery_zone_id) ?? zones[0] ?? null
      : null;

  const productsMap = new Map(state.products.map((p) => [p.id, p]));

  const hydrateComboItems = (
    rawItems?: ComboComponentItem[] | null
  ): ComboComponentItem[] | null => {
    if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
    return rawItems.map((ci) => {
      const subProd = productsMap.get(ci.productId) ?? null;
      const subVar = subProd?.variants.find((v) => v.id === ci.variantId);
      return {
        productId: sanitizeText(ci.productId, 80) || "item",
        name: sanitizeText(subProd?.name || ci.name, 80) || "Producto",
        category: sanitizeText(subProd?.category || ci.category, 60) || "titulares",
        bread:
          subProd !== null
            ? subProd.bread
              ? sanitizeText(subProd.bread, 60)
              : null
            : ci.bread
              ? sanitizeText(ci.bread, 60)
              : null,
        variantId: sanitizeText(ci.variantId, 40) || "unico",
        variantLabel: sanitizeText(subVar?.label || ci.variantLabel, 40) || "Precio",
        patties: Math.max(
          0,
          Math.min(20, Math.floor(Number(subVar ? subVar.patties : ci.patties) || 0))
        ),
        quantity: Math.max(1, Math.min(20, Math.floor(Number(ci.quantity) || 1))),
      };
    });
  };

  const resolvedItems: OrderItem[] = [];
  for (const reqItem of input.items) {
    const product = productsMap.get(reqItem.productId);
    if (!product || !product.is_available) {
      throw new Error(`El producto "${reqItem.productId}" no está disponible en este momento.`);
    }
    const qty = Math.max(1, Math.min(20, Math.floor(Number(reqItem.quantity) || 1)));
    const removedIngredients = sanitizeRemovedIngredients(reqItem.removed_ingredients);
    const cleanManualComment = sanitizeText(reqItem.comment, 220);
    const finalComment = sanitizeText(
      mergeRemovedIntoComment(removedIngredients, cleanManualComment),
      260
    );

    const variant = product.variants.find((v) => v.id === reqItem.variantId);
    if (!variant) {
      throw new Error(`Variante inválida para "${product.name}".`);
    }

    resolvedItems.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      bread: product.bread,
      variantId: variant.id,
      variantLabel: variant.label,
      patties: variant.patties,
      unitPrice: variant.price,
      quantity: qty,
      comment: finalComment,
      removed_ingredients: removedIngredients,
      combo_items: hydrateComboItems(product.combo_items),
    });
  }

  if (resolvedItems.length === 0) {
    throw new Error("El pedido debe tener al menos un producto.");
  }

  const subtotal = resolvedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee =
    input.fulfillment_type === "delivery" && input.source === "pos"
      ? selectedZone?.price ?? settings.delivery_fee
      : 0;
  const deliveryZoneId = input.fulfillment_type === "delivery" ? selectedZone?.id ?? null : null;
  const deliveryZoneName =
    input.fulfillment_type === "delivery" ? selectedZone?.name ?? null : null;
  const total = subtotal + deliveryFee;

  const cleanCashTendered =
    input.payment_method === "cash" &&
    typeof input.cash_tendered === "number" &&
    Number.isFinite(input.cash_tendered) &&
    input.cash_tendered > 0
      ? Math.round(input.cash_tendered)
      : null;

  if (!isPos && input.payment_method === "cash" && cleanCashTendered !== null) {
    if (cleanCashTendered < total) {
      throw new Error("El monto en efectivo debe ser mayor o igual al total del pedido.");
    }
  }

  const orderSource: "web" | "pos" = isPos ? "pos" : "web";

  if (state.mode === "supabase") {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const baseNum = getMaxOrderNumber(state.orders) + 1;

      for (let attempt = 0; attempt < 8; attempt++) {
        const code =
          attempt < 6 ? formatOrderCode(baseNum + attempt) : `CB-${Date.now().toString().slice(-6)}`;
        const now = new Date().toISOString();
        const whatsappMessage = buildWhatsappMessage({
          code,
          customerName,
          customerPhone,
          fulfillmentType: input.fulfillment_type,
          deliveryZoneName,
          address: cleanAddress,
          addressNotes: cleanNotes,
      scheduledTime: cleanScheduledTime,
          paymentMethod: input.payment_method,
          cashTendered: cleanCashTendered,
          items: resolvedItems,
          subtotal,
          deliveryFee,
          total,
          settings,
        });

        const payload = {
          id: crypto.randomUUID(),
          code,
          source: orderSource,
          customer_name: customerName,
          customer_phone: customerPhone,
          fulfillment_type: input.fulfillment_type,
          delivery_zone_id: deliveryZoneId,
          delivery_zone_name: deliveryZoneName,
          address: cleanAddress,
          address_notes: cleanNotes,
          ...(cleanScheduledTime ? { scheduled_time: cleanScheduledTime } : {}),
          payment_method: input.payment_method,
          cash_tendered: cleanCashTendered,
          items: resolvedItems,
          subtotal,
          delivery_fee: deliveryFee,
          total,
          status: "pending_wsp" as OrderStatus,
          whatsapp_message: whatsappMessage,
          wsp_confirmed: isPos,
          closure_id: null,
          created_at: now,
          updated_at: now,
        };

        const { data, error } = await supabase.from("orders").insert(payload).select("*").single();
        if (!error && data) {
          return data as Order;
        }

        if (error && error.message?.toLowerCase().includes("scheduled_time")) {
          throw new Error("Falta ejecutar la migración SQL de scheduled_time en Supabase.");
        }
        let finalError = error;
        const lowerErr = error?.message?.toLowerCase() ?? "";
        if (
          error &&
          (lowerErr.includes("source") ||
            lowerErr.includes("wsp_confirmed") ||
            lowerErr.includes("delivery_zone"))
        ) {
          const fallbackPayload: Record<string, unknown> = { ...payload };
          if (lowerErr.includes("source")) delete fallbackPayload.source;
          if (lowerErr.includes("wsp_confirmed")) delete fallbackPayload.wsp_confirmed;
          if (lowerErr.includes("delivery_zone")) {
            delete fallbackPayload.delivery_zone_id;
            delete fallbackPayload.delivery_zone_name;
          }
          const retry = await supabase.from("orders").insert(fallbackPayload).select("*").single();
          if (!retry.error && retry.data) {
            return {
              ...(retry.data as Order),
              delivery_zone_id: deliveryZoneId,
              delivery_zone_name: deliveryZoneName,
            };
          }
          finalError = retry.error;
        }

        const isUniqueViolation =
          finalError?.code === "23505" ||
          finalError?.message?.toLowerCase().includes("orders_code_key");
        if (isUniqueViolation) {
          continue;
        }
        if (finalError) {
          throw dbError(finalError);
        }
      }

      throw new Error("No se pudo generar un código de pedido único. Intentá nuevamente.");
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.lastOrderNumber = Math.max(db.lastOrderNumber || 0, getMaxOrderNumber(db.orders)) + 1;
    const code = formatOrderCode(db.lastOrderNumber);
    const now = new Date().toISOString();
    const publicSettings = sanitizePublicSettings(db.settings);
    const whatsappMessage = buildWhatsappMessage({
      code,
      customerName,
      customerPhone,
      fulfillmentType: input.fulfillment_type,
      deliveryZoneName,
      address: cleanAddress,
      addressNotes: cleanNotes,
      scheduledTime: cleanScheduledTime,
      paymentMethod: input.payment_method,
      cashTendered: cleanCashTendered,
      items: resolvedItems,
      subtotal,
      deliveryFee,
      total,
      settings: publicSettings,
    });

    const order: Order = {
      id: crypto.randomUUID(),
      code,
      source: orderSource,
      customer_name: customerName,
      customer_phone: customerPhone,
      fulfillment_type: input.fulfillment_type,
      delivery_zone_id: deliveryZoneId,
      delivery_zone_name: deliveryZoneName,
      address: cleanAddress,
      address_notes: cleanNotes,
      scheduled_time: cleanScheduledTime,
      payment_method: input.payment_method,
      cash_tendered: cleanCashTendered,
      items: resolvedItems,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      status: "pending_wsp",
      whatsapp_message: whatsappMessage,
      wsp_confirmed: isPos,
      closure_id: null,
      created_at: now,
      updated_at: now,
    };

    db.orders.unshift(order);
    await writeLocalDb(db);
    return order;
  });
}

export async function getOrderByCode(code: string): Promise<Order | null> {
  const cleanCode = sanitizeText(code, 24).toUpperCase().replace(/^#/, "");
  if (!/^CB-\d{1,9}$/.test(cleanCode)) return null;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("code", cleanCode)
        .maybeSingle();
      if (!error) return (data as Order | null) ?? null;
    }
  }

  const state = await getAppState();
  return state.orders.find((o) => o.code.toUpperCase() === cleanCode) ?? null;
}

export interface OrderFieldsPatch {
  status?: OrderStatus;
  wsp_confirmed?: boolean;
  wsp_requested?: boolean;
  delivery_zone_id?: string | null;
  delivery_zone_name?: string | null;
  delivery_fee?: number;
  total?: number;
}

export async function updateOrderFields(
  code: string,
  patch: OrderFieldsPatch
): Promise<Order | null> {
  const cleanCode = code.toUpperCase().replace(/^#/, "");
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("orders")
        .update({ ...patch, updated_at: now })
        .eq("code", cleanCode)
        .select("*")
        .maybeSingle();
      if (!error && data) return data as Order;
      if (
        error &&
        patch.status === "ready_pickup" &&
        (error.message?.toLowerCase().includes("orders_status_check") ||
          error.message?.toLowerCase().includes("check constraint"))
      ) {
        const retry = await supabase
          .from("orders")
          .update({ ...patch, status: "delivering" as OrderStatus, updated_at: now })
          .eq("code", cleanCode)
          .select("*")
          .maybeSingle();
        if (!retry.error && retry.data) return retry.data as Order;
      }
      if (error && error.message?.toLowerCase().includes("wsp_requested")) {
        throw new Error("Falta ejecutar la migración SQL de wsp_requested en Supabase.");
      }
      if (error && error.message?.toLowerCase().includes("wsp_confirmed")) {
        throw new Error("Falta ejecutar la migración SQL de wsp_confirmed en Supabase.");
      }
      if (error) {
        throw dbError(error);
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const order = db.orders.find((o) => o.code.toUpperCase() === cleanCode);
    if (!order) return null;
    if (patch.status) order.status = patch.status;
    if (typeof patch.wsp_confirmed === "boolean") {
      order.wsp_confirmed = patch.wsp_confirmed;
    }
    if (typeof patch.wsp_requested === "boolean") {
      order.wsp_requested = patch.wsp_requested;
    }
    if (patch.delivery_fee !== undefined) {
      order.delivery_fee = patch.delivery_fee;
      order.delivery_zone_id = patch.delivery_zone_id ?? null;
      order.delivery_zone_name = patch.delivery_zone_name ?? null;
      if (patch.total !== undefined) order.total = patch.total;
    }
    order.updated_at = now;
    await writeLocalDb(db);
    return order;
  });
}

export interface UpdateOrderFullInput {
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  delivery_zone_id?: string | null;
  address?: string | null;
  address_notes?: string | null;
  scheduled_time?: string | null;
  payment_method: PaymentMethod;
  cash_tendered?: number | null;
  items: OrderItem[];
}

/**
 * Al editar una comanda el precio NUNCA se toma del cliente: se conserva el de la línea original
 * o se resuelve desde la carta. Solo si el producto ya no existe se acepta un valor acotado.
 */
function resolveEditedUnitPrice(
  item: OrderItem,
  productsMap: Map<string, Product>,
  existingOrder: Order | null
): number {
  const previous = existingOrder?.items?.find(
    (line) => line.productId === item.productId && line.variantId === item.variantId
  );
  if (previous) return Math.max(0, Math.round(Number(previous.unitPrice) || 0));

  const product = productsMap.get(item.productId);
  if (product) {
    const variant = product.variants.find((v) => v.id === item.variantId);
    if (variant) return variant.price;
  }
  return Math.max(0, Math.min(500_000, Math.round(Number(item.unitPrice) || 0)));
}

export async function updateOrderFull(
  code: string,
  input: UpdateOrderFullInput
): Promise<Order | null> {
  const cleanCode = code.toUpperCase().replace(/^#/, "");
  const state = await getAppState();
  const settings = state.settings;
  const existingOrder = state.orders.find((o) => o.code.toUpperCase() === cleanCode) ?? null;

  const customerName = sanitizeText(input.customer_name, 80);
  if (!customerName) {
    throw new Error("El nombre del cliente es obligatorio.");
  }
  const customerPhone = sanitizeText(input.customer_phone, 32);
  const fulfillmentType: FulfillmentType =
    input.fulfillment_type === "delivery" ? "delivery" : "pickup";
  const cleanAddress =
    fulfillmentType === "delivery" ? sanitizeText(input.address, 180) : null;

  if (fulfillmentType === "delivery" && !cleanAddress) {
    throw new Error("Ingresá la dirección de entrega para un pedido con Delivery.");
  }

  const cleanNotes =
    fulfillmentType === "delivery" ? sanitizeText(input.address_notes, 180) || null : null;
  const cleanScheduledTime = normalizeScheduledTime(input.scheduled_time);

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("La comanda debe tener al menos un ítem.");
  }

  const productsMap = new Map(state.products.map((p) => [p.id, p]));

  const cleanItems: OrderItem[] = input.items.map((item) => {
    const baseProduct = productsMap.get(item.productId) ?? null;
    const rawCombo =
      Array.isArray(item.combo_items) && item.combo_items.length > 0
        ? item.combo_items
        : baseProduct?.combo_items ?? null;

    const cleanCombo =
      Array.isArray(rawCombo) && rawCombo.length > 0
        ? rawCombo.map((ci) => {
            const subProd = productsMap.get(ci.productId) ?? null;
            const subVar = subProd?.variants.find((v) => v.id === ci.variantId);
            return {
              productId: sanitizeText(ci.productId, 80) || "item",
              name: sanitizeText(subProd?.name || ci.name, 80) || "Producto",
              category: sanitizeText(subProd?.category || ci.category, 60) || "titulares",
              bread:
                subProd !== null
                  ? subProd.bread
                    ? sanitizeText(subProd.bread, 60)
                    : null
                  : ci.bread
                    ? sanitizeText(ci.bread, 60)
                    : null,
              variantId: sanitizeText(ci.variantId, 40) || "unico",
              variantLabel: sanitizeText(subVar?.label || ci.variantLabel, 40) || "Precio",
              patties: Math.max(
                0,
                Math.min(20, Math.floor(Number(subVar ? subVar.patties : ci.patties) || 0))
              ),
              quantity: Math.max(1, Math.min(20, Math.floor(Number(ci.quantity) || 1))),
            };
          })
        : null;

    return {
      productId: sanitizeText(item.productId, 80) || "item",
      name: sanitizeText(item.name, 80) || "Producto",
      category: sanitizeText(item.category, 60) || "titulares",
      bread: item.bread ? sanitizeText(item.bread, 60) : null,
      variantId: sanitizeText(item.variantId, 40) || "unico",
      variantLabel: sanitizeText(item.variantLabel, 40) || "Precio",
      patties: Math.max(0, Math.min(20, Math.floor(Number(item.patties) || 0))),
      unitPrice: resolveEditedUnitPrice(
        item,
        productsMap,
        existingOrder
      ),
      quantity: Math.max(1, Math.min(30, Math.floor(Number(item.quantity) || 1))),
      comment: sanitizeText(item.comment, 260),
      removed_ingredients: sanitizeRemovedIngredients(item.removed_ingredients),
      combo_items: cleanCombo,
    };
  });

  const zones = settings.delivery_zones?.length
    ? settings.delivery_zones
    : DEFAULT_DELIVERY_ZONES;
  const matchedZone =
    fulfillmentType === "delivery" && input.delivery_zone_id
      ? zones.find((z) => z.id === input.delivery_zone_id) ?? null
      : null;

  const subtotal = cleanItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee =
    fulfillmentType === "delivery"
      ? matchedZone
        ? matchedZone.price
        : existingOrder?.fulfillment_type === "delivery"
          ? existingOrder.delivery_fee
          : 0
      : 0;
  const deliveryZoneId =
    fulfillmentType === "delivery"
      ? matchedZone?.id ??
        (existingOrder?.fulfillment_type === "delivery" ? existingOrder.delivery_zone_id : null) ??
        null
      : null;
  const deliveryZoneName =
    fulfillmentType === "delivery"
      ? matchedZone?.name ??
        (existingOrder?.fulfillment_type === "delivery" ? existingOrder.delivery_zone_name : null) ??
        null
      : null;
  const total = subtotal + deliveryFee;

  const paymentMethod: PaymentMethod =
    input.payment_method === "transfer" ? "transfer" : "cash";
  const cleanCashTendered =
    paymentMethod === "cash" &&
    typeof input.cash_tendered === "number" &&
    Number.isFinite(input.cash_tendered) &&
    input.cash_tendered > 0
      ? Math.round(input.cash_tendered)
      : null;

  const whatsappMessage = buildWhatsappMessage({
    code: cleanCode,
    customerName,
    customerPhone,
    fulfillmentType,
    deliveryZoneName,
    address: cleanAddress,
    addressNotes: cleanNotes,
      scheduledTime: cleanScheduledTime,
    paymentMethod,
    cashTendered: cleanCashTendered,
    items: cleanItems,
    subtotal,
    deliveryFee,
    total,
    settings,
  });

  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    customer_name: customerName,
    customer_phone: customerPhone,
    fulfillment_type: fulfillmentType,
    delivery_zone_id: deliveryZoneId,
    delivery_zone_name: deliveryZoneName,
    address: cleanAddress,
    address_notes: cleanNotes,
    scheduled_time: cleanScheduledTime,
    payment_method: paymentMethod,
    cash_tendered: cleanCashTendered,
    items: cleanItems,
    subtotal,
    delivery_fee: deliveryFee,
    total,
    whatsapp_message: whatsappMessage,
    updated_at: now,
  };

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("orders")
        .update(updatePayload)
        .eq("code", cleanCode)
        .select("*")
        .maybeSingle();
      if (!error && data) return data as Order;
      if (error && error.message?.toLowerCase().includes("scheduled_time")) {
        if (cleanScheduledTime) {
          throw new Error("Falta ejecutar la migración SQL de scheduled_time en Supabase.");
        }
        // Sin horario cargado y la columna todavía no existe: se guarda igual sin ese campo.
        const noTimePayload = { ...updatePayload };
        delete noTimePayload.scheduled_time;
        const retry = await supabase
          .from("orders")
          .update(noTimePayload)
          .eq("code", cleanCode)
          .select("*")
          .maybeSingle();
        if (!retry.error && retry.data) return retry.data as Order;
        if (retry.error) throw dbError(retry.error);
      }
      if (error && error.message?.toLowerCase().includes("delivery_zone")) {
        const legacyPayload = { ...updatePayload };
        delete legacyPayload.delivery_zone_id;
        delete legacyPayload.delivery_zone_name;
        const retry = await supabase
          .from("orders")
          .update(legacyPayload)
          .eq("code", cleanCode)
          .select("*")
          .maybeSingle();
        if (!retry.error && retry.data) {
          return {
            ...(retry.data as Order),
            delivery_zone_id: deliveryZoneId,
            delivery_zone_name: deliveryZoneName,
          };
        }
        if (retry.error) throw dbError(retry.error);
      }
      if (error) throw dbError(error);
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const idx = db.orders.findIndex((o) => o.code.toUpperCase() === cleanCode);
    if (idx === -1) return null;
    db.orders[idx] = {
      ...db.orders[idx],
      ...(updatePayload as Partial<Order>),
    };
    await writeLocalDb(db);
    return db.orders[idx];
  });
}

export async function deleteOrder(code: string): Promise<boolean> {
  const cleanCode = code.toUpperCase().replace(/^#/, "");

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("orders")
        .delete()
        .eq("code", cleanCode)
        .select("id")
        .maybeSingle();
      if (error) throw dbError(error);
      if (!data) {
        const stillThere = await getOrderByCode(cleanCode);
        if (stillThere) {
          throw new Error(
            "Falta correr el schema.sql actualizado en Supabase para habilitar el permiso de borrado de pedidos (Public delete orders)."
          );
        }
        return false;
      }
      return true;
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const before = db.orders.length;
    db.orders = db.orders.filter((o) => o.code.toUpperCase() !== cleanCode);
    if (db.orders.length === before) return false;
    await writeLocalDb(db);
    return true;
  });
}

function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = Math.floor(Number(value));
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function safeIsoDate(value: unknown): string {
  const parsed = typeof value === "string" ? new Date(value) : null;
  return parsed && Number.isFinite(parsed.getTime())
    ? parsed.toISOString()
    : new Date().toISOString();
}

function sanitizeComboItemsList(raw: unknown): ComboComponentItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.slice(0, 30).map((entry) => {
    const ci = (entry ?? {}) as Partial<ComboComponentItem>;
    return {
      productId: sanitizeText(ci.productId, 80) || "item",
      name: sanitizeText(ci.name, 80) || "Producto",
      category: sanitizeText(ci.category, 60) || "titulares",
      bread: ci.bread ? sanitizeText(ci.bread, 60) : null,
      variantId: sanitizeText(ci.variantId, 40) || "unico",
      variantLabel: sanitizeText(ci.variantLabel, 40) || "Precio",
      patties: clampInt(ci.patties, 0, 20),
      quantity: clampInt(ci.quantity, 1, 20),
    };
  });
}

const ORDER_STATUS_VALUES: OrderStatus[] = [
  "pending_wsp",
  "preparing",
  "ready_pickup",
  "delivering",
  "completed",
  "cancelled",
];

/** Reconstruye una comanda a partir de un snapshot del cliente, campo por campo (sin confiar en nada). */
function sanitizeOrderSnapshot(raw: Order): Order {
  const code = sanitizeText(raw?.code, 24).toUpperCase().replace(/^#/, "");
  if (!/^CB-\d{1,9}$/.test(code)) {
    throw new Error("Datos de comanda inválidos");
  }

  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 60) : [];
  if (rawItems.length === 0) throw new Error("Datos de comanda inválidos");
  const items: OrderItem[] = rawItems.map((entry) => {
    const item = (entry ?? {}) as Partial<OrderItem>;
    return {
      productId: sanitizeText(item.productId, 80) || "item",
      name: sanitizeText(item.name, 80) || "Producto",
      category: sanitizeText(item.category, 60) || "titulares",
      bread: item.bread ? sanitizeText(item.bread, 60) : null,
      variantId: sanitizeText(item.variantId, 40) || "unico",
      variantLabel: sanitizeText(item.variantLabel, 40) || "Precio",
      patties: clampInt(item.patties, 0, 20),
      unitPrice: clampInt(item.unitPrice, 0, 500_000),
      quantity: clampInt(item.quantity, 1, 30),
      comment: sanitizeText(item.comment, 260),
      removed_ingredients: sanitizeRemovedIngredients(item.removed_ingredients),
      combo_items: sanitizeComboItemsList(item.combo_items),
    };
  });

  const fulfillment: FulfillmentType = raw.fulfillment_type === "delivery" ? "delivery" : "pickup";
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee = fulfillment === "delivery" ? clampInt(raw.delivery_fee, 0, 100_000) : 0;
  const cashTendered = clampInt(raw.cash_tendered, 0, 10_000_000, 0);

  return {
    id: sanitizeText(raw.id, 64) || crypto.randomUUID(),
    code,
    source: raw.source === "pos" ? "pos" : "web",
    customer_name: sanitizeText(raw.customer_name, 80) || "Cliente",
    customer_phone: sanitizeText(raw.customer_phone, 32),
    fulfillment_type: fulfillment,
    delivery_zone_id:
      fulfillment === "delivery" ? sanitizeText(raw.delivery_zone_id, 60) || null : null,
    delivery_zone_name:
      fulfillment === "delivery" ? sanitizeText(raw.delivery_zone_name, 80) || null : null,
    address: fulfillment === "delivery" ? sanitizeText(raw.address, 180) || null : null,
    address_notes:
      fulfillment === "delivery" ? sanitizeText(raw.address_notes, 180) || null : null,
    ...(safeScheduledTime(raw.scheduled_time) ? { scheduled_time: safeScheduledTime(raw.scheduled_time) } : {}),
    payment_method: raw.payment_method === "transfer" ? "transfer" : "cash",
    cash_tendered: cashTendered > 0 ? cashTendered : null,
    items,
    subtotal,
    delivery_fee: deliveryFee,
    total: subtotal + deliveryFee,
    status: ORDER_STATUS_VALUES.includes(raw.status) ? raw.status : "pending_wsp",
    whatsapp_message: sanitizeText(raw.whatsapp_message, 4000),
    wsp_confirmed: Boolean(raw.wsp_confirmed),
    wsp_requested: Boolean(raw.wsp_requested),
    closure_id: raw.closure_id ? sanitizeText(raw.closure_id, 64) || null : null,
    created_at: safeIsoDate(raw.created_at),
    updated_at: new Date().toISOString(),
  };
}

/** Reconstruye un plato/combo a partir de un snapshot del cliente, campo por campo. */
function sanitizeProductSnapshot(raw: Product): Product {
  const id = sanitizeText(raw?.id, 80);
  if (!id) throw new Error("Datos de producto inválidos");

  const variants: ProductVariant[] = (Array.isArray(raw.variants) ? raw.variants.slice(0, 12) : [])
    .filter((v) => Number.isFinite(Number(v?.price)) && Number(v.price) >= 0)
    .map((v) => ({
      id: sanitizeText(v.id, 30) || "unico",
      label: sanitizeText(v.label, 30) || "Precio",
      patties: clampInt(v.patties, 0, 20),
      price: clampInt(v.price, 0, 5_000_000),
      compareAtPrice:
        v.compareAtPrice &&
        Number.isFinite(Number(v.compareAtPrice)) &&
        Number(v.compareAtPrice) > 0
          ? clampInt(v.compareAtPrice, 0, 5_000_000)
          : null,
    }));
  if (variants.length === 0) throw new Error("Datos de producto inválidos");

  let imageUrl = DEFAULT_BURGER_IMAGE;
  try {
    imageUrl = validateSafeImageInput(raw.image_url) ?? DEFAULT_BURGER_IMAGE;
  } catch {
    imageUrl = DEFAULT_BURGER_IMAGE;
  }

  return {
    id,
    slug: sanitizeText(raw.slug || raw.id, 80) || id,
    name: sanitizeText(raw.name, 80) || "Plato",
    category: sanitizeText(raw.category, 60) || "titulares",
    bread: raw.bread ? sanitizeText(raw.bread, 60) || null : null,
    description: sanitizeText(raw.description, 400) || "Plato restaurado.",
    image_url: imageUrl,
    variants,
    includes_fries: typeof raw.includes_fries === "boolean" ? raw.includes_fries : null,
    ingredients: sanitizeIngredientModules(raw.ingredients),
    combo_items: sanitizeComboItemsList(raw.combo_items),
    trays_per_unit:
      typeof raw.trays_per_unit === "number" ? clampInt(raw.trays_per_unit, 0, 50) : null,
    extra_supplies: sanitizeSupplyItems(raw.extra_supplies),
    is_available: raw.is_available !== false,
    sort_order: clampInt(raw.sort_order, 0, 100_000, 0),
  };
}

export async function restoreOrder(orderSnapshot: Order): Promise<Order> {
  const cleanOrder = sanitizeOrderSnapshot(orderSnapshot);

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("orders")
        .upsert(cleanOrder, { onConflict: "code" })
        .select("*")
        .single();
      if (!error && data) return data as Order;
      if (error && error.message?.toLowerCase().includes("delivery_zone")) {
        const legacy: Record<string, unknown> = { ...cleanOrder };
        delete legacy.delivery_zone_id;
        delete legacy.delivery_zone_name;
        const retry = await supabase
          .from("orders")
          .upsert(legacy, { onConflict: "code" })
          .select("*")
          .single();
        if (!retry.error && retry.data) return retry.data as Order;
        if (retry.error) throw dbError(retry.error);
      }
      if (error) throw dbError(error);
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.orders = db.orders.filter((o) => o.code.toUpperCase() !== cleanOrder.code.toUpperCase());
    db.orders.unshift(cleanOrder);
    await writeLocalDb(db);
    return cleanOrder;
  });
}

export async function updateStoreSettings(
  patch: Partial<Omit<StoreSettings, "id" | "updated_at">>
): Promise<StoreSettings> {
  const now = new Date().toISOString();
  const cleanPatch: Record<string, unknown> = { updated_at: now };

  // Horario automático: el switch manual pisa al horario hasta el próximo cambio programado;
  // cambiar el horario o activarlo/desactivarlo borra ese pisado.
  if (patch.is_open !== undefined) {
    const current = (await getAppState()).settings;
    const auto = patch.auto_schedule ?? current.auto_schedule;
    // Sin horario automático no se toca la columna nueva (así el switch sigue andando
    // aunque todavía no se haya corrido el schema.sql actualizado).
    if (auto || current.manual_override_until) {
      patch = {
        ...patch,
        manual_override_until: overrideUntilForToggle(
          { auto_schedule: auto, weekly_schedule: patch.weekly_schedule ?? current.weekly_schedule },
          patch.is_open
        ),
      };
    }
  } else if (patch.auto_schedule !== undefined || patch.weekly_schedule !== undefined) {
    patch = { ...patch, manual_override_until: null };
  }

  if (patch.is_open !== undefined) cleanPatch.is_open = patch.is_open;
  if (patch.auto_schedule !== undefined) cleanPatch.auto_schedule = Boolean(patch.auto_schedule);
  if (patch.weekly_schedule !== undefined) {
    cleanPatch.weekly_schedule = normalizeWeeklySchedule(patch.weekly_schedule);
  }
  if (patch.manual_override_until !== undefined) {
    cleanPatch.manual_override_until = patch.manual_override_until;
  }
  if (patch.delivery_fee !== undefined) cleanPatch.delivery_fee = patch.delivery_fee;
  if (patch.delivery_zones !== undefined) {
    const normalizedZones = normalizeDeliveryZones(patch.delivery_zones);
    cleanPatch.delivery_zones = normalizedZones;
    if (patch.delivery_fee === undefined && normalizedZones[0]) {
      cleanPatch.delivery_fee = normalizedZones[0].price;
    }
  }
  if (patch.whatsapp_number !== undefined) cleanPatch.whatsapp_number = patch.whatsapp_number;
  if (patch.transfer_alias !== undefined) cleanPatch.transfer_alias = patch.transfer_alias;
  if (patch.pickup_address !== undefined) cleanPatch.pickup_address = patch.pickup_address;
  if (patch.burgers_section_title !== undefined) {
    cleanPatch.burgers_section_title = patch.burgers_section_title;
  }
  if (patch.categories !== undefined) {
    cleanPatch.categories = normalizeCategories(patch.categories);
  }
  if (patch.schedule_label !== undefined) cleanPatch.schedule_label = patch.schedule_label;
  if (patch.closed_message !== undefined) cleanPatch.closed_message = patch.closed_message;
  if (patch.admin_pin !== undefined) cleanPatch.admin_pin = patch.admin_pin;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("store_settings")
        .update(cleanPatch)
        .eq("id", 1)
        .select("*")
        .single();
      if (!error && data) {
        return sanitizePublicSettings(data as StoreSettings);
      }
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (
          msg.includes("categories") ||
          msg.includes("delivery_zones") ||
          msg.includes("burgers_section_title") ||
          msg.includes("auto_schedule") ||
          msg.includes("weekly_schedule") ||
          msg.includes("manual_override_until") ||
          error.code === "42703" ||
          error.code === "PGRST204"
        ) {
          throw new Error(
            "Falta ejecutar el archivo schema.sql actualizado en Supabase para guardar esta configuración."
          );
        }
        throw dbError(error);
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const nextZones =
      patch.delivery_zones !== undefined
        ? normalizeDeliveryZones(patch.delivery_zones)
        : normalizeDeliveryZones(db.settings.delivery_zones);
    db.settings = {
      ...db.settings,
      ...(patch as Partial<StoreSettings>),
      delivery_zones: nextZones,
      delivery_fee:
        patch.delivery_fee !== undefined
          ? patch.delivery_fee
          : patch.delivery_zones !== undefined
            ? nextZones[0]?.price ?? db.settings.delivery_fee
            : db.settings.delivery_fee,
      burgers_section_title:
        sanitizeText(patch.burgers_section_title ?? db.settings.burgers_section_title, 60) ||
        "Hamburguesas",
      categories: normalizeCategories(patch.categories ?? db.settings.categories),
      weekly_schedule: normalizeWeeklySchedule(patch.weekly_schedule ?? db.settings.weekly_schedule),
      updated_at: now,
    };
    await writeLocalDb(db);
    return sanitizePublicSettings(db.settings);
  });
}

export interface UpdateProductInput {
  is_available?: boolean;
  name?: string;
  category?: ProductCategory;
  bread?: string | null;
  description?: string;
  imageDataUrl?: string | null;
  variants?: ProductVariant[];
  includes_fries?: boolean | null;
  ingredients?: ProductIngredientModule[] | null;
  combo_items?: ComboComponentItem[] | null;
  trays_per_unit?: number | null;
  extra_supplies?: ProductSupplyItem[] | null;
}

function sanitizeSupplyItems(items?: ProductSupplyItem[] | null): ProductSupplyItem[] | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const cleaned = items
    .map((entry) => ({
      name: sanitizeText(entry?.name, 40),
      quantity: Math.max(0, Math.min(50, Math.floor(Number(entry?.quantity) || 0))),
    }))
    .filter((entry) => entry.name.length > 0 && entry.quantity > 0);
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizeIngredientModules(
  items?: ProductIngredientModule[] | null
): ProductIngredientModule[] | null {
  if (!Array.isArray(items)) return null;
  return items
    .map((entry, idx) => {
      const name = sanitizeText(entry?.name, 50);
      const id = sanitizeText(entry?.id, 50) || slugifyName(name) || `mod-${idx + 1}`;
      const isCheddar = Boolean(entry?.isCheddarSlices || /cheddar/i.test(name));
      return {
        id,
        name,
        quantity: Math.max(0, Math.min(20, Math.floor(Number(entry?.quantity) || 0))),
        scaleWithPatties: Boolean(entry?.scaleWithPatties),
        isCheddarSlices: isCheddar,
        removableByCustomer: entry?.removableByCustomer !== false,
      };
    })
    .filter((entry) => entry.name.length > 0 && entry.quantity > 0);
}

export async function updateProduct(
  id: string,
  patch: UpdateProductInput
): Promise<Product | null> {
  const cleanPatch: Record<string, unknown> = {};
  const state = await getAppState();
  const currentProduct = state.products.find((p) => p.id === id) ?? null;

  if (typeof patch.is_available === "boolean") {
    cleanPatch.is_available = patch.is_available;
  }
  if (typeof patch.name === "string") {
    const cleanName = sanitizeText(patch.name, 80);
    if (!cleanName) throw new Error("El nombre del plato no puede quedar vacío.");
    cleanPatch.name = cleanName;
  }
  if (typeof patch.description === "string") {
    const cleanDesc = sanitizeText(patch.description, 400);
    if (!cleanDesc) throw new Error("La descripción no puede quedar vacía.");
    cleanPatch.description = cleanDesc;
  }

  const targetCategory =
    typeof patch.category === "string" && patch.category.trim()
      ? sanitizeText(patch.category, 60)
      : currentProduct?.category ?? "titulares";

  if (typeof patch.category === "string" && patch.category.trim()) {
    const valid =
      targetCategory === "combos" ||
      state.settings.categories.some((c) => c.id === targetCategory);
    if (!valid) {
      throw new Error("La categoría destino no existe.");
    }
    cleanPatch.category = targetCategory;
  }

  if (patch.bread !== undefined) {
    cleanPatch.bread = patch.bread ? sanitizeText(patch.bread, 60) : null;
  }

  if (patch.imageDataUrl !== undefined) {
    cleanPatch.image_url = await persistProductImage(id, targetCategory, patch.imageDataUrl);
  }

  if (Array.isArray(patch.variants)) {
    const cleanVariants = patch.variants
      .filter((v) => Number.isFinite(v.price) && v.price > 0)
      .map((v) => ({
        id: sanitizeText(v.id, 30) || "unico",
        label: sanitizeText(v.label, 30) || "Precio",
        patties: Math.max(0, Math.min(20, Math.floor(Number(v.patties) || 0))),
        price: Math.round(v.price),
        compareAtPrice:
          v.compareAtPrice && Number.isFinite(v.compareAtPrice) && v.compareAtPrice > 0
            ? Math.round(v.compareAtPrice)
            : null,
      }));
    if (cleanVariants.length === 0) {
      throw new Error("Indicá al menos una variante con precio mayor a 0.");
    }
    cleanPatch.variants = cleanVariants;
  }

  if (patch.includes_fries !== undefined) {
    cleanPatch.includes_fries =
      typeof patch.includes_fries === "boolean" ? patch.includes_fries : null;
  }

  if (patch.ingredients !== undefined) {
    cleanPatch.ingredients = sanitizeIngredientModules(patch.ingredients);
  }

  if (patch.combo_items !== undefined) {
    cleanPatch.combo_items =
      Array.isArray(patch.combo_items) && patch.combo_items.length > 0
        ? patch.combo_items.map((ci) => ({
            productId: sanitizeText(ci.productId, 80) || "item",
            name: sanitizeText(ci.name, 80) || "Producto",
            category: sanitizeText(ci.category, 60) || "titulares",
            bread: ci.bread ? sanitizeText(ci.bread, 60) : null,
            variantId: sanitizeText(ci.variantId, 40) || "unico",
            variantLabel: sanitizeText(ci.variantLabel, 40) || "Precio",
            patties: Math.max(0, Math.min(12, Math.floor(Number(ci.patties) || 0))),
            quantity: Math.max(1, Math.min(20, Math.floor(Number(ci.quantity) || 1))),
          }))
        : null;
  }

  if (patch.trays_per_unit !== undefined) {
    cleanPatch.trays_per_unit =
      typeof patch.trays_per_unit === "number" && Number.isFinite(patch.trays_per_unit)
        ? Math.max(0, Math.min(20, Math.floor(patch.trays_per_unit)))
        : null;
  }

  if (patch.extra_supplies !== undefined) {
    cleanPatch.extra_supplies = sanitizeSupplyItems(patch.extra_supplies);
  }

  if (Object.keys(cleanPatch).length === 0) {
    return currentProduct;
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("products")
        .update(cleanPatch)
        .eq("id", id)
        .select("*")
        .maybeSingle();
      if (!error && data) return data as Product;
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (
          msg.includes("includes_fries") ||
          msg.includes("ingredients") ||
          msg.includes("trays_per_unit") ||
          msg.includes("extra_supplies") ||
          msg.includes("combo_items") ||
          error.code === "42703" ||
          error.code === "PGRST204"
        ) {
          throw new Error(
            "Ejecutá el archivo schema.sql actualizado en Supabase para guardar la receta modular e insumos."
          );
        }
        throw dbError(error);
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const idx = db.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    db.products[idx] = {
      ...db.products[idx],
      ...(cleanPatch as Partial<Product>),
    };
    await writeLocalDb(db);
    return db.products[idx];
  });
}

export async function deleteProduct(id: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("products")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      if (error) throw dbError(error);
      return Boolean(data);
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== id);
    if (db.products.length === before) return false;
    await writeLocalDb(db);
    return true;
  });
}

export async function restoreProduct(productSnapshot: Product): Promise<Product> {
  const cleanProduct = sanitizeProductSnapshot(productSnapshot);

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("products")
        .upsert(cleanProduct, { onConflict: "id" })
        .select("*")
        .single();
      if (!error && data) return data as Product;
      if (
        error &&
        (error.message?.toLowerCase().includes("includes_fries") ||
          error.message?.toLowerCase().includes("ingredients"))
      ) {
        const legacy: Record<string, unknown> = { ...cleanProduct };
        delete legacy.includes_fries;
        delete legacy.ingredients;
        const retry = await supabase
          .from("products")
          .upsert(legacy, { onConflict: "id" })
          .select("*")
          .single();
        if (!retry.error && retry.data) return retry.data as Product;
        if (retry.error) throw dbError(retry.error);
      }
      if (error) throw dbError(error);
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.products = db.products.filter((p) => p.id !== cleanProduct.id);
    db.products.push(cleanProduct);
    db.products.sort((a, b) => a.sort_order - b.sort_order);
    await writeLocalDb(db);
    return cleanProduct;
  });
}

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "item"
  );
}

const DEFAULT_BURGER_IMAGE =
  "https://xgarwadckjhnvhbzxxup.supabase.co/storage/v1/object/public/imagenesBurguers/burgers/nico-paz.jpg";
const DEFAULT_PAPAS_IMAGE =
  "https://xgarwadckjhnvhbzxxup.supabase.co/storage/v1/object/public/imagenesBurguers/papas/papas-fritas.jpg";

async function persistProductImage(
  slug: string,
  category: ProductCategory,
  imageDataUrl?: string | null
): Promise<string> {
  const safeImage = validateSafeImageInput(imageDataUrl);
  if (!safeImage) {
    return category === "papas" ? DEFAULT_PAPAS_IMAGE : DEFAULT_BURGER_IMAGE;
  }

  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(safeImage);
  if (!match) {
    return safeImage;
  }

  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;
  const buffer = Buffer.from(match[2], "base64");
  if (!hasValidImageSignature(buffer, ext) || buffer.length > 5_500_000) {
    throw new Error("El archivo no es una imagen PNG, JPG o WebP válida.");
  }
  const filename = `${slug}-${Date.now()}.${ext}`;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { error: uploadErr } = await supabase.storage
        .from("imagenesBurguers")
        .upload(`uploads/${filename}`, buffer, { contentType, upsert: true });
      if (!uploadErr) {
        const { data: pub } = supabase.storage
          .from("imagenesBurguers")
          .getPublicUrl(`uploads/${filename}`);
        if (pub?.publicUrl) return pub.publicUrl;
      }
    }
    return safeImage;
  }

  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    return `/images/uploads/${filename}`;
  } catch {
    return safeImage;
  }
}

export async function createProduct(input: {
  name: string;
  category: ProductCategory;
  bread: string | null;
  description: string;
  imageDataUrl?: string | null;
  variants: ProductVariant[];
  includes_fries?: boolean | null;
  ingredients?: ProductIngredientModule[] | null;
  combo_items?: ComboComponentItem[] | null;
  trays_per_unit?: number | null;
  extra_supplies?: ProductSupplyItem[] | null;
}): Promise<Product> {
  const validVariants = input.variants
    .filter((v) => Number.isFinite(v.price) && v.price > 0)
    .map((v) => ({
      id: sanitizeText(v.id, 30) || "unico",
      label: sanitizeText(v.label, 30) || "Precio",
      patties: Math.max(0, Math.min(20, Math.floor(Number(v.patties) || 0))),
      price: Math.round(v.price),
      compareAtPrice: v.compareAtPrice ?? null,
    }));

  if (validVariants.length === 0) {
    throw new Error("Indicá al menos un precio mayor a 0.");
  }

  const state = await getAppState();
  const isCombo = input.category === "combos";
  const catConfig = state.settings.categories.find((c) => c.id === input.category);
  if (!isCombo && !catConfig) {
    throw new Error("La categoría seleccionada no existe.");
  }

  const cleanName = sanitizeText(input.name, 80);
  const cleanDescription = sanitizeText(input.description, 400);
  if (!cleanName || !cleanDescription) {
    throw new Error("Completá el nombre y descripción.");
  }

  const cleanComboItems: ComboComponentItem[] | null =
    isCombo && Array.isArray(input.combo_items) && input.combo_items.length > 0
      ? input.combo_items.map((ci) => ({
          productId: sanitizeText(ci.productId, 80) || "item",
          name: sanitizeText(ci.name, 80) || "Producto",
          category: sanitizeText(ci.category, 60) || "titulares",
          bread: ci.bread ? sanitizeText(ci.bread, 60) : null,
          variantId: sanitizeText(ci.variantId, 40) || "unico",
          variantLabel: sanitizeText(ci.variantLabel, 40) || "Precio",
          patties: Math.max(0, Math.min(12, Math.floor(Number(ci.patties) || 0))),
          quantity: Math.max(1, Math.min(20, Math.floor(Number(ci.quantity) || 1))),
        }))
      : null;

  const cleanIngredients = sanitizeIngredientModules(input.ingredients);
  const cleanIncludesFries =
    typeof input.includes_fries === "boolean" ? input.includes_fries : null;
  const cleanTrays =
    typeof input.trays_per_unit === "number" && Number.isFinite(input.trays_per_unit)
      ? Math.max(0, Math.min(20, Math.floor(input.trays_per_unit)))
      : null;
  const cleanExtraSupplies = sanitizeSupplyItems(input.extra_supplies);

  const baseSlug = slugifyName(cleanName);
  const uniqueId = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  const imageUrl = await persistProductImage(uniqueId, input.category, input.imageDataUrl);
  const maxOrder = state.products.reduce((max, p) => Math.max(max, p.sort_order), 0);

  const resolvedBread = isCombo
    ? input.bread
      ? sanitizeText(input.bread, 60)
      : null
    : input.bread === null
      ? null
      : input.bread?.trim()
        ? sanitizeText(input.bread, 60)
        : catConfig?.pricing_mode === "single"
          ? null
          : "Pan Brioche";

  const product: Product = {
    id: uniqueId,
    slug: uniqueId,
    name: cleanName,
    category: input.category,
    bread: resolvedBread,
    description: cleanDescription,
    image_url: imageUrl,
    variants: validVariants,
    ...(cleanIncludesFries !== null ? { includes_fries: cleanIncludesFries } : {}),
    ...(cleanIngredients !== null ? { ingredients: cleanIngredients } : {}),
    ...(cleanComboItems ? { combo_items: cleanComboItems } : {}),
    ...(cleanTrays !== null ? { trays_per_unit: cleanTrays } : {}),
    ...(cleanExtraSupplies ? { extra_supplies: cleanExtraSupplies } : {}),
    is_available: true,
    sort_order: isCombo ? 0 : maxOrder + 1,
  };

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("products")
        .insert(product)
        .select("*")
        .single();
      if (!error && data) return data as Product;
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (
          msg.includes("includes_fries") ||
          msg.includes("ingredients")
        ) {
          const legacyProduct: Record<string, unknown> = { ...product };
          delete legacyProduct.includes_fries;
          delete legacyProduct.ingredients;
          const retry = await supabase
            .from("products")
            .insert(legacyProduct)
            .select("*")
            .single();
          if (!retry.error && retry.data) return retry.data as Product;
        }
        if (
          error.code === "23514" ||
          msg.includes("combo_items") ||
          msg.includes("trays_per_unit") ||
          msg.includes("extra_supplies") ||
          error.code === "42703" ||
          error.code === "PGRST204"
        ) {
          throw new Error(
            "Ejecutá primero el archivo schema.sql actualizado en Supabase para habilitar combos e insumos."
          );
        }
        throw dbError(error);
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.products.push(product);
    await writeLocalDb(db);
    return product;
  });
}

export async function createCategory(input: {
  name: string;
  pricing_mode: CategoryPricingMode;
}): Promise<CategoryConfig[]> {
  const cleanName = sanitizeText(input.name, 40);
  if (cleanName.length < 2) {
    throw new Error("El nombre de la categoría debe tener al menos 2 caracteres.");
  }
  if (cleanName.toLowerCase() === "hamburguesas" || cleanName.toLowerCase() === "combos") {
    throw new Error("Ese nombre de categoría está reservado por el sistema.");
  }

  const state = await getAppState();
  const exists = state.settings.categories.some(
    (c) => c.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (exists) {
    throw new Error("Ya existe una categoría con ese nombre.");
  }

  const baseId = slugifyName(cleanName);
  const collision =
    baseId === "titulares" ||
    baseId === "combos" ||
    state.settings.categories.some((c) => c.id === baseId);
  const newId = collision ? `${baseId}-${Date.now().toString().slice(-3)}` : baseId;

  const maxOrder = state.settings.categories.reduce(
    (max, c) => Math.max(max, c.sort_order),
    0
  );

  const nextCategories: CategoryConfig[] = [
    ...state.settings.categories,
    {
      id: newId,
      name: cleanName,
      pricing_mode: input.pricing_mode === "single" ? "single" : "burgers",
      is_system: false,
      sort_order: maxOrder + 1,
    },
  ];

  const updated = await updateStoreSettings({ categories: nextCategories });
  return updated.categories;
}

export async function reorderCategories(orderedIds: string[]): Promise<CategoryConfig[]> {
  const state = await getAppState();
  const current = state.settings.categories;
  const byId = new Map(current.map((c) => [c.id, c]));

  const nextList: CategoryConfig[] = [];
  const added = new Set<string>();

  for (const rawId of orderedIds) {
    const id = sanitizeText(rawId, 60);
    const cat = byId.get(id);
    if (cat && !added.has(id)) {
      nextList.push(cat);
      added.add(id);
    }
  }

  for (const cat of current) {
    if (!added.has(cat.id)) {
      nextList.push(cat);
      added.add(cat.id);
    }
  }

  const reindexed = nextList.map((cat, idx) => ({
    ...cat,
    sort_order: idx + 1,
  }));

  const updated = await updateStoreSettings({ categories: reindexed });
  return updated.categories;
}

export async function deleteCategory(
  categoryId: string
): Promise<{ categories: CategoryConfig[] }> {
  const cleanId = sanitizeText(categoryId, 60);
  const state = await getAppState();
  const target = state.settings.categories.find((c) => c.id === cleanId);
  if (!target) {
    throw new Error("Categoría no encontrada.");
  }
  if (target.is_system || target.id === "titulares") {
    throw new Error("La categoría Hamburguesas es fija y no se puede eliminar.");
  }

  const nextCategories = state.settings.categories
    .filter((c) => c.id !== cleanId)
    .map((c, idx) => ({ ...c, sort_order: idx + 1 }));

  const updated = await updateStoreSettings({ categories: nextCategories });
  return { categories: updated.categories };
}

function getArgentinaDateKey(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function buildClosureFromOrders(openOrders: Order[], products: Product[]): CashClosure {
  const now = new Date().toISOString();

  let totalAmount = 0;
  let cashAmount = 0;
  let transferAmount = 0;
  let deliveryFeesTotal = 0;

  for (const order of openOrders) {
    totalAmount += order.total;
    if (order.payment_method === "cash") {
      cashAmount += order.total;
    } else {
      transferAmount += order.total;
    }
    deliveryFeesTotal += order.delivery_fee || 0;
  }

  return {
    id: `CAJA-${Date.now().toString().slice(-6)}`,
    closed_at: now,
    date_key: getArgentinaDateKey(now),
    orders_count: openOrders.length,
    total_amount: totalAmount,
    cash_amount: cashAmount,
    transfer_amount: transferAmount,
    delivery_fees_total: deliveryFeesTotal,
    items_summary: buildItemsSummaryFromOrders(openOrders),
    orders_detail: openOrders.map((o) => ({
      code: o.code,
      customer_name: o.customer_name,
      customer_phone: o.customer_phone,
      payment_method: o.payment_method,
      fulfillment_type: o.fulfillment_type,
      delivery_zone_id: o.delivery_zone_id ?? null,
      delivery_zone_name: o.delivery_zone_name ?? null,
      address: o.address,
      address_notes: o.address_notes,
      subtotal: o.subtotal,
      delivery_fee: o.delivery_fee,
      cash_tendered: o.cash_tendered,
      total: o.total,
      created_at: o.created_at,
      items: o.items,
    })),
    supplies_summary: calculateSuppliesSummary(openOrders, products),
  };
}

export async function createCashClosure(): Promise<CashClosure> {
  const state = await getAppState();

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data: openRows, error: fetchErr } = await supabase
        .from("orders")
        .select("*")
        .eq("status", "completed")
        .is("closure_id", null);

      if (!fetchErr && openRows) {
        const openOrders = openRows as Order[];
        if (openOrders.length === 0) {
          throw new Error("No hay pedidos entregados pendientes de cierre de caja.");
        }
        const closure = buildClosureFromOrders(openOrders, state.products);
        let { error: insertErr } = await supabase.from("cash_closures").insert(closure);
        if (insertErr) {
          const msg = insertErr.message?.toLowerCase() ?? "";
          if (
            msg.includes("supplies_summary") ||
            insertErr.code === "42703" ||
            insertErr.code === "PGRST204"
          ) {
            const { supplies_summary: _omit, ...legacyClosure } = closure;
            void _omit;
            const retry = await supabase.from("cash_closures").insert(legacyClosure);
            insertErr = retry.error;
          }
        }
        if (!insertErr) {
          const codes = openOrders.map((o) => o.code);
          await supabase
            .from("orders")
            .update({ closure_id: closure.id })
            .in("code", codes);
          return closure;
        }
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const openOrders = db.orders.filter(
      (o) => o.status === "completed" && !o.closure_id
    );
    if (openOrders.length === 0) {
      throw new Error("No hay pedidos entregados pendientes de cierre de caja.");
    }

    const closure = buildClosureFromOrders(openOrders, db.products);
    for (const order of openOrders) {
      order.closure_id = closure.id;
    }
    db.cash_closures.unshift(closure);
    await writeLocalDb(db);
    return closure;
  });
}

/**
 * Política de privacidad: a los `days` días se borran nombre, teléfono y dirección de los pedidos
 * y del detalle de los cierres de caja. Productos e importes se conservan (contabilidad).
 * Pensada para correr una vez por día (Vercel Cron).
 */
export async function anonymizeOldCustomerData(
  days: number = CUSTOMER_DATA_RETENTION_DAYS
): Promise<{ orders: number; closures: number }> {
  const cutoff = retentionCutoff(Date.now(), days);
  let orders = 0;
  let closures = 0;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data: oldOrders, error } = await supabase
        .from("orders")
        .select("id, customer_name, customer_phone, address")
        .lt("updated_at", cutoff)
        .limit(1000);
      if (error) throw new Error("No se pudo leer los pedidos para la limpieza.");
      const ids = (oldOrders ?? []).filter((o) => hasPersonalData(o)).map((o) => o.id as string);
      if (ids.length > 0) {
        const { error: upErr } = await supabase
          .from("orders")
          .update({
            customer_name: ANONYMOUS_CUSTOMER_NAME,
            customer_phone: "",
            address: null,
            address_notes: null,
            whatsapp_message: ANONYMIZED_MESSAGE,
          })
          .in("id", ids);
        if (upErr) throw new Error("No se pudo anonimizar los pedidos.");
        orders = ids.length;
      }

      const { data: oldClosures, error: clErr } = await supabase
        .from("cash_closures")
        .select("id, orders_detail")
        .lt("closed_at", cutoff)
        .limit(500);
      if (clErr) throw new Error("No se pudo leer los cierres para la limpieza.");
      for (const closure of oldClosures ?? []) {
        const detail = (closure.orders_detail ?? []) as CashClosureOrderDetail[];
        if (!detail.some((d) => hasPersonalData(d))) continue;
        const { error: upErr } = await supabase
          .from("cash_closures")
          .update({ orders_detail: detail.map(anonymizeClosureDetail) })
          .eq("id", closure.id);
        if (upErr) throw new Error("No se pudo anonimizar un cierre de caja.");
        closures += 1;
      }
      return { orders, closures };
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.orders = db.orders.map((o) => {
      if (o.updated_at >= cutoff || !hasPersonalData(o)) return o;
      orders += 1;
      return anonymizeOrder(o);
    });
    db.cash_closures = db.cash_closures.map((c) => {
      if (c.closed_at >= cutoff || !c.orders_detail.some((d) => hasPersonalData(d))) return c;
      closures += 1;
      return { ...c, orders_detail: c.orders_detail.map(anonymizeClosureDetail) };
    });
    if (orders > 0 || closures > 0) await writeLocalDb(db);
    return { orders, closures };
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// Reportes de problemas
// ─────────────────────────────────────────────────────────────────────────────

/** La tabla `error_reports` todavía no existe (falta correr `supabase/schema.sql`). */
export class ErrorReportsUnavailableError extends Error {
  constructor() {
    super("Falta ejecutar el schema.sql actualizado en Supabase (tabla error_reports).");
  }
}

const REPORT_LIST_COLUMNS =
  "id, number, created_at, origin, kind, urgency, description, order_code, context, has_screenshot, fingerprint, status, note, resolved_at";

function isMissingReportsTable(error: { message?: string; code?: string } | null | undefined) {
  const msg = error?.message?.toLowerCase() ?? "";
  return (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    (msg.includes("error_reports") && (msg.includes("does not exist") || msg.includes("schema cache")))
  );
}

function reportCode(number: number): string {
  return `R-${number}`;
}

function rowToReport(row: Record<string, unknown>, withScreenshot = false): ErrorReport {
  const number = Number(row.number) || 0;
  const screenshot = typeof row.screenshot === "string" ? row.screenshot : null;
  return {
    id: String(row.id),
    number,
    code: reportCode(number),
    created_at: String(row.created_at),
    origin: (row.origin as ErrorReportOrigin) ?? "panel",
    kind: (row.kind as ErrorReportKind) ?? "bug",
    urgency: row.urgency === "high" ? "high" : "low",
    description: String(row.description ?? ""),
    order_code: (row.order_code as string | null) ?? null,
    context: (row.context as ErrorReportContext) ?? {},
    has_screenshot: typeof row.has_screenshot === "boolean" ? row.has_screenshot : Boolean(screenshot),
    ...(withScreenshot ? { screenshot } : {}),
    fingerprint: (row.fingerprint as string | null) ?? null,
    status: row.status === "resolved" ? "resolved" : "open",
    note: (row.note as string | null) ?? null,
    resolved_at: (row.resolved_at as string | null) ?? null,
  };
}

function sanitizeReportContext(raw: unknown): ErrorReportContext {
  const ctx = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const errors = Array.isArray(ctx.recent_errors)
    ? ctx.recent_errors.map((e) => sanitizeText(e, 300)).filter(Boolean).slice(0, 5)
    : [];
  const clean: ErrorReportContext = {
    section: sanitizeText(ctx.section, 60) || undefined,
    path: sanitizeReportPath(ctx.path) || undefined,
    user_agent: sanitizeText(ctx.user_agent, 300) || undefined,
    viewport: sanitizeText(ctx.viewport, 20) || undefined,
    recent_errors: errors.length ? errors : undefined,
    route: sanitizeText(ctx.route, 120) || undefined,
    app_version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local",
  };
  return Object.fromEntries(
    Object.entries(clean).filter(([, v]) => v !== undefined)
  ) as ErrorReportContext;
}

/** Valida la captura: data URL PNG/JPG/WebP con firma de bytes real y tamaño acotado. */
function sanitizeScreenshot(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") throw new Error("La captura no es una imagen válida.");
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(raw.trim());
  if (!match) throw new Error("La captura no es una imagen válida.");
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > MAX_SCREENSHOT_BYTES) {
    throw new Error("La captura es demasiado grande.");
  }
  if (!hasValidImageSignature(buffer, ext)) {
    throw new Error("La captura no es una imagen PNG, JPG o WebP válida.");
  }
  return raw.trim();
}

export interface CreateErrorReportInput {
  origin: ErrorReportOrigin;
  kind: unknown;
  urgency?: unknown;
  description: unknown;
  order_code?: unknown;
  context?: unknown;
  screenshot?: unknown;
  fingerprint?: string | null;
}

export async function createErrorReport(input: CreateErrorReportInput): Promise<ErrorReport> {
  const kind: ErrorReportKind = isReportKind(input.kind) ? input.kind : "bug";
  if (!isReportKind(input.kind)) throw new Error("Tipo de reporte inválido.");
  const description = sanitizeText(input.description, MAX_REPORT_DESCRIPTION);
  if (description.length < 3) throw new Error("Contá brevemente qué pasó.");
  const urgency: ErrorReportUrgency = input.urgency === "high" ? "high" : "low";
  const orderCodeRaw = sanitizeText(input.order_code, 20).toUpperCase().replace(/^#/, "");
  const order_code = /^CB-?\d{1,9}$/.test(orderCodeRaw)
    ? orderCodeRaw.replace(/^CB-?/, "CB-")
    : /^\d{1,9}$/.test(orderCodeRaw)
      ? `CB-${orderCodeRaw}`
      : null;
  const context = sanitizeReportContext(input.context);
  const screenshot = sanitizeScreenshot(input.screenshot);
  const now = new Date().toISOString();
  const base = {
    created_at: now,
    origin: input.origin,
    kind,
    urgency,
    description,
    order_code,
    context,
    screenshot,
    fingerprint: input.fingerprint ?? null,
    status: "open" as ErrorReportStatus,
    note: null,
    resolved_at: null,
  };

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("error_reports")
        .insert(base)
        .select(REPORT_LIST_COLUMNS)
        .single();
      if (!error && data) return rowToReport(data as Record<string, unknown>);
      if (isMissingReportsTable(error)) throw new ErrorReportsUnavailableError();
      throw dbError(error);
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.lastReportNumber = (db.lastReportNumber || 0) + 1;
    const report = {
      ...base,
      id: crypto.randomUUID(),
      number: db.lastReportNumber,
      code: reportCode(db.lastReportNumber),
      has_screenshot: Boolean(screenshot),
    } as ErrorReport;
    db.error_reports = [report, ...(db.error_reports ?? [])];
    await writeLocalDb(db);
    return rowToReport(report as unknown as Record<string, unknown>);
  });
}

export async function listErrorReports(limit = 100): Promise<ErrorReport[]> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("error_reports")
        .select(REPORT_LIST_COLUMNS)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (!error && data) return (data as Record<string, unknown>[]).map((r) => rowToReport(r));
      if (isMissingReportsTable(error)) throw new ErrorReportsUnavailableError();
      throw dbError(error);
    }
  }
  const db = await readLocalDb();
  return (db.error_reports ?? [])
    .slice(0, limit)
    .map((r) => rowToReport(r as unknown as Record<string, unknown>));
}

function parseReportNumber(code: string): number | null {
  const m = /^R-?(\d{1,12})$/i.exec(code.trim());
  return m ? Number(m[1]) : null;
}

export async function getErrorReport(code: string): Promise<ErrorReport | null> {
  const number = parseReportNumber(code);
  if (number === null) return null;
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("error_reports")
        .select(`${REPORT_LIST_COLUMNS}, screenshot`)
        .eq("number", number)
        .maybeSingle();
      if (error) {
        if (isMissingReportsTable(error)) throw new ErrorReportsUnavailableError();
        throw dbError(error);
      }
      return data ? rowToReport(data as Record<string, unknown>, true) : null;
    }
  }
  const db = await readLocalDb();
  const found = (db.error_reports ?? []).find((r) => r.number === number);
  return found ? rowToReport(found as unknown as Record<string, unknown>, true) : null;
}

export async function updateErrorReport(
  code: string,
  patch: { status?: unknown; note?: unknown }
): Promise<ErrorReport | null> {
  const number = parseReportNumber(code);
  if (number === null) return null;
  const clean: Record<string, unknown> = {};
  if (patch.status === "open" || patch.status === "resolved") {
    clean.status = patch.status;
    clean.resolved_at = patch.status === "resolved" ? new Date().toISOString() : null;
  }
  if (patch.note !== undefined) clean.note = sanitizeText(patch.note, 500) || null;
  if (Object.keys(clean).length === 0) throw new Error("Sin cambios válidos.");

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("error_reports")
        .update(clean)
        .eq("number", number)
        .select(REPORT_LIST_COLUMNS)
        .maybeSingle();
      if (error) {
        if (isMissingReportsTable(error)) throw new ErrorReportsUnavailableError();
        throw dbError(error);
      }
      return data ? rowToReport(data as Record<string, unknown>) : null;
    }
  }
  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const found = (db.error_reports ?? []).find((r) => r.number === number);
    if (!found) return null;
    Object.assign(found, clean);
    await writeLocalDb(db);
    return rowToReport(found as unknown as Record<string, unknown>);
  });
}

/** Errores repetidos del servidor se agrupan: 1 reporte por tipo de error cada 30 minutos. */
const SYSTEM_ERROR_DEDUPE_MS = 30 * 60 * 1000;
const recentSystemErrors = new Map<string, number>();

export async function recordSystemError(detail: string, where: string): Promise<boolean> {
  try {
    const message = detail.replace(/\s+/g, " ").trim().slice(0, 400) || "Error desconocido";
    const fingerprint = crypto
      .createHash("sha256")
      .update(`${where}|${message.replace(/\d+/g, "#")}`)
      .digest("hex")
      .slice(0, 16);
    const now = Date.now();
    const last = recentSystemErrors.get(fingerprint);
    if (last && now - last < SYSTEM_ERROR_DEDUPE_MS) return false;
    recentSystemErrors.set(fingerprint, now);
    if (recentSystemErrors.size > 200) recentSystemErrors.clear();

    const since = new Date(now - SYSTEM_ERROR_DEDUPE_MS).toISOString();
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseServerClient();
      if (supabase) {
        const { data } = await supabase
          .from("error_reports")
          .select("id")
          .eq("fingerprint", fingerprint)
          .gte("created_at", since)
          .limit(1);
        if (data && data.length > 0) return false;
      }
    } else {
      const db = await readLocalDb();
      if ((db.error_reports ?? []).some((r) => r.fingerprint === fingerprint && r.created_at >= since)) {
        return false;
      }
    }
    await createErrorReport({
      origin: "sistema",
      kind: "system",
      urgency: "low",
      description: message,
      context: { route: where.slice(0, 120) },
      fingerprint,
    });
    return true;
  } catch {
    // Nunca romper la respuesta original por no poder registrar el error.
    return false;
  }
}

setSystemErrorReporter((detail, where) => {
  void recordSystemError(detail, where);
});

/** Borra reportes resueltos hace más de 90 días y cualquier reporte de más de 180 días. */
export async function purgeOldErrorReports(
  days: number = ERROR_REPORT_RETENTION_DAYS,
  now: number = Date.now()
): Promise<number> {
  const resolvedCutoff = new Date(now - days * 86_400_000).toISOString();
  const hardCutoff = new Date(now - days * 2 * 86_400_000).toISOString();
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const a = await supabase
        .from("error_reports")
        .delete()
        .eq("status", "resolved")
        .lt("resolved_at", resolvedCutoff)
        .select("id");
      if (a.error) {
        if (isMissingReportsTable(a.error)) return 0;
        throw dbError(a.error);
      }
      const b = await supabase.from("error_reports").delete().lt("created_at", hardCutoff).select("id");
      if (b.error) throw dbError(b.error);
      return (a.data?.length ?? 0) + (b.data?.length ?? 0);
    }
  }
  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const before = db.error_reports?.length ?? 0;
    db.error_reports = (db.error_reports ?? []).filter(
      (r) =>
        r.created_at >= hardCutoff &&
        !(r.status === "resolved" && r.resolved_at && r.resolved_at < resolvedCutoff)
    );
    const removed = before - db.error_reports.length;
    if (removed > 0) await writeLocalDb(db);
    return removed;
  });
}
