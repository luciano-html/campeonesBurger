-- Esquema completo e idempotente para Campeones Burger en Supabase
-- Podés borrar el editor, pegar este archivo entero y darle a Run en cada actualización

create table if not exists public.store_settings (
  id integer primary key default 1,
  is_open boolean not null default true,
  delivery_fee integer not null default 1500,
  delivery_zones jsonb,
  whatsapp_number text not null default '5493424365236',
  transfer_alias text not null default 'campeones.burger',
  pickup_address text not null default 'Santo Tomé — Consultar dirección por WSP',
  burgers_section_title text not null default 'Hamburguesas',
  combo_papas_discount_pct integer not null default 10,
  categories jsonb,
  schedule_label text not null default 'Miércoles a Domingos · 20:30 a 23:30 hs',
  closed_message text not null default 'Abrimos Miércoles a Domingos de 20:30 a 23:30 hs. ¡Te esperamos!',
  admin_pin text not null default '2022',
  updated_at timestamptz not null default now()
);

-- Migraciones idempotentes sobre store_settings
alter table public.store_settings add column if not exists delivery_zones jsonb;
alter table public.store_settings add column if not exists burgers_section_title text not null default 'Hamburguesas';
alter table public.store_settings add column if not exists combo_papas_discount_pct integer not null default 10;
alter table public.store_settings add column if not exists categories jsonb;
alter table public.store_settings drop column if exists estimated_time;

create table if not exists public.products (
  id text primary key,
  slug text unique not null,
  name text not null,
  category text not null,
  bread text,
  description text not null,
  image_url text not null,
  variants jsonb not null,
  includes_fries boolean,
  ingredients jsonb,
  combo_items jsonb,
  trays_per_unit integer,
  extra_supplies jsonb,
  is_available boolean not null default true,
  sort_order integer not null default 0
);

-- Habilita categorías dinámicas, receta modular, combos e insumos por producto
alter table public.products drop constraint if exists products_category_check;
alter table public.products add column if not exists includes_fries boolean;
alter table public.products add column if not exists ingredients jsonb;
alter table public.products add column if not exists combo_items jsonb;
alter table public.products add column if not exists trays_per_unit integer;
alter table public.products add column if not exists extra_supplies jsonb;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  source text not null default 'web',
  customer_name text not null,
  customer_phone text not null,
  fulfillment_type text not null check (fulfillment_type in ('delivery', 'pickup')),
  delivery_zone_id text,
  delivery_zone_name text,
  address text,
  address_notes text,
  payment_method text not null check (payment_method in ('transfer', 'cash')),
  cash_tendered integer,
  items jsonb not null,
  subtotal integer not null,
  delivery_fee integer not null default 0,
  total integer not null,
  status text not null default 'pending_wsp' check (status in ('pending_wsp', 'preparing', 'ready_pickup', 'delivering', 'completed', 'cancelled')),
  whatsapp_message text not null,
  wsp_confirmed boolean not null default false,
  closure_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migraciones idempotentes sobre orders
alter table public.orders add column if not exists source text not null default 'web';
alter table public.orders add column if not exists delivery_zone_id text;
alter table public.orders add column if not exists delivery_zone_name text;
alter table public.orders add column if not exists wsp_confirmed boolean not null default false;
alter table public.orders add column if not exists closure_id text;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending_wsp', 'preparing', 'ready_pickup', 'delivering', 'completed', 'cancelled'));

create table if not exists public.cash_closures (
  id text primary key,
  closed_at timestamptz not null default now(),
  date_key text not null,
  orders_count integer not null,
  total_amount integer not null,
  cash_amount integer not null,
  transfer_amount integer not null,
  delivery_fees_total integer not null,
  items_summary jsonb not null,
  orders_detail jsonb not null,
  supplies_summary jsonb
);

-- Migraciones idempotentes sobre cash_closures
alter table public.cash_closures add column if not exists supplies_summary jsonb;

-- Habilitar Realtime de forma segura (sin fallar si ya está agregada la tabla)
do $$
begin
  begin
    alter publication supabase_realtime add table public.orders;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.store_settings;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.products;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.cash_closures;
  exception when duplicate_object then null;
  end;
end $$;

-- Permisos para PostgREST (anon / authenticated) con RLS
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

-- Habilitar Row Level Security (RLS) en todas las tablas
alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.cash_closures enable row level security;

-- Políticas de acceso (100% idempotentes, incluyendo borrado y restauración de comandas/productos)
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_settings' and policyname = 'Public read settings') then
    create policy "Public read settings" on public.store_settings for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_settings' and policyname = 'Public write settings') then
    create policy "Public write settings" on public.store_settings for all using (true) with check (true);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products' and policyname = 'Public read products') then
    create policy "Public read products" on public.products for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products' and policyname = 'Public write products') then
    create policy "Public write products" on public.products for all using (true) with check (true);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'Public read orders') then
    create policy "Public read orders" on public.orders for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'Public insert orders') then
    create policy "Public insert orders" on public.orders for insert with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'Public update orders') then
    create policy "Public update orders" on public.orders for update using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and policyname = 'Public delete orders') then
    create policy "Public delete orders" on public.orders for delete using (true);
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cash_closures' and policyname = 'Public read cash_closures') then
    create policy "Public read cash_closures" on public.cash_closures for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cash_closures' and policyname = 'Public insert cash_closures') then
    create policy "Public insert cash_closures" on public.cash_closures for insert with check (true);
  end if;
end $$;

-- Storage bucket público y política idempotente para imágenes
insert into storage.buckets (id, name, public)
values ('imagenesBurguers', 'imagenesBurguers', true)
on conflict (id) do update set public = true;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Public upload imagenesBurguers'
  ) then
    create policy "Public upload imagenesBurguers"
      on storage.objects
      for all
      using (bucket_id = 'imagenesBurguers')
      with check (bucket_id = 'imagenesBurguers');
  end if;
end $$;

-- Seed inicial de configuración con las 5 zonas de envío (solo si aún no existe la fila id = 1)
insert into public.store_settings (
  id,
  is_open,
  delivery_fee,
  delivery_zones,
  whatsapp_number,
  transfer_alias,
  pickup_address,
  burgers_section_title,
  combo_papas_discount_pct,
  schedule_label,
  closed_message,
  admin_pin
)
values (
  1,
  true,
  1500,
  '[{"id":"centro","name":"Centro","price":1500},{"id":"despues-sarmiento","name":"Después de Sarmiento","price":2000},{"id":"adelina","name":"Adelina","price":2000},{"id":"sauce-zona-mate","name":"Sauce (zona Mate)","price":6000},{"id":"country","name":"Country","price":7500}]'::jsonb,
  '5493424365236',
  'campeones.burger',
  'Santo Tomé — Consultar dirección por WSP',
  'Hamburguesas',
  10,
  'Miércoles a Domingos · 20:30 a 23:30 hs',
  'Abrimos Miércoles a Domingos de 20:30 a 23:30 hs. ¡Te esperamos!',
  '2022'
)
on conflict (id) do nothing;
