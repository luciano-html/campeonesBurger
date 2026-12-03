# Contexto de Desarrollo y Reglas del Proyecto — Campeones Burger (`AGENTS.md`)

Este documento concentra **todo el contexto funcional, arquitectónico, de diseño, base de datos y reglas de trabajo** necesario para continuar el desarrollo de **Campeones Burger** desde cualquier *agent harness* (Claude Code, Codex, Cursor, Windsurf, Gemini CLI, OpenCode, Antigravity, etc.) sin pérdida de contexto ni regresiones.

> **Fuente de verdad actual:** `PRODUCT.md` y `FUERA_DEL_MVP.md` reflejan el alcance fundacional del primer MVP. Varias funcionalidades allí listadas como futuras (combos/promos, recetas modulares, zonas de envío, POS local, cierre de caja e insumos) **ya están en producción**. Ante cualquier contradicción con esos dos archivos históricos, **prevalecen este `AGENTS.md`, `DESIGN.md`, `src/types/domain.ts` y `supabase/schema.sql`**.

---

## 1. Visión general del sistema

- **Negocio:** Campeones Burger (`@campeonesbrgr`), hamburguesería nocturna estilo *smash* con temática de la Selección Argentina en **Santo Tomé, Santa Fe** (Miércoles a Domingos de 20:30 a 23:30 hs).
- **Producción:** Desplegado en Vercel (`https://campeonesbrg.vercel.app/`) conectado a `main` en GitHub (`luciano-html/campeonesBurger`) y a **Supabase** (Postgres + Realtime + Storage).
- **Superficies de la aplicación:**
  1. **Tienda del cliente (`/`):** catálogo mobile-first de conversión directa. El cliente elige combos o hamburguesas (con tamaño, quita modular de ingredientes en 1 clic, y notas; no hay papas extra con descuento ni deshacer en la tienda), selecciona Delivery (el costo de envío se informa «Desde $X» y se confirma por WhatsApp; la web no asigna zona) o Retiro en local, método de pago y confirma. El pedido queda guardado en el servidor **antes** de abrir WhatsApp con el mensaje prearmado.
  2. **Seguimiento público (`/p/[code]/[key]`):** mientras el pedido está sin confirmar (`pending_wsp` y `wsp_confirmed` falso) muestra solo la pantalla de espera «¡Tu pedido se envió con éxito! · Esperando la confirmación del local…» más el **detalle completo del pedido** (datos, ítems, alias de transferencia y totales); al confirmar el empleado, la misma página pasa sola al seguimiento. el link lleva una llave aleatoria de 12 caracteres (los primeros 12 hex del `id` UUID, `shortTrackingKey` en `src/lib/site.ts`) y sin ella no se ve nada. El link viejo `/p/[code]?k=<id>` sigue andando. **Vence 4 horas después de entregado o cancelado** (`isTrackingExpired`, usa `updated_at`): muestra `Este link ya venció` sin datos del cliente. Con el botón `Aviso con sonido` (`useStatusChime`, Web Audio + vibración) suena cuando cambia el estado o se confirma el pedido; el navegador lo habilita recién con el primer toque en la página; vista en vivo (polling cada `2.5s`) del estado del pedido (`#CB-XXX`), desglose completo, alias copiable para transferencia y botón para reenviar/copiar el mensaje de WhatsApp.
     - **Buscador `Mi pedido` en la cabecera de la tienda (`OrderLookupDialog.tsx`):** el cliente ingresa número de pedido + **últimos 4 dígitos del teléfono** y lo lleva a `/p/[code]/[key]`; los pedidos con el seguimiento vencido responden `410`. También lista los últimos 5 pedidos hechos desde ese celular (`localStorage` `cb_recent_orders`, `src/lib/recent-orders.ts`). Los pedidos `cancelled` y los de mostrador sin teléfono no se encuentran.
  3. **Consola operativa (`/admin`):** protegida por PIN (inicial de desarrollo `2022`, mínimo 6 caracteres al cambiarlo, guardado hasheado con scrypt). Al ingresar el servidor entrega una **cookie httpOnly `cb_admin`** (firmada, 6 h, SameSite=Strict); el navegador no guarda el PIN. Incluye:
     - **Pedidos:** buscador, botón `Pedido mostrador` (POS rápido sin fotos) y tablero Kanban de 4 columnas en tiempo real.
     - **Carta y Precios:** edición rápida de precios/stock, creación y edición completa de platos, combos/promos, imágenes y recetas modulares.
     - **Ganancias (derecha de la nav):** arqueo abierto, historial de cierres de caja por fecha, reimpresión de comandas y conteo automático de insumos vendidos.
     - **Configuración (derecha de la nav):** zonas y valores de envío editables, porcentaje de descuento de papas en combo, WhatsApp, alias, dirección de retiro, horarios, categorías dinámicas y cambio de PIN.
  4. **Comanda térmica de 80mm (`ThermalTicketDialog.tsx`):** el planchero **no usa pantalla KDS**; trabaja exclusivamente con el ticket impreso en papel térmico de 80mm (blanco y negro puro, **sin precios de ítems**; la única cifra es el recuadro de pago para el repartidor).

---

## 2. Stack técnico, entorno y comandos

- **Framework y runtime:** Next.js 15 (App Router) + React 19 + TypeScript 5.7.
- **Estilos y tipografías:** Tailwind CSS 3.4 + `@fontsource/barlow-condensed`, `@fontsource/manrope`, `@fontsource/jetbrains-mono` + íconos `lucide-react`.
- **Persistencia dual (`src/lib/repository.ts`):**
  - **Modo `"supabase"`:** activo cuando existen `NEXT_PUBLIC_SUPABASE_URL` y alguna key pública (`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` o `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` — ver `src/lib/supabase-client.ts`). El navegador **no** se conecta a Supabase: todo pasa por `/api` y la sincronización es por polling cada `2.5s` (`src/hooks/useAppState.ts`). El servidor usa `SUPABASE_SERVICE_ROLE_KEY` (o `SUPABASE_SECRET_KEY`) y sube fotos al bucket público `imagenesBurguers`.
  - **Modo `"local"`:** fallback automático sin variables cloud hacia `data/demo-db.json` con cola serializada en memoria (`enqueueWrite`) y subida de imágenes a `public/images/uploads/`.
