# Lógica de negocio — App de pedidos para un local de comida (sin marca)

> **Para qué sirve este documento.** Describe *cómo funciona* la app: reglas, flujos, estados, fórmulas e invariantes, sin depender de la marca. Pensado para darle contexto a una IA (o a una persona) que va a reutilizar este repo en otro local de comida: hamburguesería, pizzería, sushi, rotisería, cafetería, etc.
>
> **Cómo leerlo.** Las secciones 1 a 16 explican el sistema. La 17 lista las invariantes que cubren los tests. La 18 explica el porqué de las decisiones. La 20 es el checklist para adaptarlo a otro negocio. Los nombres entre `backticks` son identificadores reales del código para ubicarlos rápido.
>
> **Fuentes de verdad en el código:** `src/types/domain.ts` (contratos), `src/lib/repository.ts` (reglas de escritura), `src/lib/whatsapp.ts` (mensajes), `src/lib/supplies.ts` (insumos), `src/lib/admin-auth.ts` (acceso), `supabase/schema.sql` (base). Si este documento y el código no coinciden, manda el código: actualizá el documento.

---

## Índice

1. [El modelo de negocio en una página](#1-el-modelo-de-negocio-en-una-página)
2. [Actores y superficies](#2-actores-y-superficies)
3. [Glosario y mapa de identificadores](#3-glosario-y-mapa-de-identificadores)
4. [Modelo de datos](#4-modelo-de-datos)
5. [Catálogo](#5-catálogo)
6. [Ciclo de vida del pedido](#6-ciclo-de-vida-del-pedido)
7. [Envío y zonas](#7-envío-y-zonas)
8. [Pagos](#8-pagos)
9. [Mensajería por WhatsApp](#9-mensajería-por-whatsapp)
10. [Seguimiento del cliente](#10-seguimiento-del-cliente)
11. [Panel operativo](#11-panel-operativo)
12. [Cierre de caja e insumos](#12-cierre-de-caja-e-insumos)
13. [Configuración del local](#13-configuración-del-local)
14. [Seguridad y acceso](#14-seguridad-y-acceso)
15. [Privacidad y retención de datos](#15-privacidad-y-retención-de-datos) (incluye 15.1 Reporte de problemas)
16. [Persistencia y sincronización](#16-persistencia-y-sincronización)
17. [Invariantes garantizadas por tests](#17-invariantes-garantizadas-por-tests)
18. [Decisiones de diseño y su porqué](#18-decisiones-de-diseño-y-su-porqué)
19. [Limitaciones conocidas y fuera de alcance](#19-limitaciones-conocidas-y-fuera-de-alcance)
20. [Guía para adaptar el repo a otro negocio](#20-guía-para-adaptar-el-repo-a-otro-negocio)

---

## 1. El modelo de negocio en una página

**Problema que resuelve.** Un local chico que vende por WhatsApp pierde tiempo tomando pedidos a mano, se equivoca con precios y direcciones, y no tiene registro de lo vendido. Las plataformas de delivery cobran comisiones altas. La app reemplaza la toma de pedidos sin sacar al local de WhatsApp, que es donde ya están sus clientes.

**Idea central.** La web **arma y guarda** el pedido. **WhatsApp** sigue siendo el canal para confirmar y para cobrar. No hay pasarela de pago ni cuentas de usuario.

**Flujo resumido:**

1. El cliente arma el carrito en la tienda web y completa nombre, teléfono, entrega y forma de pago.
2. El servidor **recalcula todos los precios**, guarda el pedido con un código correlativo (`CB-131`) y genera un mensaje prearmado.
3. El navegador abre WhatsApp hacia el número del local con ese mensaje, y la página pasa al **seguimiento en vivo** del pedido.
4. En el panel, el pedido aparece solo en la columna "Pendiente" (la app **no manda** ningún mensaje de confirmación). El empleado le contesta al cliente **a mano en su WhatsApp**, que ya tiene el pedido escrito. Si es delivery, le informa el envío y lo **fija en la tarjeta** (zona o monto manual).
5. Cuando el cliente confirma y manda el comprobante (si transfiere), el empleado toca **"Enviar seguimiento al cliente"**: es el único mensaje que la app arma en este paso, e incluye el link de seguimiento. Marca la **venta concretada**.
6. El pedido avanza por cocina, luego reparto o retiro, y termina en entregado. Se imprime una **comanda térmica de 80 mm** para quien cocina (sin precios de ítems; con el recuadro de pago para el repartidor, §11.2).
7. Al terminar la jornada, **Cerrar caja** archiva los pedidos entregados y calcula totales por medio de pago, envíos, lo vendido e insumos consumidos.
8. A los 30 días, un cron borra los datos personales y conserva importes y productos.

**También existe la venta de mostrador (POS):** el empleado carga a mano un pedido de alguien que llamó, escribió solo por WhatsApp o está en el local. Ese pedido nace ya confirmado.

---

## 2. Actores y superficies

| Actor | Superficie | Ruta | Acceso |
|---|---|---|---|
| Cliente | Tienda (catálogo + carrito + checkout) | `/` | Público |
| Cliente | Seguimiento en vivo de su pedido | `/p/[code]/[key]` (y el viejo `/p/[code]?k=`) | Llave secreta en el link |
| Cliente | Buscador "Mi pedido" | modal en `/` → `POST /api/orders/lookup` | Código + últimos 4 del teléfono |
| Cliente | Política de privacidad | `/privacidad` | Público |
| Empleado / dueño | Panel operativo | `/admin` | PIN → cookie de sesión |
| Cocinero | Comanda impresa 80 mm | desde el panel | Papel (no hay pantalla de cocina) |
| Sistema | Limpieza diaria de datos personales | `/api/cron/cleanup` | `Authorization: Bearer CRON_SECRET` |
| Sistema | Healthcheck | `/api/health` | Público |

Secciones del panel: **Pedidos** (kanban + POS + buscador), **Carta y Precios**, **Ganancias** (arqueo abierto + historial de cierres) y **Configuración**.

---

## 3. Glosario y mapa de identificadores

Varios identificadores del código conservan nombres del rubro original (hamburguesería). Su significado genérico:

| Identificador en el código | Significado genérico |
|---|---|
| `titulares` | Categoría **principal** del sistema (fija, no se puede borrar). En la UI se llama "Hamburguesas". |
| `refuerzos` | Otra categoría de productos principales (ej. ediciones especiales). Es configurable. |
| `papas` | Categoría de **acompañamientos** (se venden solos, a precio de lista). |
| `combos` | Categoría de **combos/promos**: un producto con precio propio que agrupa otros productos (`combo_items`). |
| `patties` (medallones) | Unidad del **insumo principal** que escala por variante (carne, porción de masa, piezas). |
| Variante `simple` / `doble` / `triple` | Tamaños con distinta cantidad de insumo principal (`patties`) y precio. |
| `bread` (pan) | Insumo base por unidad que se cuenta en el cierre (pan, masa, base). |
| `isCheddarSlices` | Marca de un ingrediente que se **cuenta como insumo** en el cierre (fetas de queso). |
| `trays_per_unit` (bandejas) | Envases o porciones de acompañamiento por unidad vendida. |
| `pending_wsp` | Estado "pendiente de confirmar por WhatsApp" (o recién cargado en mostrador). |
| `wsp_requested` | En desuso: el panel ya no lo marca (antes indicaba que se había mandado el pedido de confirmación). Se conserva en la base y la API por compatibilidad. |
| `wsp_confirmed` | El cliente confirmó y pagó, y se le mandó el link de seguimiento: **venta concretada**. |
| `CB-` | Prefijo del código de pedido. |
| `cb_admin` | Cookie de sesión del panel. |
| `source: "web" \| "pos"` | Origen: tienda online o mostrador. |
| `closure_id` | Cierre de caja que archivó el pedido (`null` = caja abierta). |

---

## 4. Modelo de datos

Contratos en `src/types/domain.ts`. Tablas en `supabase/schema.sql`: `store_settings` (una fila, `id = 1`), `products`, `orders`, `cash_closures`, `rate_limits` y la función `rate_limit_hit`.

### 4.1. `StoreSettings` (configuración global, una sola fila)

| Campo | Uso |
|---|---|
| `is_open` | Interruptor manual de abierto/cerrado. Con el local cerrado, la tienda **no acepta pedidos web** (el POS sí). Con el horario automático activo, vale solo mientras dura el pisado manual. |
| `auto_schedule` | Si es `true`, el local abre y cierra solo según `weekly_schedule`. Por defecto `false`. |
| `weekly_schedule` | 7 tramos (domingo a sábado): `{enabled, open, close}` en `HH:MM`, hora de Argentina (UTC-3). Si `close <= open` el tramo cruza la medianoche. Default: miércoles a domingo 20:30 a 23:30. |
| `manual_override_until` | Hasta cuándo el switch manual pisa al horario (fecha ISO). Pasado ese momento vuelve solo al horario. |
| `schedule_label`, `closed_message` | Textos que se muestran al cliente (horario y mensaje de cerrado). |
| `delivery_zones: DeliveryZone[]` | Zonas `{id, name, price}` editables. |
| `delivery_fee` | Legado: precio de envío único. Se sincroniza con la primera zona al guardar zonas. |
| `whatsapp_number` | Número del local en formato internacional sin `+` (`549…`). Destino del mensaje prearmado y número visible en la cabecera. |
| `transfer_alias` | Alias o CBU para transferencias. Va en los mensajes y en el seguimiento. |
| `pickup_address` | Dirección de retiro. |
| `burgers_section_title` | Título de la sección principal de la carta. |
| `categories: CategoryConfig[]` | Categorías dinámicas (ver §5.1). |
| `admin_pin` | Hash scrypt del PIN. **Nunca** sale en respuestas públicas (`sanitizePublicSettings`). |

### 4.2. `Product`

| Campo | Uso |
|---|---|
| `id`, `slug` | Id estable (slug del nombre + 4 dígitos al crear). |
| `category` | Id de categoría, `"combos"` o `"papas"`. |
| `bread` | Insumo base (o `null`). Se normaliza al contar (`normalizeBreadName`). |
| `variants: ProductVariant[]` | `{id, label, patties, price, compareAtPrice?}`. `compareAtPrice` se muestra tachado como "antes". |
| `includes_fries` | Si incluye acompañamiento. `null` = se infiere (§5.3). |
| `ingredients: ProductIngredientModule[]` | Receta modular (§5.4). `null` = se infiere. |
| `combo_items: ComboComponentItem[]` | Solo combos: componentes con producto, variante y cantidad. |
| `trays_per_unit`, `extra_supplies` | Insumos extra que cuenta el cierre (envases, etc.). |
| `is_available` | Stock on/off. Un producto no disponible no se puede pedir (el servidor lo rechaza). |
| `sort_order` | Orden en la carta. |

### 4.3. `Order`

| Campo | Uso / regla |
|---|---|
| `id` | UUID v4 aleatorio. Es el **secreto** del seguimiento (los primeros 12 hex forman la llave del link). |
| `code` | `CB-<n>` correlativo, **público y adivinable**. Nunca alcanza solo para ver el pedido. |
| `source` | `web` o `pos`. |
| `customer_name` | Obligatorio siempre (web y POS). |
| `customer_phone` | Obligatorio en web, opcional en POS (cliente presencial). |
| `fulfillment_type` | `delivery` o `pickup`. |
| `address`, `address_notes` | Obligatoria si es delivery. |
| `delivery_zone_id`, `delivery_zone_name` | Zona aplicada, `"manual"` para monto a mano, o `null` = envío **a confirmar**. |
| `payment_method` | `cash` o `transfer`. |
| `cash_tendered` | Con cuánto paga en efectivo (opcional). Sirve para calcular el vuelto. |
| `items: OrderItem[]` | **Foto** de cada línea al momento del pedido (nombre, variante, precio unitario, comentario, quitas, componentes del combo). |
| `subtotal`, `delivery_fee`, `total` | Invariante: `total = subtotal + delivery_fee`, siempre. |
| `status` | Máquina de estados (§6.4). |
| `whatsapp_message` | Mensaje prearmado cliente→local, generado al crear el pedido. |
| `wsp_requested`, `wsp_confirmed` | `wsp_requested` en desuso; `wsp_confirmed` = venta concretada (§6.5). |
| `closure_id` | `null` mientras la caja está abierta. |
| `created_at`, `updated_at` | `updated_at` se usa para el vencimiento del seguimiento y para la retención. |

`OrderItem` guarda `productId`, `name`, `category`, `bread`, `variantId`, `variantLabel`, `patties`, `unitPrice`, `quantity`, `comment`, `removed_ingredients` y `combo_items`. **Los precios quedan congelados en el pedido.** Si después cambia la carta, el pedido no cambia.

### 4.4. `CashClosure` (cierre de caja)

`id` (`CAJA-xxxxxx`), `closed_at`, `date_key` (fecha `YYYY-MM-DD` en la zona horaria del local), `orders_count`, `total_amount`, `cash_amount`, `transfer_amount`, `delivery_fees_total`, `items_summary` (lo vendido agrupado), `orders_detail` (copia de cada pedido) y `supplies_summary` (insumos). Es una **foto inmutable**: no se recalcula aunque cambie la carta.

---

## 5. Catálogo

### 5.1. Categorías

- Viven dentro de `settings.categories` como `{id, name, pricing_mode, is_system, sort_order}`.
- `pricing_mode`:
  - `"burgers"`: productos con **tamaños** (variantes con `patties > 0`, ej. Simple/Doble/Triple). Por defecto incluyen acompañamiento y llevan insumo base (`bread`, default "Pan Brioche").
  - `"single"`: un solo precio, sin insumo base (acompañamientos, bebidas, postres).
- La categoría principal `titulares` es **de sistema**: `normalizeCategories` la agrega si falta y no se puede borrar.
- `combos` **no** es una categoría editable: es una sección fija que se muestra arriba.
- Borrar una categoría **no borra sus productos** (quedan sin sección hasta reasignarlos). Las categorías se pueden reordenar.

### 5.2. Variantes y precios

- Cada producto tiene una o más variantes con precio > 0 (al crear, se descartan las de precio 0 o inválido).
- `compareAtPrice` es opcional y se muestra tachado: sirve para "precio de lanzamiento" o promos.
- Precios en **enteros** de moneda local (sin centavos). Se formatean con `formatARS` (`Intl`, `es-AR`, `ARS`, 0 decimales).

### 5.3. Acompañamiento incluido

- `doesProductIncludeFries(product)`: si `includes_fries` es booleano se usa tal cual. Si no: acompañamientos y combos no lo incluyen, y las categorías `burgers` sí.
- Los acompañamientos se venden solos, a precio de lista. **No hay acompañamiento extra con descuento** al comprar un principal (se eliminó a pedido del negocio). Para ofertas de ese tipo se usan los **combos** (§5.5).

### 5.4. Recetas modulares (ingredientes)

`ProductIngredientModule = {id, name, quantity, scaleWithPatties?, isCheddarSlices?, removableByCustomer?}`.

- **Para qué sirven:** (a) el cliente puede **quitar ingredientes con un toque** en la tienda (chips), y (b) el cierre de caja **cuenta insumos** a partir de la receta.
- `scaleWithPatties: true`: la cantidad se multiplica por el insumo principal de la variante (ej. 2 fetas por medallón → una Triple usa 6).
- Resolución de la receta efectiva (`getEffectiveProductModules`), en orden: `product.ingredients` guardado → receta conocida por id (`KNOWN_BURGER_MODULES`) → inferencia desde la descripción (`inferModulesFromDescription`). Acompañamientos y combos no tienen receta.
- **Quitas:** las elegidas viajan como `removed_ingredients`, y además `mergeRemovedIntoComment` antepone `Sin X, Sin Y · ` al comentario del ítem. Así impactan en cocina, comanda, WhatsApp y cierre aunque otro lector solo mire el comentario.
- El panel permite armar y editar la receta, y reconstruir la descripción desde los módulos (`buildDescriptionFromModules`).

### 5.5. Combos y promos

- Un combo es un `Product` con `category: "combos"`, precio propio y `combo_items` (cada componente: producto, variante, cantidad).
- Al pedir, el servidor **hidrata** los componentes con los datos vivos de la carta (nombre, pan, medallones de la variante) y guarda la foto en el ítem.
- Los componentes se detallan en todos lados: card, modal, carrito, mensaje de WhatsApp, seguimiento, POS, comanda y cierre.
- El insumo consumido por un combo se calcula **por sus componentes** (§12.3).
- En la tienda, las promos se muestran de a una, en un carrusel automático con pausa por interacción y `prefers-reduced-motion`.

### 5.6. Disponibilidad

- `is_available: false` oculta o deshabilita el producto en la tienda. El servidor rechaza pedidos que lo incluyan ("no está disponible en este momento").
- Con el local cerrado (`is_open: false`), todos los botones de agregar quedan deshabilitados y se muestra `closed_message`.
- **Apertura y cierre automáticos (`src/lib/store-schedule.ts`):** con `auto_schedule` activo el estado sale del `weekly_schedule` (se calcula al leer, sin cron; la tienda y el panel lo recalculan cada 20 s). El switch «Local Abierto/Cerrado» del panel **pisa** al horario: guarda `is_open` y `manual_override_until` = próximo cambio programado (si el estado elegido ya coincide con el horario, no hay pisado). El panel muestra «Automático · abre/cierra HH:MM» o «Manual hasta HH:MM · Volver a automático». Cambiar el horario o activarlo/desactivarlo borra el pisado. El servidor también valida el estado al crear un pedido web.

---

## 6. Ciclo de vida del pedido

### 6.1. Creación desde la tienda (`POST /api/orders`, `source: "web"`)

Validaciones, en orden:

1. **Antispam:** máximo 12 pedidos por IP y 4 por teléfono cada 10 min (`429`).
2. Nombre y teléfono obligatorios. Dirección obligatoria si es delivery. Entre 1 y 40 ítems.
3. Local abierto (estado resuelto con `resolveStoreOpen`: switch manual, horario automático y pisado vigente). Si está cerrado: error.
4. Por cada ítem: el producto existe y está disponible, la variante existe, la cantidad se ajusta a 1–20 y el comentario se sanea (220 caracteres, 260 con las quitas).
5. **Precio recalculado en el servidor** desde la carta. El `unitPrice` que manda el navegador **se ignora** (hay un test que lo verifica).
6. **Envío:** la web **no asigna zona**. Un delivery web nace con `delivery_fee = 0` y `delivery_zone_id = null`, o sea **envío a confirmar**. Aunque el navegador mande una zona, se ignora.
7. `total = subtotal + delivery_fee`.
8. Efectivo: si el cliente indicó con cuánto paga, debe ser mayor o igual al total. Si no indicó nada, se acepta (es opcional).
9. Código: `CB-<máximo existente + 1>` con 3 dígitos mínimo (el primero es `CB-001`). Si hay choque de unicidad, prueba hasta 6 números siguientes y después usa un respaldo con el timestamp.
10. Se genera `whatsapp_message` (§9.1) y se guarda con `status: "pending_wsp"`, `wsp_confirmed: false`.

Después de guardar, el navegador:

- recuerda el pedido en `localStorage` (`cb_recent_orders`, últimos 5),
- abre `wa.me/<número del local>?text=<mensaje prearmado>`,
- navega al seguimiento `/p/<code>/<llave>`.

> El pedido se guarda **antes** de abrir WhatsApp. Si el cliente nunca manda el mensaje, el pedido igual aparece en el panel y el empleado puede escribirle.

### 6.2. Creación desde el mostrador (POS, `source: "pos"`)

- Requiere sesión de admin.
- Teléfono opcional (sin teléfono, el pedido se marca "Local" y no tiene botón de WhatsApp).
- Funciona **aunque el local esté cerrado** al público.
- Puede asignar zona de envío. Si es delivery y no se eligió zona, toma la **primera zona** de la lista.
- Nace con `wsp_confirmed: true`: **venta ya concretada**, se salta el paso de confirmación.
- No valida que el efectivo cubra el total (lo maneja el cajero).
- El diálogo del POS se limpia siempre al cerrarse (`resetPos`).

### 6.3. Edición de un pedido (`PUT /api/orders/[code]`, `updateOrderFull`)

- Se pueden cambiar cliente, entrega, zona, dirección, pago e ítems.
- **Regla de precio en la edición (`resolveEditedUnitPrice`):**
  1. Si la línea ya existía (mismo producto y variante), **conserva su precio original**: no se le cobra al cliente un aumento posterior.
  2. Si es una línea nueva, toma el precio actual de la carta (o el del acompañamiento con descuento).
  3. Solo si el producto ya no existe, usa el precio enviado, acotado a 0–500.000.
- **Envío al editar:** si se elige una zona, se aplica. Si no se elige y el pedido ya era delivery, **mantiene** el envío y la zona que tenía. Nunca se preselecciona la primera zona: un pedido "a confirmar" sigue "a confirmar".
- Se recalcula `total = subtotal + envío`.

### 6.4. Máquina de estados

```
                 ┌──────────────── pickup ───────────────┐
                 │                                        ▼
pending_wsp ──► preparing ──► delivering (solo delivery) ──► completed ──► [cierre de caja]
   ▲              │   ▲            │   ▲                       ▲
   │              │   └── Atrás ───┘   │                       │
   └── Atrás ─────┘                    │                       │
                  └──► ready_pickup (solo pickup) ─────────────┘
                                                    (cancelled: estado existe, sin flujo en la UI)
```

| Estado | Columna del panel | Avanza a | Retrocede a |
|---|---|---|---|
| `pending_wsp` | 1 · Pendiente | `preparing` ("Confirmar a cocina"), **solo si `wsp_confirmed`** | — |
| `preparing` | 2 · En preparación | delivery → `delivering`; pickup → `ready_pickup` o atajo `completed` | `pending_wsp` |
| `delivering` | 3 · En reparto (solo delivery) | `completed` | `preparing` |
| `ready_pickup` | 4 · bloque "Por entregar en local" | `completed` | `preparing` |
| `completed` | 4 · bloque "Entregados" | (cierre de caja) | `delivering` (delivery) o `ready_pickup` (pickup) |
| `cancelled` | — | — | — |

Reglas:

- **Un pedido de retiro nunca pasa por "En reparto".** Por compatibilidad, un `delivering` con `fulfillment_type: pickup` se trata como `ready_pickup`.
- El bloqueo de "Confirmar a cocina" sin venta concretada está en la UI. La API `PATCH` acepta cualquier estado válido (es una herramienta del admin).
- **No hay flujo de cancelación en la UI:** un pedido que no va se **borra** (con opción de Deshacer). El estado `cancelled` existe y el resto del sistema lo respeta (no suma en caja, el buscador no lo encuentra, el seguimiento vence).
- Si el CHECK constraint de la base no acepta `ready_pickup` (base sin migrar), se guarda como `delivering`, que para un pickup equivale a lo mismo.

### 6.5. Confirmación por WhatsApp (solo pedidos web)

La conversación de confirmación la hace el empleado **a mano en su WhatsApp**: el pedido ya le llegó escrito por el cliente (§9.1) y se cargó solo en "Pendiente". La app no manda mensajes de confirmación ni de cobro; solo arma el del seguimiento.

En la tarjeta del pedido pendiente:

0. **Si es delivery y el envío no está fijado:** aparece "Elegir zona de envío", con un desplegable de zonas y un campo "Otro monto". El botón de seguimiento **no aparece** hasta fijar el envío. El empleado le pasa el monto al cliente por WhatsApp y lo fija en la tarjeta: `PATCH /api/orders/[code]` con `delivery_zone_id` (o `"manual"` + `delivery_fee`), y el servidor recalcula el total. Un monto manual de **0** cuenta como fijado (envío gratis).
1. **"Enviar seguimiento al cliente":** cuando el cliente confirmó (y mandó el comprobante, si paga por transferencia), abre WhatsApp con el mensaje corto **"pedido confirmado + link"** (§9.4) y marca `wsp_confirmed = true` → "Venta concretada · Seguimiento enviado". Se puede desmarcar.
   - Ya confirmado, el botón pasa a "Reenviar link de seguimiento" y manda ese mismo mensaje.
   - El mensaje se entrega según el modo del equipo (§9) y **dentro del toque** del usuario, antes del fetch, para que el navegador no bloquee la apertura.
   - Sin teléfono, el botón es "Marcar venta confirmada" (no envía nada).

Los pedidos POS nacen confirmados. Su botón "WSP" de la cabecera manda directamente el mensaje de confirmado (con alias si es transferencia), útil para clientes que pidieron solo por WhatsApp.

### 6.6. Borrado y Deshacer

- Borrar un pedido o un producto es definitivo en la base, pero la UI guarda una **foto** y ofrece **Deshacer** durante ~8 s (`UndoBanner`).
- Restaurar (`/api/orders/restore`, `/api/products/restore`) **no confía en la foto**: la reconstruye campo por campo, con saneado y límites (`sanitizeOrderSnapshot`, `sanitizeProductSnapshot`).
- Todas las acciones destructivas tienen Deshacer: ítem del carrito, del POS o de la edición, pedido, producto, variante, módulo, componente de combo, categoría y zona.

---

## 7. Envío y zonas

- Zonas `{id, name, price}` editables en Configuración. Hay 5 por defecto en `DEFAULT_DELIVERY_ZONES` (se reemplazan por las del local). `normalizeDeliveryZones` sanea y migra nombres viejos.
- **Tienda:** el cliente ve "El envío se suma al total (desde $X). Te confirmamos el monto exacto por WhatsApp antes de que pagues". `$X = getDeliveryFromPrice` = precio de la zona más barata. La web **no** pide zona: el cliente no siempre sabe en cuál cae, y una zona mal elegida termina en reclamo.
- **Panel:** el empleado decide la zona mirando la dirección y la fija antes de pedir la confirmación (§6.5).
- **POS:** el empleado elige la zona al cargar.
- **Seguimiento:** muestra "A confirmar por WhatsApp" mientras `delivery_fee` sea 0 y no haya zona. Después muestra el monto.
- **Mensaje prearmado del cliente:** con envío 0 dice "Envío: a confirmar (desde $X)".
- **Cierre:** suma `delivery_fee` en `delivery_fees_total` ("Envíos incluidos"). Los envíos **están incluidos** en el total, no se suman aparte.

---

## 8. Pagos

No hay pasarela. Dos medios:

| Medio | Reglas |
|---|---|
| **Efectivo** (`cash`) | `cash_tendered` opcional. En web, si se indica, debe ser ≥ total. Vuelto = `cash_tendered − total` cuando es mayor. "Pago justo" cuando es igual. |
| **Transferencia** (`transfer`) | El cliente transfiere al `transfer_alias` y manda el comprobante por WhatsApp. El alias aparece en el mensaje prearmado, en los mensajes 1 y 2, y en el seguimiento (copiable). El monto pedido es **el total con envío ya fijado**. |

El cierre separa `cash_amount` y `transfer_amount` según `payment_method`. Siempre se cumple que suman `total_amount`.

---

## 9. Mensajería por WhatsApp

Todo por links `https://wa.me/<número>?text=<texto url-encoded>`. Sin API de WhatsApp Business: el empleado aprieta "enviar" en su propio WhatsApp.

**Entrega en el panel (`src/lib/wsp-send.ts`).** Las plantillas siguen generando el link `wa.me`; el panel lo descompone (`parseWhatsappUrl`: teléfono + texto) y lo entrega según un modo que se guarda **por dispositivo** (`localStorage`, botón «WSP» del encabezado):
- **App de escritorio (por defecto):** abre `whatsapp://send?phone=…&text=…` desde la misma pestaña. Es un esquema de la app, así que no pasa por la página intermedia de WhatsApp ni abre pestañas (el link `https://api.whatsapp.com/send` siempre abre una, aunque la app esté instalada). La primera vez el navegador pregunta si abrir WhatsApp. Como no se puede saber si la app está instalada, si la ventana no pierde el foco en 3 s aparece un aviso con «Copiar mensaje», «Copiar número» y «Abrir en WhatsApp Web».
- **Copiar mensaje:** copia el texto y avisa en qué chat pegarlo (nombre y últimos 4 dígitos).
- **WhatsApp Web:** `web.whatsapp.com/send` siempre en la misma pestaña (nombre fijo), sin apilar ventanas.

Abrir el chat no confirma el envío (como antes): el estado se marca al tocar el botón. La tienda y el seguimiento del cliente usan `wa.me` normal (el cliente suele estar en el celular). Ver §19 para el pendiente de validar con WhatsApp Business de escritorio.

### 9.1. Cliente → local: mensaje prearmado (`buildWhatsappMessage`)

Se genera al crear el pedido y se guarda en `order.whatsapp_message`. Estructura:

```
*<NOMBRE DEL LOCAL> — PEDIDO #CB-131*
Cliente / Tel
Entrega: Delivery — <zona> ($envío)  |  Delivery (envío a confirmar)  |  Retiro en local + punto de retiro
Dirección / Referencia
DETALLE DEL PEDIDO
• 2x Producto (Variante) — $línea
  - componentes del combo (cantidades multiplicadas)
  _Comentario:_ Sin cebolla · Bien cocida
Subtotal / Envío (zona o "a confirmar (desde $X)") / TOTAL
Pago: Transferencia (Alias …) | Efectivo (Abona con $X · Vuelto $Y) | Efectivo (Pago justo) | Efectivo
```

### 9.2. Local → cliente: pedido de confirmación (ya no lo usa el panel)

El panel **no manda** este mensaje: la confirmación y el cobro los hace el empleado escribiendo a mano. `buildCustomerWhatsappUrl` conserva la variante sin confirmar (desglose, total y alias si es transferencia) por compatibilidad y tests, pero ningún botón la usa.

### 9.3. Local → cliente: confirmado completo (pedidos de mostrador)

> ¡Tu pedido está confirmado! {desglose}{frase de transferencia} Para ver el estado de tu pedido entrá acá: {link}

Lo usa el botón "WSP" de los pedidos POS: esos clientes no escribieron por la web, así que este mensaje lleva desglose y alias (si es transferencia).

### 9.4. Local → cliente: confirmado corto (`trackingOnly`, pedidos web)

> ¡Tu pedido *#CB-131* está confirmado! Para ver el estado de tu pedido entrá acá: {link}

Lo manda el botón "Enviar seguimiento al cliente" y su reenvío. Solo el link: el desglose y el alias ya los pasó el empleado por WhatsApp y están en el mensaje del cliente.

### 9.5. Local → cliente: salió el cadete (`buildOnTheWayWhatsappUrl`)

> ¡Hola {nombre}! Tu pedido *#CB-131* ya salió y el cadete va en camino. {Tené a mano *$total* en efectivo (te llevamos vuelto de $X).} ¡Que lo disfrutes!

Desde la tarjeta en "En reparto". La frase de efectivo solo aparece si paga en efectivo, y el vuelto solo si el cliente indicó con cuánto paga. Con transferencia no menciona el pago.

### 9.6. Normalización de teléfonos (`normalizeArgentinePhone`)

Lleva cualquier formato al internacional móvil `549 + área + número`. Quita el `0` y el `15`, y completa el área por defecto (`342`) si el número tiene 7 dígitos. **Es específica de Argentina y de un código de área:** hay que adaptarla en otro país o ciudad (§20).

---

## 10. Seguimiento del cliente

- **Link:** `/p/<code>/<llave>`. Llave = primeros 12 hex del UUID del pedido (48 bits aleatorios, `shortTrackingKey`). También acepta el UUID completo y el formato viejo `?k=`.
- **Acceso:** sin llave válida → `404` (con límite de 30 intentos fallidos por IP cada 10 min). El admin con sesión puede verlo sin llave.
- **Vencimiento:** 4 h después de pasar a `completed` o `cancelled` (según `updated_at`) responde `410` y la página muestra "Este link ya venció" **sin datos del cliente** (`isTrackingExpired`).
- **Antes de la confirmación:** mientras el pedido es `pending_wsp` y `wsp_confirmed` es falso (el local todavía no mandó el link de seguimiento), la página **no muestra el seguimiento**: solo «¡Tu pedido se envió con éxito!», el código, la hora, «Esperando la confirmación del local…», el **detalle completo del pedido** (datos, ítems, alias de transferencia con botón de copiar y totales) y un link para reabrir el chat de WhatsApp si no se abrió. Sigue consultando cada 2,5 s: al confirmar, la misma pantalla pasa sola al seguimiento (con aviso sonoro).
- **En vivo (ya confirmado):** pide el pedido cada 2,5 s y muestra estado, progreso en 4 pasos (Confirmar/Confirmado → En plancha → En reparto/Listo para retirar → Entregado), desglose, alias copiable y botón para reenviar o copiar el mensaje prearmado.
- **Aviso con sonido** (`useStatusChime`): suena (Web Audio, sin archivos) y vibra cuando cambia el estado o se confirma el pedido. El navegador habilita el audio recién con el primer toque, y el audio se reanuda al volver a la pestaña o con cualquier toque (al pasar por WhatsApp queda suspendido). Se puede apagar, y la preferencia queda en `localStorage`.
- **Buscador "Mi pedido"** (`POST /api/orders/lookup`): código + **últimos 4 del teléfono**. Acepta `CB-131`, `cb131`, `#CB-131` o `131`. Siempre responde el mismo `404` ante cualquier fallo, y solo devuelve `{code, k}`. Límites: 10 fallos por IP cada 15 min y 5 fallos por pedido cada 60 min (se consulta **antes** de buscar, para frenar intentos repartidos entre varias IPs). No encuentra pedidos cancelados ni de mostrador sin teléfono. Debajo lista los últimos 5 pedidos de ese navegador.

Textos de estado para el cliente: pantalla de espera «¡Tu pedido se envió con éxito!» (pendiente sin confirmar) → "Pedido confirmado" → "En preparación" → "En reparto" o "Listo para retirar en el local" → "Entregado".

---

## 11. Panel operativo

### 11.1. Kanban de pedidos (4 columnas)

1. **Pendiente WSP/Mostrador** (`pending_wsp`): orden **FIFO** por `created_at`, numerado `#1…#N` (posición en la cola). Cada tarjeta muestra la espera en minutos y, en los web, el bloque de confirmación (§6.5).
2. **En preparación** (`preparing`): muestra el total de insumo principal en cocina ("X med. en plancha", `getOrderTotalPatties`).
3. **En reparto** (`delivering`): solo delivery. Con teléfono, botón **"Avisar por WSP que salió el cadete"** (§9.5) en el detalle y, **con la tarjeta contraída**, un link verde **"Avisar al cliente"** que manda el mismo mensaje. Al tocarlo queda en verde ("Cliente avisado"), solo como marca visual (no se guarda). Con la tarjeta contraída, **todos los mensajes de WhatsApp van como hipervínculo verde subrayado**: en **Pendiente** sin confirmar, «Enviar seguimiento al cliente» (marca la venta concretada y manda el link, §9.4); en **Pendiente de mostrador** ya confirmado, «Avisar al cliente» con la confirmación completa (§9.3). En pedidos web ya confirmados no hay link: el cliente fue avisado al enviar el seguimiento (el reenvío está en el detalle).
4. **Entregado**, dividida en dos bloques: arriba **"Por entregar en local"** (`ready_pickup`) y abajo **"Entregados"** (`completed` sin `closure_id`). **Solo estos últimos entran en el cierre de caja.**

Cada tarjeta permite: editar, borrar (con Deshacer), imprimir comanda, avanzar, retroceder y, en algunos casos, un atajo (pickup en preparación → "Ya entregado").

**Tarjetas desplegables.** Por defecto cada tarjeta está **contraída** y muestra lo mínimo para operar: posición, código, nombre, espera, tipo de entrega con zona o "Envío a confirmar", insumo principal, resumen de lo pedido, aviso de comentarios o ingredientes quitados, pago, total y **un solo botón con el próximo paso** del pedido (elegir zona, enviar seguimiento al cliente, confirmar a cocina, enviar a reparto, entregar). Tocando el resumen se despliega el detalle completo con el resto de las acciones. El navegador recuerda qué tarjetas quedaron abiertas, cada columna tiene "Expandir / Contraer" todas, y un pedido recién llegado titila unos segundos. Las zonas de envío se eligen en un desplegable de una línea.

### 11.2. Comanda térmica 80 mm (`ThermalTicketDialog`)

- Blanco y negro puro, fuente monoespaciada, **sin precios de ítems** (es para cocina).
- **Recuadro de pago** debajo del cliente y la dirección, para que el repartidor no tenga que preguntar: en **efectivo** dice `COBRAR (EFECTIVO)` y el **total de la venta** (nada más). En **transferencia** dice siempre `PAGADO` (nunca se imprime «sin confirmar»). Pedido cancelado: sin recuadro. Aplica a delivery y a retiro.
- En delivery, un recuadro destacado con "ENVIAR A (ZONA):", dirección y referencia.
- Lista ítems, variantes, componentes de combo, quitas y comentarios.
- Al pie, solo "TOTAL MEDALLONES PLANCHA: X" (el insumo principal total). Los acompañamientos ya figuran en los ítems.
- Se imprime desde un portal propio para que el scroll del modal no corte el ticket.

### 11.3. Carta y precios

Edición rápida de precio y stock por variante. Alta y edición completa de productos (imagen, variantes, receta modular, acompañamiento incluido, insumos extra) y de combos (componentes). Imágenes: solo PNG/JPG/WebP con firma de bytes válida, hasta ~5 MB.

### 11.4. Ganancias

Arqueo abierto (lo entregado sin cerrar) e historial de cierres por fecha, con detalle, insumos y reimpresión de comandas.

---

## 12. Cierre de caja e insumos

### 12.1. Qué entra

Todos los pedidos con `status = completed` y `closure_id = null`. Si no hay ninguno: error "No hay pedidos entregados pendientes de cierre de caja". El diálogo de confirmación avisa si quedan pedidos abiertos en preparación, en reparto o por entregar (no los incluye).

### 12.2. Totales (`buildClosureFromOrders`)

```
total_amount        = Σ order.total
cash_amount         = Σ order.total  (payment_method = cash)
transfer_amount     = Σ order.total  (payment_method = transfer)
delivery_fees_total = Σ order.delivery_fee        (incluido en total_amount)
orders_count        = cantidad de pedidos
items_summary       = agrupado por (nombre, variante): Σ cantidad, Σ unitPrice×cantidad; orden por cantidad desc
date_key            = fecha del cierre en la zona horaria del local
```

Después de guardar el cierre, se marca `closure_id` en cada pedido incluido. Lo que muestra el diálogo de confirmación coincide 1:1 con lo que queda guardado.

### 12.3. Insumos (`calculateSuppliesSummary`)

Se calculan con la carta **viva** (si el producto sigue existiendo) y caen en la foto del ítem como respaldo:

- **Insumo principal (`total_patties`):** `patties de la variante × cantidad`. En combos: `Σ (patties del componente × cantidad del componente) × cantidad del combo`.
- **Insumo base por tipo (`breads`):** 1 por unidad con `bread` (normalizado). En combos, por componente.
- **Insumo de receta contado (`total_cheddar_slices`):** para cada módulo con `isCheddarSlices` (o nombre que coincide): `quantity × (patties si scaleWithPatties) × unidades`. **Se resta automáticamente** si en esa línea el cliente quitó el ingrediente por chip o escribió "sin queso" / "sin cheddar" en el comentario.
- **Envases (`total_trays`)** y **extras (`extra_supplies`)**: se calculan, pero el resumen visible del cierre muestra solo los tres primeros (decisión del dueño).

> Para otro rubro, estos tres conteos son los que hay que redefinir: qué es la "unidad principal", qué es la "base" y qué ingrediente se controla (ej. pizzería: bollos de masa, cajas, kg de muzzarella).

---

## 13. Configuración del local

Editable desde el panel (`PATCH /api/settings`, requiere sesión): abierto/cerrado, zonas y precios de envío, número de WhatsApp, alias, dirección de retiro, título de la sección principal, horario y mensaje de cerrado, categorías (crear, reordenar, borrar) y PIN.

**Cambio de PIN:** mínimo 6 caracteres, se guarda con scrypt. **Invalida todas las demás sesiones** y renueva la cookie de quien lo cambió.

---

## 14. Seguridad y acceso

### 14.1. Modelo general

- El navegador **nunca** habla con la base. Todo pasa por `/api` y el servidor usa la clave de servicio. Las tablas tienen RLS activo sin políticas públicas.
- Datos públicos (`getAppState({ includePrivate: false })`): carta y configuración saneada. **Sin pedidos ni cierres.** El snapshot completo (`scope: "admin"`) solo sale con sesión válida.
- Toda ruta que modifica datos pasa por `requireAdminPin`, salvo crear un pedido web y buscar o ver un pedido con su llave.

### 14.2. Sesión del panel

- `POST /api/admin/auth` con el PIN → cookie `cb_admin` httpOnly, `SameSite=Strict`, `Secure` en producción, **6 h**.
- Valor: `<expiración>.<HMAC-SHA256(secreto, expiración + "." + huellaDelPIN)>`. La huella es un hash del PIN guardado: **cambiar el PIN invalida todas las sesiones**.
- El secreto sale de `ADMIN_SESSION_SECRET`, o se deriva de la clave de servicio.
- En métodos que no son GET se verifica `Origin` (protección CSRF). `GET` informa si la sesión es válida y `DELETE` cierra la sesión.

### 14.3. Límites de intentos (`rate-limit.ts`, compartidos vía la función SQL `rate_limit_hit`, con respaldo en memoria)

| Acción | Límite |
|---|---|
| PIN fallido por IP | 8 / 15 min |
| PIN fallido global (todas las IPs) | 30 / 15 min (bloquea también logins correctos; las sesiones abiertas siguen) |
| Pedidos web por IP | 12 / 10 min |
| Pedidos web por teléfono | 4 / 10 min |
| Seguimiento con llave mala, por IP | 30 / 10 min |
| Búsqueda fallida, por IP | 10 / 15 min |
| Búsqueda fallida, por pedido | 5 / 60 min |

Además, cada PIN fallido tiene una demora artificial (~400 ms).

### 14.4. Entradas

Todo texto se sanea con largo máximo (`sanitizeText`). Las cantidades se acotan. Los precios se recalculan siempre en el servidor. Las imágenes se validan por firma de bytes y host. Los errores al público son genéricos (`publicErrorMessage`) y el detalle va al log. Cabeceras: CSP, HSTS, `X-Frame-Options: DENY`, `nosniff` y `no-store` en `/api`.

---

## 15. Privacidad y retención de datos

- `/privacidad` explica qué datos se piden (nombre, teléfono, dirección), para qué, por cuánto tiempo y cómo pedir que se borren (contacto por WhatsApp del local). Está enlazada desde el pie de la tienda y desde el checkout.
- **Retención: 30 días** (`CUSTOMER_DATA_RETENTION_DAYS`). Un cron diario (`/api/cron/cleanup`, `vercel.json`, requiere `CRON_SECRET`) anonimiza:
  - pedidos con `updated_at` más viejo que el corte: nombre → "Cliente", teléfono, dirección, referencia y mensaje prearmado borrados,
  - `cash_closures.orders_detail` con `closed_at` más viejo que el corte, con el mismo tratamiento.
- **Se conservan:** ítems, importes, medios de pago, fechas y códigos (contabilidad).
- Si se cambia el plazo, hay que actualizar también el texto de `/privacidad` y del checkout.

### 15.1. Reporte de problemas

Canal para que empleados y clientes avisen fallas, con el contexto técnico listo para arreglarlas.

| Desde | Cómo | Origen guardado | Captura | Aviso por WhatsApp a |
|---|---|---|---|---|
| Panel (con sesión) | Botón "Reportar problema" en la cabecera o bandera en la tarjeta del pedido | `panel` | Sí (opcional) | Desarrollador |
| Pantalla de PIN | "¿No podés entrar? Reportar un problema" | `pin` | No | Desarrollador |
| Tienda | "¿Algo no funciona? Avisanos" al pie | `tienda` | No | WhatsApp del local |
| Servidor | Automático ante fallas de sistema | `sistema` | — | (solo queda en el panel) |

- **Datos del reporte:** tipo (Algo no funciona, Pedido con problema, Sugerencia o Error automático), descripción, pedido opcional, urgencia ("Puedo seguir trabajando" / "Me frena la atención") y contexto automático: sección, ruta sin datos sensibles, dispositivo, versión desplegada y los últimos errores técnicos del navegador.
- **Flujo:** se guarda con código `R-<n>` y después aparece el botón para mandar el resumen por WhatsApp (el envío lo confirma la persona). Si la base no está lista, el aviso igual sale por WhatsApp.
- **Errores automáticos:** solo fallas del sistema (base de datos o errores de programación), nunca los mensajes de validación. Los repetidos se agrupan: uno por tipo cada 30 minutos.
- **Pantalla de error:** si una página se rompe, aparece "Algo falló" con Reintentar y Reportar (el error técnico ya va adjunto).
- **Seguimiento:** en Configuración → Reportes de problemas, con filtros, contexto, captura, nota y Marcar resuelto / Reabrir.
- **Límites:** con sesión 10 por hora; sin sesión 5 por IP y 30 en total por hora.
- **Retención:** resueltos se borran a los 90 días; cualquier reporte, a los 180 días. La captura se guarda en la base (no en el almacenamiento público de fotos).

---

## 16. Persistencia y sincronización

- **Modo dual** (`repository.ts`):
  - `supabase` (producción), si existen las variables de entorno,
  - `local` (desarrollo y tests): un archivo JSON (`data/demo-db.json` o `CB_DATA_DIR`) con escrituras serializadas en una cola (`enqueueWrite`).
- **Sin realtime en el navegador:** panel y seguimiento hacen polling cada 2,5 s y solo actualizan si cambió la huella JSON.
  - Regla de UI: un formulario abierto **no** debe reescribirse con datos del servidor mientras el usuario edita (guards por id o banderas "dirty").
- **Compatibilidad antes de migrar:** Vercel despliega con el push y el SQL se corre después. Por eso toda columna o constraint nueva tiene un **fallback** en el repositorio: si la base todavía no la tiene, reintenta con el payload anterior (ej. sin `wsp_confirmed`, sin zona, `ready_pickup` → `delivering`).
- `supabase/schema.sql` es **idempotente y autocontenido**: se pega completo en el editor SQL y se ejecuta.

---

## 17. Invariantes garantizadas por tests

Vitest con base local temporal, sin tocar Supabase (`npm test`). CI corre typecheck, tests y build.

- `total = subtotal + delivery_fee` en todo momento (creación, fijación de envío, edición).
- **El mismo total** aparece en la creación, en el seguimiento, en el panel, en el mensaje de WhatsApp y en el cierre de caja.
- El servidor ignora los precios que manda el cliente.
- Un delivery web nace con envío 0 y sin zona. Fijar una zona o un monto manual (incluso 0) recalcula el total. Una zona inexistente o un monto negativo o no numérico se rechazan.
- Editar un pedido sin elegir zona no le asigna la primera zona.
- Aviso de salió el cadete: en efectivo recuerda el total y el vuelto; con transferencia no habla del pago.
- Pedido confirmado sin confirmar: ya no se manda desde la app. Confirmado completo (mostrador): link (y alias si es transferencia). Confirmado corto (botón de seguimiento web y reenvío): solo link.
- Seguimiento: con llave 200, sin llave o con llave mala 404, vencido 410 sin datos.
- La carta pública no expone pedidos, cierres ni el PIN.
- Cierre: `cash + transfer = total`, `delivery_fees_total = Σ envíos`, pedidos cancelados excluidos, insumos coherentes con los ítems.
- Sesión: cookie httpOnly, CSRF por Origin, cambio de PIN invalida sesiones, límites por IP y global.
- Retención: anonimiza lo viejo, conserva importes, no toca lo reciente.
- Reportes de problemas: origen según sesión y superficie (panel con captura, PIN y tienda sin captura), destino del WhatsApp, validaciones, límite por IP, lista y detalle solo con sesión, resolver/reabrir, agrupado de errores automáticos y limpieza a 90 días.

---

## 18. Decisiones de diseño y su porqué

| Decisión | Por qué |
|---|---|
| WhatsApp como canal de confirmación y cobro, sin pasarela | Los clientes ya están ahí. Sin comisiones ni integración bancaria. El local mantiene el trato directo. |
| Guardar el pedido **antes** de abrir WhatsApp | Si el cliente no manda el mensaje, el pedido no se pierde. El local puede escribirle. |
| La web no elige zona de envío | El cliente no conoce los límites de zona. El empleado mira la dirección y fija el monto antes de cobrar. Evita reclamos. |
| Envío fijado **antes** del mensaje de confirmación | El cliente transfiere una sola vez el monto correcto. Antes se transfería sin envío y había que pedir una segunda transferencia. |
| Confirmación manual + marca `wsp_confirmed` | La conversación y el cobro son humanos por WhatsApp; la app solo registra "me confirmó" al mandar el seguimiento. Solo los confirmados pasan a cocina. |
| POS nace confirmado | El cliente está presente o ya acordó por WhatsApp. |
| Precios congelados en el pedido y en el cierre | Cambiar la carta no altera ventas pasadas ni pedidos en curso. |
| Edición conserva el precio de líneas existentes | No se cobra al cliente un aumento posterior a su pedido. |
| Código correlativo + llave aleatoria | El código es cómodo para hablar ("el 131"). La llave protege los datos. |
| Seguimiento vence a las 4 h | Un link reenviado o filtrado no expone datos para siempre. |
| Comanda en papel, sin pantalla de cocina | Cocina con grasa y calor. El papel es más robusto y barato. |
| Cierre solo de entregados | Lo que no se entregó no es venta todavía. |
| Polling en lugar de realtime | Más simple, sin exponer la base al navegador. 2,5 s alcanza para un local. |
| Retención 30 días | Minimiza datos personales (Ley 25.326 en Argentina) sin perder contabilidad. |
| Deshacer en lugar de confirmaciones | Operación rápida en hora pico. El error se corrige en 1 toque. |

---

## 19. Limitaciones conocidas y fuera de alcance

- Sin pagos online, sin cuentas de cliente, sin cupones ni programa de puntos.
- El horario automático es un solo tramo por día (sin pausas intermedias ni feriados): para un día especial se usa el switch manual.
- Sin cálculo automático de zona por dirección: requiere geocoding y polígonos por zona (Google Maps, Mapbox o Nominatim, cada uno con sus límites de licencia y uso). Hoy lo resuelve el empleado.
- Sin flujo de cancelación con motivo (se borra con Deshacer).
- Sin stock por unidades (solo disponible o no disponible).
- Sin multi-sucursal ni multi-moneda. Una sola fila de configuración.
- Sin captcha en el checkout (mitigado con límites por IP y por teléfono).
- `PATCH` de estado no valida transiciones en el servidor (lo hace la UI).
- Los mensajes de WhatsApp los envía siempre una persona (no hay API): se asume que la app `whatsapp://` abre WhatsApp de escritorio; con WhatsApp Business de escritorio hay que probarlo en cada local (el modo copiar o web lo cubre).
- Ver `FUERA_DEL_MVP.md` para el alcance histórico del MVP.

---

## 20. Guía para adaptar el repo a otro negocio

### 20.1. Qué es genérico (se reutiliza tal cual)

Flujo de pedido web y POS, confirmación por WhatsApp con envío del seguimiento, envío fijado por el empleado, máquina de estados y kanban, seguimiento con llave y vencimiento, buscador, comanda térmica, cierre de caja con totales, sesión y límites de intentos, retención de datos, Deshacer, modo dual de persistencia, tests de trazado.

### 20.2. Qué hay que cambiar (puntos con marca, rubro o país)

| Qué | Dónde |
|---|---|
| Nombre del local en mensajes ("PEDIDO #…", "Te escribimos de *…*") | `src/lib/whatsapp.ts` |
| Prefijo de código `CB-` (crear, buscar, regex) | `repository.ts` (`getMaxOrderNumber`, `createOrder`), `api/orders/lookup/route.ts` (`normalizeCode`), tests |
| URL pública del sitio | `NEXT_PUBLIC_SITE_URL` (default en `src/lib/site.ts`) |
| Carta inicial, categorías, settings por defecto (WhatsApp, alias, horario, PIN inicial) | `src/data/initial-catalog.ts`, seed de `supabase/schema.sql` |
| Zonas por defecto | `DEFAULT_DELIVERY_ZONES` en `src/lib/burger-modules.ts` |
| Recetas conocidas por id y presets de ingredientes | `KNOWN_BURGER_MODULES`, `PRESET_INGREDIENT_MODULES` (`burger-modules.ts`) |
| Qué cuenta el cierre (unidad principal, base, ingrediente controlado) y sus etiquetas | `src/lib/supplies.ts`, `EarningsPanel.tsx`, comanda (`ThermalTicketDialog.tsx`) |
| Tipos de base (`STANDARD_BREAD_OPTIONS`, `normalizeBreadName`) | `src/lib/supplies.ts` |
| Categoría de acompañamientos (`"papas"`) | `repository.ts`, `supplies.ts`, `burger-modules.ts` (`doesProductIncludeFries`) |
| Moneda y formato | `src/lib/format.ts` (`formatARS`) |
| Zona horaria del cierre y de las horas | `getArgentinaDateKey` (`repository.ts`), `format.ts` |
| Normalización de teléfonos (país y área por defecto `342`) | `normalizeArgentinePhone` en `whatsapp.ts` |
| Bucket de imágenes y URL del proyecto | `src/data/initial-catalog.ts`, `repository.ts` (`persistProductImage`), CSP en `next.config.mjs` |
| Contacto del desarrollador (crédito al pie y destino de los reportes de problemas) | `src/lib/developer.ts` |
| Textos legales y contacto de privacidad, plazo de retención | `src/app/privacidad/page.tsx`, `src/lib/retention.ts`, checkout |
| Identidad visual (colores, tipografías, emblema) | `tailwind.config`, `globals.css`, `DESIGN.md`, `CampeonesEmblem.tsx` |
| Nombres internos de categoría (`titulares`, `refuerzos`) | Se pueden dejar como ids técnicos y cambiar solo el `name` visible |

### 20.3. Ejemplos de mapeo por rubro

| Concepto | Hamburguesería (original) | Pizzería | Sushi | Cafetería |
|---|---|---|---|---|
| Variantes (`patties`) | Simple/Doble/Triple = medallones | Chica/Grande = bollos o porciones | 10/15/30 piezas | Chico/Mediano/Grande |
| Base (`bread`) | Tipo de pan | Tipo de masa | — (o tipo de arroz) | Tipo de leche |
| Ingrediente controlado | Fetas de cheddar | Muzzarella (porciones) | Salmón (porciones) | Shots de café |
| Acompañamiento vendible aparte | Papas | Fainá / bebida | Salsas extra / bebida | Medialuna |
| Combos | Burger + papas + bebida | 2 pizzas + bebida | Combinados | Desayuno |

### 20.4. Checklist al arrancar un proyecto nuevo con este repo

1. Renombrar marca, prefijo de código, textos de mensajes y URL.
2. Cargar carta inicial, categorías, zonas y settings. Cambiar el PIN inicial.
3. Redefinir los conteos de insumos del cierre y de la comanda.
4. Ajustar moneda, zona horaria y normalización de teléfonos al país.
5. Crear proyecto de base, correr `supabase/schema.sql`, cargar variables (`SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SESSION_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`).
6. Actualizar `/privacidad` con el contacto y la ley del país.
7. Correr `npm run typecheck`, `npm test` y `npm run build`. Adaptar los tests que dependen del prefijo, de los textos o de los conteos.
8. Actualizar este documento y `AGENTS.md` con lo que cambió.

## Horario de entrega o retiro
El cliente puede pedir un horario (campo opcional en el checkout; también se carga/edita desde el mostrador y la edición). Si lo deja vacío, el pedido sale lo antes posible. El horario aparece en la tarjeta del gestor, en la comanda impresa (`ENTREGAR A LAS` / `RETIRA A LAS`), en la pantalla de seguimiento y en el mensaje de WhatsApp.
