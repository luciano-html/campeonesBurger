import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { INITIAL_PRODUCTS, INITIAL_SETTINGS } from "@/data/initial-catalog";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase-client";
import { buildWhatsappMessage } from "@/lib/whatsapp";
import type {
  AppStateSnapshot,
  CashClosure,
  CashClosureItemSummary,
  FulfillmentType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductVariant,
  StoreSettings,
} from "@/types/domain";

interface LocalDbSchema {
  settings: StoreSettings;
  products: Product[];
  orders: Order[];
  cash_closures: CashClosure[];
  lastOrderNumber: number;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "demo-db.json");
const UPLOADS_DIR = path.join(process.cwd(), "public", "images", "uploads");

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

function mergeMissingSimpleVariants(products: Product[]): { products: Product[]; changed: boolean } {
  let changed = false;
  const initialMap = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
  const merged = products.map((product) => {
    if (product.category === "papas") return product;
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
  return { products: merged, changed };
}

async function readLocalDb(): Promise<LocalDbSchema> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as LocalDbSchema;
    const rawProducts = parsed.products?.length ? parsed.products : INITIAL_PRODUCTS;
    const { products, changed } = mergeMissingSimpleVariants(rawProducts);
    const db: LocalDbSchema = {
      settings: { ...INITIAL_SETTINGS, ...parsed.settings },
      products,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      cash_closures: Array.isArray(parsed.cash_closures) ? parsed.cash_closures : [],
      lastOrderNumber: parsed.lastOrderNumber || 100,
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
      lastOrderNumber: 100,
      updatedAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(seed, null, 2), "utf-8");
    return seed;
  }
}

async function writeLocalDb(db: LocalDbSchema): Promise<void> {
  db.updatedAt = new Date().toISOString();
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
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
    await supabase.from("store_settings").upsert(INITIAL_SETTINGS);
  }

  const { count } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true });

  if (!count || count === 0) {
    await supabase.from("products").upsert(INITIAL_PRODUCTS);
  }
}

export async function getAppState(): Promise<AppStateSnapshot> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      try {
        await ensureSupabaseSeeded();
        const [settingsRes, productsRes, ordersRes, closuresRes] = await Promise.all([
          supabase.from("store_settings").select("*").eq("id", 1).single(),
          supabase.from("products").select("*").order("sort_order", { ascending: true }),
          supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(120),
          supabase
            .from("cash_closures")
            .select("*")
            .order("closed_at", { ascending: false })
            .limit(60),
        ]);

        if (!settingsRes.error && !productsRes.error && !ordersRes.error) {
          return {
            mode: "supabase",
            settings: { ...INITIAL_SETTINGS, ...(settingsRes.data as StoreSettings) },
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
        // Fallback automático a respaldo local en servidor si falla conexión cloud durante la demo
      }
    }
  }

  const db = await readLocalDb();
  return {
    mode: "local",
    settings: db.settings,
    products: [...db.products].sort((a, b) => a.sort_order - b.sort_order),
    orders: [...db.orders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    cash_closures: [...db.cash_closures].sort(
      (a, b) => new Date(b.closed_at).getTime() - new Date(a.closed_at).getTime()
    ),
    updatedAt: db.updatedAt,
  };
}

export interface CreateOrderInput {
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  address?: string | null;
  address_notes?: string | null;
  payment_method: PaymentMethod;
  cash_tendered?: number | null;
  items: Array<{
    productId: string;
    variantId: string;
    quantity: number;
    comment?: string;
  }>;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const state = await getAppState();
  const settings = state.settings;
  if (!settings.is_open) {
    throw new Error("El local está cerrado en este momento. No se reciben pedidos.");
  }

  const productsMap = new Map(state.products.map((p) => [p.id, p]));