- **Entorno local habitual:** Windows + PowerShell. En PowerShell 5.1 encadenar comandos con `;` (o `if ($LASTEXITCODE -eq 0)`) en lugar de `&&`, y usar `npm.cmd` si la política de ejecución bloquea `npm.ps1`.

### Comandos de desarrollo y verificación obligatoria

```bash
npm run dev         # Servidor local en 0.0.0.0:3000
npm run typecheck   # tsc --noEmit (OBLIGATORIO antes de cerrar cualquier tarea)
npm run build       # next build de producción (OBLIGATORIO antes de cerrar cualquier tarea)
```

Si el harness cuenta con el CLI de `/impeccable`:
```bash
impeccable detect --json src   # Debe devolver [] (cero anti-patrones visuales)
```
*(Si `impeccable detect` modifica `.impeccable/hook.cache.json`, restaurarlo con `git checkout -- .impeccable/hook.cache.json`).*

---

## 3. Reglas de trabajo acordadas con el usuario (CRÍTICAS)

1. **Idioma:** responder siempre en español (Argentina, *voseo*), claro y conciso.
2. **NO hacer `git commit` ni `git push` salvo pedido explícito:** solo commitear/pushear cuando el usuario lo ordene (`"push"`, `"pushea"`). Nunca incluir en commits carpetas locales no rastreadas (como `informacion/` o `data/`) ni archivos de caché (`.impeccable/hook.cache.json`).
3. **Regla permanente sobre `supabase/schema.sql`:**
   - El archivo `supabase/schema.sql` debe ser **100% autocontenido e idempotente** (`create table if not exists`, `alter table ... add column if not exists`, `drop constraint if exists` + `add constraint`, bloques `do $$ ... $$` para Realtime y políticas RLS, `on conflict do nothing`). El flujo del usuario es borrar el SQL Editor de Supabase, pegar el archivo completo y presionar **Run**.
   - **Cada vez que se modifique `supabase/schema.sql`, se debe incluir el archivo `supabase/schema.sql` completo en la respuesta** listo para copiar y pegar.
4. **Seguridad (ver sección 9):** nunca exponer pedidos, cierres ni datos de clientes en endpoints o props públicos, nunca usar claves de servidor con prefijo `NEXT_PUBLIC`, y toda ruta nueva que modifique datos pasa por `requireAdminPin`.
5. **Compatibilidad pre-migración en `src/lib/repository.ts`:**
   - Como Vercel despliega apenas se hace `git push` y el usuario puede correr `supabase/schema.sql` después, cualquier columna o `check constraint` nueva agregada al código **debe tener fallback en `repository.ts`** (capturando errores de columna inexistente / `schema cache` / `check constraint` de PostgREST y reintentando la escritura con el payload compatible anterior) para no romper pedidos ni ediciones en vivo.

---

## 4. Mapa de arquitectura del código

