-- Esquema completo e idempotente para Campeones Burger en Supabase
-- Podés borrar el editor, pegar este archivo entero y darle a Run en cada actualización
--
-- ⚠️ ORDEN DE DESPLIEGUE (importante):
--   1) Cargá SUPABASE_SERVICE_ROLE_KEY en Vercel (y en .env.local) y redeployá.
--      Es la clave "service_role" / "secret" de Supabase: SOLO del servidor, nunca con prefijo NEXT_PUBLIC.
--   2) Recién después corré este archivo. Cierra las tablas para el rol público (anon):
--      si lo corrés ANTES de cargar la clave, la app deja de poder leer y escribir.
--
-- Seguridad: las tablas quedan con RLS activo y SIN políticas para anon/authenticated. Solo el servidor
-- de la app (service_role) accede a los datos; el navegador nunca se conecta a Supabase.

create table if not exists public.store_settings (
  id integer primary key default 1,
  is_open boolean not null default true,
  auto_schedule boolean not null default false,
  weekly_schedule jsonb,
  manual_override_until timestamptz,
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
alter table public.store_settings add column if not exists auto_schedule boolean not null default false;
alter table public.store_settings add column if not exists weekly_schedule jsonb;
alter table public.store_settings add column if not exists manual_override_until timestamptz;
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
  scheduled_time text,
  payment_method text not null check (payment_method in ('transfer', 'cash')),
  cash_tendered integer,
  items jsonb not null,
  subtotal integer not null,
  delivery_fee integer not null default 0,
  total integer not null,
  status text not null default 'pending_wsp' check (status in ('pending_wsp', 'preparing', 'ready_pickup', 'delivering', 'completed', 'cancelled')),
  whatsapp_message text not null,
  wsp_confirmed boolean not null default false,
  wsp_requested boolean not null default false,
  closure_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migraciones idempotentes sobre orders
alter table public.orders add column if not exists source text not null default 'web';
alter table public.orders add column if not exists delivery_zone_id text;
alter table public.orders add column if not exists delivery_zone_name text;
alter table public.orders add column if not exists wsp_confirmed boolean not null default false;
alter table public.orders add column if not exists wsp_requested boolean not null default false;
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

-- Reportes de problemas (panel, pantalla de PIN, tienda y errores automáticos del servidor).
-- La captura se guarda acá (no en el bucket público) para que solo la vea el panel.
create table if not exists public.error_reports (
  id uuid primary key default gen_random_uuid(),
  number bigint generated by default as identity unique,
  created_at timestamptz not null default now(),
  origin text not null default 'panel',
  kind text not null default 'bug',
  urgency text not null default 'low',
  description text not null,
  order_code text,
  context jsonb not null default '{}'::jsonb,
  screenshot text,
  has_screenshot boolean generated always as (screenshot is not null) stored,
  fingerprint text,
  status text not null default 'open',
  note text,
  resolved_at timestamptz
);

alter table public.error_reports drop constraint if exists error_reports_origin_check;
alter table public.error_reports add constraint error_reports_origin_check
  check (origin in ('panel', 'pin', 'tienda', 'sistema'));
alter table public.error_reports drop constraint if exists error_reports_kind_check;
alter table public.error_reports add constraint error_reports_kind_check
  check (kind in ('bug', 'order', 'suggestion', 'system'));
alter table public.error_reports drop constraint if exists error_reports_urgency_check;
alter table public.error_reports add constraint error_reports_urgency_check
  check (urgency in ('low', 'high'));
alter table public.error_reports drop constraint if exists error_reports_status_check;
alter table public.error_reports add constraint error_reports_status_check
  check (status in ('open', 'resolved'));

create index if not exists error_reports_created_at_idx on public.error_reports (created_at desc);
create index if not exists error_reports_fingerprint_idx on public.error_reports (fingerprint, created_at desc);

-- La app ya no usa Supabase Realtime (sincroniza por polling contra /api/state):
-- se quitan las tablas de la publicación para que sus cambios no se difundan.
do $$
declare
  t text;
begin
  foreach t in array array['orders', 'store_settings', 'products', 'cash_closures'] loop
    begin
      execute format('alter publication supabase_realtime drop table public.%I', t);
    exception when others then null;
    end;
  end loop;
end $$;

-- Límite de intentos compartido entre instancias (PIN de empleado, pedidos, seguimiento)
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

create or replace function public.rate_limit_hit(
  p_key text,
  p_limit integer,
  p_window_seconds integer,
  p_increment boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_step integer := case when p_increment then 1 else 0 end;
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), v_step)
  on conflict (key) do update
    set window_start = case
          when r.window_start < now() - make_interval(secs => p_window_seconds) then now()
          else r.window_start
        end,
        hits = case
          when r.window_start < now() - make_interval(secs => p_window_seconds) then v_step
          else r.hits + v_step
        end
  returning r.hits into v_hits;

  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  if p_increment then
    return v_hits <= p_limit;
  end if;
  return v_hits < p_limit;
end;
$$;

revoke all on function public.rate_limit_hit(text, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer, boolean) to service_role;

-- Row Level Security activo en todas las tablas
alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.cash_closures enable row level security;
alter table public.rate_limits enable row level security;
alter table public.error_reports enable row level security;

-- Se eliminan TODAS las políticas anteriores (eran de lectura/escritura pública) y se retiran los permisos a anon/authenticated.
-- Sin políticas, anon y authenticated no pueden leer ni escribir nada; service_role (servidor de la app) sí.
do $$
declare
  pol record;
begin
  for pol in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('store_settings', 'products', 'orders', 'cash_closures', 'rate_limits', 'error_reports')
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

revoke all on public.store_settings from anon, authenticated;
revoke all on public.products from anon, authenticated;
revoke all on public.orders from anon, authenticated;
revoke all on public.cash_closures from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;
revoke all on public.error_reports from anon, authenticated;
grant all on public.store_settings, public.products, public.orders, public.cash_closures, public.rate_limits, public.error_reports to service_role;

-- Storage: el bucket sigue siendo público para LEER las fotos por URL, pero ya nadie puede subir o borrar con la key pública
-- (las fotos las sube el servidor con service_role). Se limita tamaño y tipo de archivo.
insert into storage.buckets (id, name, public)
values ('imagenesBurguers', 'imagenesBurguers', true)
on conflict (id) do update set public = true;

do $$
begin
  begin
    drop policy if exists "Public upload imagenesBurguers" on storage.objects;
  exception when others then
    raise notice 'No se pudo quitar la política de subida pública de storage.objects: %', sqlerrm;
  end;
  begin
    update storage.buckets
    set file_size_limit = 5242880,
        allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
    where id = 'imagenesBurguers';
  exception when others then
    raise notice 'No se pudo limitar tamaño/tipo del bucket: %', sqlerrm;
  end;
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

-- Horario de entrega/retiro pedido por el cliente ("HH:MM", opcional)
alter table public.orders add column if not exists scheduled_time text;