  const resolvedItems: OrderItem[] = [];
  for (const reqItem of input.items) {
    const product = productsMap.get(reqItem.productId);
    if (!product || !product.is_available) {
      throw new Error(`El producto "${reqItem.productId}" no está disponible en este momento.`);
    }
    const variant = product.variants.find((v) => v.id === reqItem.variantId);
    if (!variant) {
      throw new Error(`Variante inválida para "${product.name}".`);
    }
    const qty = Math.max(1, Math.min(20, Math.floor(reqItem.quantity || 1)));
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
      comment: (reqItem.comment || "").trim().slice(0, 220),
    });
  }

  if (resolvedItems.length === 0) {
    throw new Error("El pedido debe tener al menos un producto.");
  }

  const subtotal = resolvedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee = input.fulfillment_type === "delivery" ? settings.delivery_fee : 0;
  const total = subtotal + deliveryFee;

  if (state.mode === "supabase") {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const codeNum = 100 + state.orders.length + 1 + Math.floor(Math.random() * 9);
      const code = `CB-${codeNum}`;
      const now = new Date().toISOString();
      const whatsappMessage = buildWhatsappMessage({
        code,
        customerName: input.customer_name.trim(),
        customerPhone: input.customer_phone.trim(),
        fulfillmentType: input.fulfillment_type,
        address: input.fulfillment_type === "delivery" ? (input.address || "").trim() : null,
        addressNotes: input.fulfillment_type === "delivery" ? (input.address_notes || "").trim() : null,
        paymentMethod: input.payment_method,
        cashTendered: input.payment_method === "cash" ? input.cash_tendered ?? null : null,
        items: resolvedItems,
        subtotal,
        deliveryFee,
        total,
        settings,
      });

      const payload = {
        id: crypto.randomUUID(),
        code,
        customer_name: input.customer_name.trim(),
        customer_phone: input.customer_phone.trim(),
        fulfillment_type: input.fulfillment_type,
        address: input.fulfillment_type === "delivery" ? (input.address || "").trim() : null,
        address_notes: input.fulfillment_type === "delivery" ? (input.address_notes || "").trim() : null,
        payment_method: input.payment_method,
        cash_tendered: input.payment_method === "cash" ? input.cash_tendered ?? null : null,
        items: resolvedItems,
        subtotal,
        delivery_fee: deliveryFee,
        total,
        status: "pending_wsp" as OrderStatus,
        whatsapp_message: whatsappMessage,
        wsp_confirmed: false,
        closure_id: null,
        created_at: now,
        updated_at: now,
      };

      const { data, error } = await supabase.from("orders").insert(payload).select("*").single();
      if (!error && data) {
        return data as Order;
      }
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.lastOrderNumber = (db.lastOrderNumber || 100) + 1;
    const code = `CB-${db.lastOrderNumber}`;
    const now = new Date().toISOString();
    const whatsappMessage = buildWhatsappMessage({
      code,
      customerName: input.customer_name.trim(),
      customerPhone: input.customer_phone.trim(),
      fulfillmentType: input.fulfillment_type,
      address: input.fulfillment_type === "delivery" ? (input.address || "").trim() : null,
      addressNotes: input.fulfillment_type === "delivery" ? (input.address_notes || "").trim() : null,
      paymentMethod: input.payment_method,
      cashTendered: input.payment_method === "cash" ? input.cash_tendered ?? null : null,
      items: resolvedItems,
      subtotal,
      deliveryFee,
      total,
      settings: db.settings,
    });

    const order: Order = {
      id: crypto.randomUUID(),
      code,
      customer_name: input.customer_name.trim(),
      customer_phone: input.customer_phone.trim(),
      fulfillment_type: input.fulfillment_type,
      address: input.fulfillment_type === "delivery" ? (input.address || "").trim() : null,
      address_notes: input.fulfillment_type === "delivery" ? (input.address_notes || "").trim() : null,
      payment_method: input.payment_method,
      cash_tendered: input.payment_method === "cash" ? input.cash_tendered ?? null : null,
      items: resolvedItems,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      status: "pending_wsp",
      whatsapp_message: whatsappMessage,
      wsp_confirmed: false,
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
  const cleanCode = code.toUpperCase().replace(/^#/, "");
  const state = await getAppState();
  return state.orders.find((o) => o.code.toUpperCase() === cleanCode) ?? null;
}

export async function updateOrderFields(
  code: string,
  patch: { status?: OrderStatus; wsp_confirmed?: boolean }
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
    order.updated_at = now;
    await writeLocalDb(db);
    return order;
  });
}