```text
supabase/
  schema.sql                              # Esquema Postgres + migraciones + RLS + Realtime + Storage + seed
src/
  types/domain.ts                         # Contratos centrales: Product, Order, StoreSettings, CashClosure, etc.
  data/initial-catalog.ts                 # Seed de las 11 burgers, 3 bandejas de papas, categorías y settings base
  hooks/useAppState.ts                    # Sincronización viva (polling 2.5s con huella JSON; con PIN trae el snapshot admin)
  lib/
    admin-auth.ts                         # Sesión por cookie httpOnly firmada (HMAC, 6 h, ligada a la huella del PIN) + login con scrypt, límite por IP (8) y global (30) por 15 min (429) + chequeo de Origin
    rate-limit.ts                         # Límite de intentos (RPC `rate_limit_hit` en Supabase, respaldo en memoria)
    burger-modules.ts                     # Zonas por defecto, recetas modulares de las 11 burgers e inferencia
    combos.ts                             # Resolución y formateo de componentes de combos/promos
    format.ts                             # Formato ARS ($ X.XXX), hora AR (America/Argentina/Buenos_Aires)
    repository.ts                         # Capa única de lectura/escritura (Supabase + fallback JSON local)
    security.ts                           # Sanitización, hash de PIN (scrypt), validación de imágenes (host y firma de bytes), IP del cliente
    supabase-client.ts                    # Cliente de Supabase SOLO de servidor (service_role; respaldo con key pública pre-migración)
    supplies.ts                           # Cálculo de medallones, panes, fetas de cheddar y resumen de ventas
    whatsapp.ts                           # Generador de mensaje WhatsApp cliente->local y local->cliente
    wsp-send.ts                           # Panel: entrega de mensajes WSP según el modo del dispositivo (app de escritorio / copiar / web)
  app/
    page.tsx                              # SSR inicial de tienda (/)
    p/[code]/[key]/page.tsx               # Seguimiento con link corto (/p/CB-XXX/<llave>)
    p/[code]/page.tsx                     # Seguimiento con link viejo (/p/CB-XXX?k=<id>)
    admin/page.tsx                        # SSR inicial del panel (/admin)
    api/
      state/route.ts                      # GET snapshot: público (sin pedidos ni cierres) o completo con PIN válido
      admin/auth/route.ts                 # POST login (setea cookie), GET ¿sesión válida?, DELETE logout
      orders/route.ts                     # POST crear orden (web o pos con PIN)
      orders/[code]/route.ts              # GET detalle (requiere token `?k=` o PIN), PATCH estado/wsp_confirmed, PUT edición, DELETE
      orders/restore/route.ts             # POST restaurar comanda eliminada (Undo)
      orders/lookup/route.ts              # POST buscar pedido público: código + últimos 4 del teléfono -> { code, k }
      products/route.ts                   # POST crear plato o combo
      products/[id]/route.ts              # PATCH actualizar precio/stock/receta, DELETE eliminar plato
      products/restore/route.ts           # POST restaurar plato/combo eliminado (Undo)
      categories/route.ts                 # POST crear categoría, PATCH reordenar
      categories/[id]/route.ts            # DELETE eliminar categoría (conservando sus platos)
      cash-closures/route.ts              # POST ejecutar cierre de caja sobre órdenes en 'completed'
      settings/route.ts                   # PATCH actualizar configuración global y zonas de envío
      health/route.ts                     # GET healthcheck
      error-reports/route.ts              # POST reporte de problema (panel, PIN o tienda), GET lista (panel)
      error-reports/[code]/route.ts       # GET detalle con captura, PATCH resolver/reabrir + nota (panel)
  components/
    CampeonesEmblem.tsx                   # Escudo SVG propio de la marca
    UndoBanner.tsx                        # Banner contextual inline accesible para acciones Deshacer (8s)
    store/
      StorefrontClient.tsx                # Catálogo cliente, hero de promo única, carrito flotante
      ProductDialog.tsx                   # Modal de plato/combo: variantes, chips modulares y notas
      CheckoutDialog.tsx                  # Modal de checkout: zonas de envío, pago y redirección a WSP
      OrderTrackingClient.tsx             # Pantalla /p/[code] con barra de progreso en 4 pasos
    admin/
      AdminClient.tsx                     # Shell /admin, Kanban 4 columnas, Editor de Carta, Configuración, Cierre
      PosOrderDialog.tsx                  # Carga rápida de mostrador / WhatsApp directo (botonera sin fotos)
      EditOrderDialog.tsx                 # Edición completa de comanda existente
      ThermalTicketDialog.tsx             # Vista previa e impresión de comanda térmica 80mm para plancha
      EditProductDialog.tsx               # Editor completo de burger/plato/combo y constructor modular
      NewDishDialog.tsx                   # Alta de nuevo plato/hamburguesa modular
      NewComboDialog.tsx                  # Alta de nuevo combo/promo
      EarningsPanel.tsx                   # Panel de Ganancias, cierres históricos y tira de insumos
```

---

## 5. Reglas de negocio vigentes (NO alterar sin pedido explícito)

### 5.1. Papas incluidas en hamburguesas (sin papas extra con descuento)
- **Todas las hamburguesas vienen con su porción de papas incluida** (`includes_fries: true` por defecto para categorías en modo `burgers`). Esto debe verse explícitamente tanto en mobile como en desktop (`Todas vienen con papas` / `Incluye papas` en `StorefrontClient.tsx`, e `Incluye porción de papas` en `ProductDialog.tsx`).
- **No existe la bandeja de papas extra con descuento al comprar una burger** (se eliminó la variante virtual `combo-papas` y el ajuste `combo_papas_discount_pct`). Las bandejas de papas se venden solas, a precio de lista, desde su categoría. La columna `combo_papas_discount_pct` puede seguir existiendo en Supabase, pero el código ya no la usa. No volver a agregar ese upsell sin pedido explícito.

### 5.2. Hamburguesas modulares (`src/lib/burger-modules.ts`)
- Las 11 hamburguesas están reconstruidas modularmente en base a sus ingredientes reales (`ProductIngredientModule[]`):
  - Burgers con *doble cheddar* (`julian-alvarez`, `toro-martinez`, `rodrigo-dp`, `leandro-paredes`, `enzo-fernandez`): **2 fetas de cheddar por medallón** (`quantity: 2, scaleWithPatties: true, isCheddarSlices: true`).
  - Resto de burgers con cheddar (`nico-paz`, `leyenda`, `dibu-martinez`, `fideo-di-maria`, `diegote`, `angelito-2-0`): **1 feta de cheddar por medallón**.
- **En tienda:** el cliente puede tocar chips de ingredientes para quitarlos en 1 clic (`removed_ingredients`, con botón `Deshacer quitas`). Al crear la orden, `mergeRemovedIntoComment` antepone `SIN <INGREDIENTE>` al comentario del ítem para que impacte en cocina, comanda 80mm y WhatsApp.
- **En admin:** `EditProductDialog` y `NewDishDialog` permiten editar fetas de cheddar por medallón, si incluye papas, agregar/quitar módulos y autocompletar/reconstruir desde la descripción.

### 5.3. Combos y Promos (`category === "combos"`)
- En `StorefrontClient.tsx`, cada promo se muestra **de a una, ocupando todo el ancho** (formato hero horizontal grande, `ComboPromoCard.tsx`). Si hay 2 o más, `ComboCarousel.tsx` las desliza **automáticamente** cada ~5 s en bucle; debajo solo hay **flechas** circulares (sin botones `Anterior`/`Siguiente` con texto) y puntos de posición. El avance se pausa con hover/foco, durante ~9 s después de un gesto del cliente, con la pestaña oculta, y se desactiva con `prefers-reduced-motion`.
- Los componentes de cada combo (`combo_items`) se detallan en toda la trazabilidad: card, modal, carrito, seguimiento `/p/[code]`, mensaje de WhatsApp, POS, comanda 80mm y cálculo de insumos al cerrar caja.

### 5.4. Zonas de envío editables (`DeliveryZone[]`)
- Existen **5 zonas iniciales** en `DEFAULT_DELIVERY_ZONES`:
  1. `Centro`: `$ 1.500`
  2. `Después de Sarmiento`: `$ 2.000`
  3. `Adelina`: `$ 2.000` *(registros antiguos llamados `"Después de Adelina"` se normalizan automáticamente a `"Adelina"` en `normalizeDeliveryZones`)*.
  4. `Sauce (zona Mate)`: `$ 6.000`
  5. `Country`: `$ 7.500`
- Son editables desde `/admin` -> `Configuración`. Nunca usar `truncate` en botones de selección de zona para no cortar nombres como `"Después de Sarmiento"`.

### 5.5. Reglas de Checkout web y POS de mostrador
- **Nombre del cliente obligatorio siempre:** tanto en pedidos web como en ventas locales desde `PosOrderDialog` y `EditOrderDialog` (`POST /api/orders` y `repository.ts` rechazan nombres vacíos; no existe fallback silencioso a `"Mostrador"`).
- **Efectivo (`¿Con cuánto pagás?`) opcional:** el cliente o cajero puede dejar vacío el campo de efectivo; solo si escribe un monto se valida que cubra el total (en web) y se calcula el vuelto.
- **Limpieza automática del POS:** al cerrar `PosOrderDialog` (con `X`, `Cancelar`, `Esc` o clic fuera), siempre se ejecuta `resetPos()` para que el siguiente pedido de mostrador arranque limpio.

### 5.6. Flujo del tablero Kanban en `/admin` (4 columnas)
- **Navegación superior:** `Pedidos` y `Carta y Precios` a la izquierda; `Ganancias` y `Configuración` alineadas a la derecha (`ml-auto`).
- **Tarjetas desplegables (`OrderCard`):** por defecto se ven **contraídas**: posición en la cola, código, nombre, tiempo de espera, Delivery/Retiro con la zona o «Envío a confirmar», medallones, resumen de lo pedido en una línea, aviso «Tiene comentarios» (comentario o ingredientes quitados), pago y total, y **un solo botón con el próximo paso** (con la tarjeta contraída, los mensajes de WhatsApp van como **hipervínculo verde subrayado**: «Enviar seguimiento al cliente» en Pendiente sin confirmar, «Avisar al cliente» (salió el cadete) en «En reparto» y, en Pendiente de **mostrador** ya confirmado, «Avisar al cliente» con la confirmación completa; en pedidos web ya confirmados no hay link porque el cliente fue avisado al enviar el seguimiento; Elegir zona de envío → despliega; Enviar seguimiento al cliente; Confirmar a cocina; Enviar a reparto / Por entregar + Ya entregado; Marcar Entregado; nada en Entregados). Tocar el resumen (botón con `aria-expanded`) despliega el detalle completo: teléfono, Editar/Reportar/Borrar, dirección, ítems con comentarios, vuelto, bloque de WSP, aviso del cadete, Atrás y Comanda. Qué tarjetas están abiertas se recuerda en `localStorage` (`cb_expanded_orders`, `src/lib/card-expansion.ts`), así no se cierran con el sondeo de 2,5 s. Cada columna tiene **Expandir / Contraer** todas. Un pedido que entró hace menos de 1 minuto titila con borde dorado unos segundos (`.cb-fresh` en `globals.css`, respeta `prefers-reduced-motion`). Las zonas de envío se eligen en un **desplegable** de una línea (se aplican al elegir) más «Otro monto» + Fijar.
- **Columna 1 — `Pendiente WSP/MOSTRADOR` (`pending_wsp`):**
  - Orden estricto **FIFO** (`created_at` ascendente: primera en entrar = primera en salir).
  - Numeración visible `#1`, `#2`, `#3`... hasta `#N` calculada sobre todas las órdenes pendientes reales.
  - Pedidos `web` entran con `wsp_confirmed: false` (hipervínculo verde «Enviar seguimiento al cliente» con la tarjeta contraída, botón rojo en el detalle -> verde `Venta concretada`, «Reenviar link de seguimiento»); pedidos `pos` entran ya con `wsp_confirmed: true`.
- **Columna 2 — `En preparación` (`preparing`):**
  - Muestra el conteo vivo de medallones en plancha (`X med. en plancha`).
  - **Bifurcación obligatoria al avanzar:**
    - Si `fulfillment_type === "delivery"` -> botón `Enviar a reparto` (`delivering`).
    - Si `fulfillment_type === "pickup"` (Retiro / Local) -> **JAMÁS pasa por `En reparto`**. Muestra `Por entregar` (`ready_pickup`, arriba en Columna 4) y atajo en 1 clic `Ya entregado` (`completed`).
- **Columna 3 — `En reparto` (`delivering`):**
  - **Exclusiva para órdenes `delivery`**.
  - Si el pedido tiene teléfono, la tarjeta muestra **`Avisar por WSP que salió el cadete`** (`buildOnTheWayWhatsappUrl` en `src/lib/whatsapp.ts`): «¡Hola {nombre}! Tu pedido #CB-X ya salió y el cadete va en camino. ¡Que lo disfrutes!»; si paga en efectivo agrega «Tené a mano $total en efectivo (te llevamos vuelto de $X)». Al tocarlo queda en verde («Aviso enviado · reenviar»), solo en esa pantalla: no se guarda en la base.
- **Columna 4 — `Entregado` (dividida en 2 bloques):**
  1. **Bloque superior — `Por entregar en local` (`ready_pickup`, o `delivering` legado con `pickup`):** bolsas de local/retiro que ya salieron de cocina pero esperan retiro/cobro en mostrador. Botón `Marcar Entregado` -> `completed`, y `Atrás` -> `preparing`.
  2. **Bloque inferior — `Entregados` (`completed` sin `closure_id`):** pedidos efectivamente entregados. **Son los únicos que contabiliza y archiva el botón `Cerrar caja`**. `Atrás` devuelve a `ready_pickup` si es `pickup`, o a `delivering` si es `delivery`.