export async function updateStoreSettings(
  patch: Partial<Omit<StoreSettings, "id" | "updated_at">>
): Promise<StoreSettings> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("store_settings")
        .update({ ...patch, updated_at: now })
        .eq("id", 1)
        .select("*")
        .single();
      if (!error && data) return data as StoreSettings;
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.settings = {
      ...db.settings,
      ...patch,
      updated_at: now,
    };
    await writeLocalDb(db);
    return db.settings;
  });
}

export async function updateProduct(
  id: string,
  patch: { is_available?: boolean; variants?: ProductVariant[] }
): Promise<Product | null> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("products")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();
      if (!error && data) return data as Product;
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    const prod = db.products.find((p) => p.id === id);
    if (!prod) return null;
    if (typeof patch.is_available === "boolean") {
      prod.is_available = patch.is_available;
    }
    if (Array.isArray(patch.variants)) {
      prod.variants = patch.variants;
    }
    await writeLocalDb(db);
    return prod;
  });
}

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "plato";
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
  if (!imageDataUrl) {
    return category === "papas" ? DEFAULT_PAPAS_IMAGE : DEFAULT_BURGER_IMAGE;
  }

  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(imageDataUrl);
  if (!match) {
    return imageDataUrl;
  }

  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;
  const buffer = Buffer.from(match[2], "base64");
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
    return imageDataUrl;
  }

  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
    return `/images/uploads/${filename}`;
  } catch {
    return imageDataUrl;
  }
}

export async function createProduct(input: {
  name: string;
  category: ProductCategory;
  bread: string | null;
  description: string;
  imageDataUrl?: string | null;
  variants: ProductVariant[];
}): Promise<Product> {
  const validVariants = input.variants.filter((v) => v.price > 0);
  if (validVariants.length === 0) {
    throw new Error("Indicá al menos un precio mayor a 0.");
  }

  const baseSlug = slugifyName(input.name);
  const uniqueId = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  const imageUrl = await persistProductImage(uniqueId, input.category, input.imageDataUrl);

  const state = await getAppState();
  const maxOrder = state.products.reduce((max, p) => Math.max(max, p.sort_order), 0);

  const product: Product = {
    id: uniqueId,
    slug: uniqueId,
    name: input.name.trim(),
    category: input.category,
    bread: input.category === "papas" ? null : input.bread?.trim() || "Pan Brioche",
    description: input.description.trim(),
    image_url: imageUrl,
    variants: validVariants,
    is_available: true,
    sort_order: maxOrder + 1,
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
    }
  }

  return enqueueWrite(async () => {
    const db = await readLocalDb();
    db.products.push(product);
    await writeLocalDb(db);
    return product;
  });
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

function buildClosureFromOrders(openOrders: Order[]): CashClosure {
  const now = new Date().toISOString();
  const itemMap = new Map<string, CashClosureItemSummary>();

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

    for (const item of order.items) {
      const key = `${item.name}__${item.variantLabel}`;
      const existing = itemMap.get(key);
      const revenue = item.unitPrice * item.quantity;
      if (existing) {
        existing.quantity += item.quantity;
        existing.revenue += revenue;
      } else {
        itemMap.set(key, {
          name: item.name,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          revenue,
        });
      }
    }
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
    items_summary: Array.from(itemMap.values()).sort((a, b) => b.quantity - a.quantity),
    orders_detail: openOrders.map((o) => ({
      code: o.code,
      customer_name: o.customer_name,
      payment_method: o.payment_method,
      fulfillment_type: o.fulfillment_type,
      total: o.total,
      created_at: o.created_at,
      items: o.items,
    })),
  };
}

export async function createCashClosure(): Promise<CashClosure> {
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
        const closure = buildClosureFromOrders(openOrders);
        const { error: insertErr } = await supabase.from("cash_closures").insert(closure);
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

    const closure = buildClosureFromOrders(openOrders);
    for (const order of openOrders) {
      order.closure_id = closure.id;
    }
    db.cash_closures.unshift(closure);
    await writeLocalDb(db);
    return closure;
  });
}