### 5.7. Cierre de caja e insumos (`src/lib/supplies.ts`, `EarningsPanel.tsx`, `CloseCashDialog`)
- **Insumos que interesan al dueño en el cierre de caja (SOLO estos tres):**
  1. **`Medallones smash`** (`total_patties`)
  2. **`Panes` por tipo** (`Pan Brioche`, `Pan Artesano Bimbo`, etc.)
  3. **`Fetas de cheddar`** (`total_cheddar_slices`, multiplicando fetas por medallón y **restando automáticamente** los ítems donde el cliente quitó el cheddar por chip modular o comentario `"sin cheddar"` / `"sin queso"`).
  - *No mostrar conteo de bandejas ni otros extras en el resumen de insumos del cierre.*
- **Paridad 1:1 en `Confirmar cierre de caja`:** `CloseCashDialog` muestra exactamente los mismos montos (`Transferencia`, `Efectivo`, `Envíos incluidos`, `Total acumulado`), insumos y `Detalle de lo vendido` (`buildItemsSummaryFromOrders`, incluyendo burgers, combos y bandejas de papas) que luego quedan guardados en `Ganancias`, más un aviso preventivo ámbar si todavía quedan pedidos abiertos en `Por entregar en local`, `En reparto` o `En preparación`.

### 5.8. Comanda térmica de 80mm (`ThermalTicketDialog.tsx`)
- Papel blanco `#FFFFFF`, tinta negra `#000000`, fuente `JetBrains Mono`, **sin precios de ítems ni desglose**. Única excepción: el recuadro de pago (`lib/ticket-payment.ts`), debajo de cliente/dirección: efectivo = `COBRAR (EFECTIVO)` + el **total de la venta** (nada más: sin vuelto ni aclaraciones); transferencia = siempre `PAGADO` (nunca «sin confirmar»); cancelado = sin recuadro. Vale para delivery y retiro.
- En envíos `delivery`, encuadrar `ENVIAR A (ZONA):` + dirección + referencia dentro de `border-2 border-black`.
- Al pie (cuando `showTotals && totalPatties > 0`): imprimir **únicamente** `TOTAL MEDALLONES PLANCHA: X`. **No repetir `BANDEJAS DE PAPAS:`** debajo porque las porciones de papas ya aparecen listadas en los ítems de arriba.

---

## 6. Invariantes técnicas y trampas conocidas (Gotchas)

1. **No pisar inputs mientras el usuario escribe (Polling cada 2.5s):**
   - `useAppState` consulta `/api/state` cada `2.5s`. Aunque compara huella JSON para no mutar estado sin cambios, **cualquier pedido nuevo entrante actualiza `state`**.
   - **Regla estricta:** en modales y formularios (`ProductDialog`, `EditProductDialog`, `EditOrderDialog`, `AdminClient` settings/zonas/precios), **NUNCA** sincronizar `useState` dentro de un `useEffect` que dependa de referencias de objetos (`[product]`, `[order]`, `[settings]`) sin un guard de identidad (`initializedProductIdRef.current !== product.id`) o bandera `dirtyRef` (`settingsDirtyRef`, `zonesDirtyRef`). De lo contrario, al borrarse un campo mientras se edita, a los 2 segundos se reescribe solo con el valor viejo del servidor.
2. **Botón `Deshacer` en acciones destructivas (`UndoBanner.tsx`):**
   - Todas las acciones destructivas (quitar ítem en carrito/POS/edición de orden, borrar comanda, borrar plato/combo, quitar variante/módulo/componente de combo, borrar categoría o zona de envío) tienen opción de **Deshacer**.
   - Usar siempre el componente inline `<UndoBanner />` **dentro** de la vista o `<dialog>` activo. **Nunca** renderizar toasts flotantes fuera de un `<dialog>` abierto con `.showModal()`, porque el DOM externo queda `inert` y no recibe clics.
3. **Diálogos nativos `<dialog>`:**
   - Todos los modales usan `<dialog {...({ closedby: "any" } as Record<string, string>)}>` abierto mediante `.showModal()`, acompañado del `useEffect` de fallback de clic sobre backdrop para navegadores sin soporte nativo de `closedBy`.
   - Para imprimir la comanda de 80mm sin recortes de scroll del modal, `ThermalTicketDialog` monta un portal dedicado (`#thermal-ticket-print-root` en `document.body`) controlado por `@media print` en `src/app/globals.css`.
4. **Escapado de `$` en respuestas Markdown de agentes (si el harness renderiza LaTeX/KaTeX):**
   - Dos signos `$` sueltos en un mismo párrafo activan modo matemático en varios visores. Escribir precios dentro de backticks (`` `$ 2.000` ``) o escapados (`\$ 2.000`, nunca ambos juntos).

---

## 7. Reglas del Sistema de Diseño (`DESIGN.md` / `/impeccable`)

Dirección estética: **"La Caja Nocturna de la Selección"**.

- **Paleta y roles estrictos:**
  - Fondos tienda: `#05101F` (`navy-deep`), `#0B1D36` (`navy-surface`), `#112849` (`navy-elevated`), borde `#1E3A63` (`navy-border`).
  - Fondos `/admin`: `#071426` (lienzo) y `#0E213B` (paneles/cards).
  - **Dorado trofeo (`#F5C518` / hover `#EAB308` con texto `#05101F`):** reservado **exclusivamente** para CTAs primarios de conversión/avance y precios destacados. Nunca usarlo como fondo decorativo pasivo.
  - **Celeste bandera (`#6CC4EE`):** estados seleccionados, bordes activos, badges de pan, anillos `:focus-visible` y guarda cuadrillé superior de `6px`.
  - **Texto:** crema `#F8FAFC` (primario) y celeste apagado `#A6C3E0` (`celeste-soft` para texto secundario; **prohibido** usar grises neutros puros sin tinte azul).
- **Reglas tipográficas y geométricas auditadas:**
  - `Barlow Condensed` uppercase (`font-display`) en títulos de tienda; `Manrope` en cuerpo, formularios y todo `/admin`; `JetBrains Mono` (`font-mono`) en códigos `#CB-XXX`, alias, tickets 80mm y conteos exactos.
  - **`tabular-nums` obligatorio** en todos los precios, subtotales, contadores de unidades, badges `#1..#N`, medallones, fetas de cheddar y horarios.
  - **Prohibido** usar *eyebrows* / *kickers* en mayúsculas chicas arriba de encabezados (`<h1>`, `<h2>`, `<h3>`).
  - **Prohibido** usar bordes de acento de un solo lado (`border-l-*` / `border-left`); toda alerta, comentario o tarjeta usa borde perimetral completo (`border`).
  - **Prohibido** usar emojis Unicode como íconos en la interfaz web; usar siempre `lucide-react` o `CampeonesEmblem`.

---

## 9. Seguridad (invariantes y despliegue)

- **Modelo de acceso:** el navegador nunca habla con Supabase. Las tablas tienen RLS activo **sin políticas** para `anon`/`authenticated` (ver `supabase/schema.sql`); solo el servidor accede con `SUPABASE_SERVICE_ROLE_KEY` (o `SUPABASE_SECRET_KEY`). Esas variables van en Vercel y en `.env.local`, **jamás** con prefijo `NEXT_PUBLIC`.
- **Orden de despliegue al migrar:** 1) cargar `SUPABASE_SERVICE_ROLE_KEY` en Vercel y redeployar, 2) recién entonces correr `supabase/schema.sql`. Si se corre antes, la app pierde acceso a los datos. Sin la clave de servidor, `supabase-client.ts` usa la key pública (solo sirve mientras RLS siga abierto).
- **Datos de clientes:** `/api/state` y el SSR de `/`, `/admin` y `/p/[code]` usan `getAppState({ includePrivate: false })`: **sin pedidos ni cierres de caja**. El panel recibe el snapshot completo (`scope: "admin"`) solo con la cookie de sesión válida (`cb_admin`).
- **Seguimiento de pedidos:** los códigos `#CB-XXX` son secuenciales, así que no alcanzan. El acceso exige la llave corta (12 hex al azar del `id`, 48 bits) o el `id` completo (`matchesTrackingToken`), o PIN de admin; si falla responde `404`. Sin PIN, a las 4 horas de entregado/cancelado responde `410` y la página no muestra datos del cliente. El buscador público (`POST /api/orders/lookup`) exige código + últimos 4 del teléfono, responde siempre el mismo `404` ante cualquier fallo y solo devuelve `{ code, k }`.
- **PIN:** se guarda hasheado (scrypt). Un PIN viejo en texto plano se migra solo en el primer ingreso válido. Mínimo 6 caracteres. En modo Supabase, si no se puede leer el PIN se deniega el acceso (nunca se cae a `2022`).
- **Límites de intentos (`rate-limit.ts`):** 8 PIN fallidos por IP y 30 globales (todas las IPs) cada 15 min (`429`; con el tope global también se bloquean logins con PIN correcto, las sesiones abiertas siguen), pedidos web 12 por IP y 4 por teléfono cada 10 min, intentos fallidos de seguimiento 30 por IP cada 10 min, búsquedas fallidas de pedido 10 por IP cada 15 min y 5 por pedido cada 60 min (este último frena intentos repartidos entre varias IPs; se consulta **antes** de buscar). Se comparten entre instancias vía la función SQL `rate_limit_hit`; sin ella usan memoria por instancia.
- **Entradas del cliente:** el precio de un pedido web se recalcula siempre en el servidor. `PUT /api/orders/[code]` conserva o resuelve el precio desde la carta (no confía en `unitPrice`), y `restore` de comandas y platos reconstruye el objeto campo por campo. Máximo 40 ítems por pedido.
- **Imágenes:** solo PNG/JPG/WebP con firma de bytes válida (máx. ~5 MB), URL `https` de Supabase o rutas `/images/...`. Se rechaza SVG y cualquier otro host.
- **Errores:** las rutas devuelven mensajes genéricos (`publicErrorMessage`); el detalle de la base se registra en el log del servidor (`dbError`).
- **Cabeceras:** CSP, HSTS, `X-Frame-Options: DENY`, `nosniff` y `Cache-Control: no-store` en `/api/*` (`next.config.mjs`). Si se agrega un dominio externo (fuentes, analytics, imágenes), hay que sumarlo a la CSP.
- **Pendiente recomendado antes de producción:** cambiar el PIN inicial, captcha en el checkout (p. ej. Cloudflare Turnstile). La sesión ya es por cookie `httpOnly` (no hay PIN en el navegador).

## 10. Pruebas, privacidad y retención de datos

- **Tests (`npm test`, Vitest):** `tests/unit.test.ts` (envío «desde», PIN, token de sesión, seguimiento, WhatsApp), `tests/auth.test.ts` (cookie httpOnly, CSRF por Origin, cambio de PIN, límite por IP y global), `tests/order-trace.test.ts` (**trazado completo** de un pedido: cliente → guardado → seguimiento → panel → WSP 1/2 → cocina → entrega → cierre de caja; invariante: mismo total en cliente, panel, mensaje y cierre) y `tests/retention.test.ts` (limpieza + `/privacidad`). Usan una base local temporal (`CB_DATA_DIR`) y nunca tocan Supabase. CI en `.github/workflows/ci.yml` (typecheck + tests + build).
- **Privacidad:** `/privacidad` (contacto WhatsApp 3424365236, el de la empresa) enlazada desde el pie de la tienda y el checkout. Los datos personales (nombre, teléfono, dirección) se borran a los **30 días** (`CUSTOMER_DATA_RETENTION_DAYS` en `src/lib/retention.ts`) con el cron diario `/api/cron/cleanup` (`vercel.json`, requiere la variable `CRON_SECRET` en Vercel). Anonimiza `orders` y `cash_closures.orders_detail`; conserva productos e importes. Si se cambia el plazo, actualizar también el texto de `/privacidad` y del checkout.
- **Variables nuevas:** `ADMIN_SESSION_SECRET` (firma de la cookie; si falta se deriva de la service role) y `CRON_SECRET`.
- **Skill para reutilizar el repo en otro negocio (`skills/adaptar-logica-de-negocio/SKILL.md`):** entrevista al usuario una pregunta por vez (con respuesta recomendada) recorriendo las ramas de `docs/LOGICA_DE_NEGOCIO.md` (modelo, identidad, catálogo, envío, pagos, WhatsApp, cierre, localización, seguridad, fuera de alcance) y termina en un plan `docs/ADAPTACION_<negocio>.md` antes de tocar código. Vive fuera de `.claude/skills/` (ignorado por git); para usarla, copiarla a `.claude/skills/` del proyecto nuevo o a `~/.claude/skills/`.
- **Cómo se entregan los mensajes desde el panel (`src/lib/wsp-send.ts`, `components/admin/WspSendControls.tsx`):** las plantillas (`buildCustomerWhatsappUrl`, `buildOnTheWayWhatsappUrl`) siguen devolviendo links `wa.me`; el panel los separa con `parseWhatsappUrl` (teléfono + texto) y los entrega según el modo del equipo, guardado en `localStorage` (`cb_wsp_mode`, botón **WSP** del encabezado): `desktop` (por defecto) abre `whatsapp://send?phone=…&text=…` con un `<a>` oculto desde la misma pestaña, sin página intermedia ni pestañas nuevas (el link `https://api.whatsapp.com/send` siempre abre una pestaña, aunque haya app instalada); si la ventana no pierde el foco en 3 s se muestra `WspFeedbackToast` con **Copiar mensaje / Copiar número / Abrir en WhatsApp Web**; `copy` copia al portapapeles y avisa en qué chat pegar; `web` abre `web.whatsapp.com/send` siempre en la pestaña con nombre `cb_wsp`. Los `<a>` del panel llevan `onClick={wspClick}` (Ctrl/Cmd/Shift respetan el link normal). Pendiente de validar en el local: que `whatsapp://` abra también WhatsApp Business de escritorio. La tienda y el seguimiento del cliente siguen con `wa.me` (celulares). No hay API de WhatsApp Business.
- **Índice lateral de secciones (`components/admin/SectionIndex.tsx`):** puntos fijos a la izquierda en Configuración y Ganancias (en Ganancias, un punto por cierre de caja con su fecha). Scroll-spy: el de la sección visible se agranda, el hover agranda un poco, todos son clickeables (scroll suave descontando el header sticky). En pantallas angostas solo se ve el nombre del activo o del hover.
- **Horario automático del local (`src/lib/store-schedule.ts`, `lib/use-store-open.ts`):** `auto_schedule` + `weekly_schedule` (7 tramos, hora Argentina UTC-3 fija) + `manual_override_until` en `store_settings` (requiere correr el `schema.sql` actualizado). El estado real sale de `resolveStoreOpen` (se calcula al leer, sin cron; la tienda y el panel lo recalculan cada 20 s y `createOrder` lo valida en el servidor). El switch del panel pisa al horario hasta el próximo cambio (`overrideUntilForToggle`); «Volver a automático» borra el pisado. Editor de horarios en Configuración. La pantalla de seguimiento ya no muestra el «mensaje armado para WhatsApp».
- **Flujo de confirmación (decisión del usuario):** el cliente completa el checkout y se abre WhatsApp con su pedido hacia el local; a la vez el pedido queda en «Pendiente». **La app no manda mensajes de confirmación ni de cobro** (se quitó el botón «1. Pedir confirmación por WSP»): el empleado le contesta a mano por WhatsApp (envío, alias, comprobante). Cuando el cliente confirma y paga, el empleado tiene **un solo mensaje**: «Enviar seguimiento al cliente» (`trackingOnly`, marca `wsp_confirmed`), y después «Reenviar link de seguimiento». `wsp_requested` quedó en desuso (sigue en la base y la API). `buildCustomerWhatsappUrl` mantiene la variante sin confirmar solo por compatibilidad; el confirmado completo (desglose + alias + link) lo usa el botón WSP de los pedidos de mostrador. El encabezado de la tienda muestra «Abierto: <WhatsApp del local sin 549>». El pie de la tienda, el panel y la pantalla de PIN muestran «Sistema desarrollado por Luciano Gutierrez. Contacto: 3425661254» con link a WhatsApp (`src/components/DeveloperCredit.tsx`); es el contacto del desarrollador, no el del local.
- **Envío en pedidos web (delivery):** nacen con envío «a confirmar» (`delivery_fee 0`, sin zona). Antes de mandar el seguimiento (y después de pasarle el monto al cliente por WhatsApp), el empleado elige la zona (o un monto manual, `delivery_zone_id: "manual"`) en la tarjeta del panel (`PATCH /api/orders/[code]` con `delivery_zone_id` y, si es manual, `delivery_fee`); el servidor recalcula `total = subtotal + envío`. Mientras no esté fijado, el botón de seguimiento no aparece (no hay botón deshabilitado). En pedidos web, ese botón (confirmar venta) y su reenvío mandan solo «¡Tu pedido #CB-X está confirmado! … link» (`trackingOnly`); el mensaje completo de confirmado (desglose + alias + link) queda para el botón WSP de los pedidos de mostrador. El seguimiento muestra «A confirmar» hasta que se fija. `EditOrderDialog`/`updateOrderFull` ya no preseleccionan la primera zona.

## 11. Reporte de problemas (errores)

- **Quién reporta y dónde:** botón `Reportar problema` en la cabecera del panel, ícono de bandera en cada tarjeta de pedido (viene con el número cargado), link `¿No podés entrar? Reportar un problema` en la pantalla del PIN y link `¿Algo no funciona? Avisanos` en el pie de la tienda. Diálogo compartido: `src/components/ReportProblemDialog.tsx`.
- **Formulario:** tipo (Algo no funciona / Pedido con problema / Sugerencia; en tienda solo los dos primeros), qué pasó (obligatorio), pedido (opcional), urgencia (solo panel) y **captura de pantalla** (solo panel con sesión; se achica en el navegador a JPEG de 1280 px y se guarda en la tabla, **no** en el bucket público).
- **Contexto automático:** sección, ruta (el link de seguimiento se recorta a `/p/CB-X`, sin la llave), dispositivo/navegador, tamaño de pantalla, versión desplegada (`VERCEL_GIT_COMMIT_SHA`, la pone el servidor) y los últimos 5 errores técnicos del navegador (`src/lib/error-capture.ts`, solo en memoria hasta que alguien reporta).
- **Origen lo decide el servidor (`POST /api/error-reports`):** `surface: "panel"` con sesión → `panel` (acepta captura); sin sesión → `pin`; `surface: "tienda"` → `tienda` (urgencia baja, sin captura). Límites: panel 10/h por IP; sin sesión 5/h por IP y 30/h en total. Chequeo de Origin.
- **Aviso por WhatsApp (decisión del usuario):** después de guardar aparece `Enviar aviso por WhatsApp` con el resumen (`buildErrorReportWhatsappText` en `src/lib/error-reports.ts`). Panel y PIN → al desarrollador (`src/lib/developer.ts`, 3425661254). Tienda → al WhatsApp del local, en lenguaje de cliente. Si la tabla no existe todavía (falta el SQL), responde `503` con `fallback` y el aviso igual sale por WhatsApp.
- **Errores automáticos del servidor:** `publicErrorMessage` llama al reporter que registra `repository.ts` (`setSystemErrorReporter`). Solo se registran fallas de sistema: errores de base (`dbError` marca `systemDetail`), `TypeError`/`RangeError`/`ReferenceError` y throws que no son `Error`. Los mensajes de validación para el usuario no se registran. Agrupado: 1 reporte por tipo de error cada 30 min (`recordSystemError`, huella sha256 de lugar + mensaje sin números).
- **Pantallas de error:** `src/app/error.tsx` (tienda y seguimiento), `src/app/admin/error.tsx` (panel) y `src/app/global-error.tsx` muestran `Algo falló` con `Reintentar` y `Reportar este error` / `Avisarle al local` (adjunta el error técnico). Componente: `src/components/ErrorScreen.tsx`.
- **Lista en el panel:** `Configuración → Reportes de problemas` (`ErrorReportsPanel.tsx`): filtros Abiertos/Resueltos/Todos, contexto técnico desplegable, `Ver captura` (se pide aparte a `GET /api/error-reports/[code]`; la lista no trae capturas), nota y `Marcar resuelto` / `Reabrir` (`PATCH`). No se recarga con el sondeo de 2,5 s (usa un ref para `onUnauthorized`).
- **Tabla `error_reports`** (`supabase/schema.sql`): `number` identity → código `R-<n>`, `has_screenshot` columna generada, checks de `origin`/`kind`/`urgency`/`status`, RLS sin políticas públicas. **Retención:** el cron diario (`purgeOldErrorReports`) borra los resueltos hace más de 90 días y cualquier reporte de más de 180 días. La política de privacidad lo menciona.
- **Tests:** `tests/error-reports.test.ts`.

## Comandas canceladas
- «Eliminar» en el tablero NO borra: pasa la comanda a `cancelled` (PATCH) y aparece en la pestaña **Canceladas** (`CancelledOrdersPanel`). No suma a ganancias. El botón Deshacer sigue funcionando.
- Borrado definitivo: `DELETE /api/orders/[code]` con body `{pin}`; solo si la comanda ya está cancelada. PIN en `src/lib/trash-pin.ts` (por defecto `campeon`, o env `CB_TRASH_PIN`), con rate limit de intentos fallidos.
- El índice lateral de secciones (`SectionIndex`) se oculta en mobile (< md).

## Horario de entrega/retiro
- El cliente (checkout), el mostrador y la edición pueden fijar un horario opcional `scheduled_time` ("HH:MM", hora Argentina). Vacío = lo antes posible. Lógica en `src/lib/scheduled-time.ts`; columna `orders.scheduled_time` (hay que correr `supabase/schema.sql`).
- Se ve en la tarjeta del gestor (chip dorado), en la comanda térmica (bloque «ENTREGAR/RETIRA A LAS»), en el seguimiento del cliente y en el mensaje de WhatsApp.
- El crédito del desarrollador del panel va pegado al final de la página.
- **PIN de seguridad** (`src/lib/trash-pin.ts`, `campeon` por defecto o env `CB_TRASH_PIN`): además de borrar comandas canceladas, se exige para **cambiar el PIN de acceso /admin** (campo `security_pin` en `PATCH /api/settings`, mismo límite de intentos). Un empleado con el panel abierto no puede cambiar el PIN.
