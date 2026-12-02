# Product

<!-- impeccable:product-schema 1 -->

> **Estado:** actualizado a noviembre 2026. Si algo acá contradice a `AGENTS.md`, prevalece `AGENTS.md` (reglas de trabajo y de negocio vigentes). El corte histórico del primer MVP quedó registrado en `FUERA_DEL_MVP.md`.

## Platform

web

## Stack

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS 3.4 + Supabase (Postgres y Storage, accedidos solo desde el servidor), desplegado en Vercel (`https://campeonesbrg.vercel.app/`) desde `main`. Si no hay variables de Supabase, la app cae a un respaldo local en servidor (`data/demo-db.json`) para operar y demostrar offline/LAN.

## Users

- **Clientes finales (Mobile-first):** Personas en Santo Tomé, Santa Fe que llegan desde el perfil de Instagram `@campeonesbrgr` o el catálogo de WhatsApp en el horario nocturno (Miércoles a Domingos de 20:30 a 23:30 hs) buscando ver fotos reales, precios claros y enviar su pedido armado sin demoras.
- **Gestor / Cajero del local (Desktop y Mobile):** Quien atiende WhatsApp, recibe los pedidos en vivo en `/admin`, concilia el WhatsApp y las transferencias, carga ventas de mostrador, imprime las comandas físicas para el planchero, controla disponibilidad y precios, y cierra la caja al final de la noche. *(El planchero no usa pantalla; trabaja únicamente con el ticket físico impreso).*
- **Dueño:** Define la carta, los combos, las zonas de envío y la configuración general, y revisa las ganancias por fecha y los insumos consumidos.

## Product Purpose

Reemplazar la carta estática sin precios y la toma manual de pedidos por chat con una tienda mobile-first de conversión directa y un tablero operativo conectado en tiempo real. El pedido queda guardado en el servidor **antes** de abrir WhatsApp; WhatsApp se usa exclusivamente como canal donde el cliente envía su mensaje con layout prearmado al negocio (`+54 9 342 436-5236`, editable desde `/admin`).

## Positioning

Ordenamiento directo con identidad de Selección Argentina y precios transparentes: mientras el cliente arma su pedido con fotos reales, elige tamaño, quita ingredientes en un clic y suma papas con descuento, el gestor ya recibe el pedido estructurado en su pantalla antes de que entre el WhatsApp, listo para imprimir la comanda de plancha en un clic. El cliente además puede seguir el estado de su pedido en vivo desde un link público.

## Operating Context

- **Localidad y entrega:** Santo Tomé, Santa Fe. Delivery con costo **«Desde $X»** (el menor valor de las zonas; el precio final se confirma por WhatsApp, la web no asigna zona) o Retiro en local. Las zonas siguen existiendo solo para el pedido de mostrador.
- **Horario comercial:** Miércoles a Domingos de 20:30 a 23:30 hs. El local puede abrir y cerrar solo según un horario semanal configurable (Configuración → «Abrir y cerrar el local automáticamente»). El switch manual Abierto/Cerrado de `/admin` pisa al horario hasta el próximo cambio programado (o hasta «Volver a automático»). Si el local está cerrado, la tienda bloquea pedidos y muestra el mensaje de cierre editable.
- **Cocina:** El planchero opera sin KDS; recibe comandas impresas en formato térmico 80mm sin precios, con conteo total de medallones y comentarios destacados.
- **Origen de los pedidos:** `web` (tienda del cliente, entra en «Pendiente» y el empleado confirma y cobra a mano por WhatsApp; al confirmar toca «enviar seguimiento») y `pos` (carga de mostrador o WhatsApp directo, entra ya confirmado).
- **Demo portátil:** Debe funcionar conectado a Supabase (celular 4G del dueño) y también con respaldo local en una notebook sin credenciales cloud.

## Capabilities and Constraints

### Tienda del cliente (`/`) y seguimiento (`/p/[code]`)
- **Catálogo:** 11 hamburguesas modulares con variantes **Simple / Doble / Triple / Cuádruple** y precio anterior tachado: `Leyenda`, `Julián Álvarez`, `Toro Martínez`, `Rodrigo DP`, `Leandro Paredes`, `Dibu Martínez`, `Fideo Di María`, `Diegote`, `Enzo Fernández`, `Angelito 2.0` y el Refuerzo `Nico Paz` (Simple / Doble, destacado como "Refuerzo del Mes"). Además 3 Bandejas de Papas (`Papas fritas`, `Papas con cheddar`, `Papas cheddar y bacon`).
- **Papas incluidas:** todas las hamburguesas vienen con su porción de papas. Si el cliente quiere más papas, las pide aparte (no hay upsell en la tienda).
- **Personalización:** chips para **quitar ingredientes en 1 clic** (se transforma en `SIN <INGREDIENTE>` en cocina, comanda y WhatsApp) más caja de texto libre `Comentarios` por cada ítem. Sin extras pagos.
- **Combos y Promos:** categoría `combos`, creados desde `/admin` con descuento porcentual o precio fijo. Aparecen primeros; si hay una sola se muestra a todo el ancho.
- **Categorías dinámicas:** el dueño puede crear, reordenar y quitar categorías (modo `burgers` con variantes por tamaño, o `single` con precio único).
- **Checkout en una pantalla:** nombre obligatorio, teléfono, modalidad Delivery por zona (con referencias para el cadete) o Retiro, y pago por **Transferencia** (copia rápida del alias) o **Efectivo** (monto opcional; si se completa, debe cubrir el total y se calcula el vuelto).
- **Seguimiento público `/p/[code]?k=<token>`:** el link incluye un token aleatorio que recibe solo quien hizo el pedido; sin él no se ve nada. Hasta que el local confirma y manda el link, el cliente solo ve «¡Tu pedido se envió con éxito!» y «Esperando la confirmación del local» (sin detalle); al confirmar, la misma pantalla pasa sola al estado en vivo (consulta cada `2,5 s`) en 4 pasos (Confirmar WSP → En plancha → En reparto / Listo en local → Entregado), desglose completo, alias copiable y botón para reenviar o copiar el mensaje de WhatsApp.

### Consola operativa (`/admin`)
- **Acceso:** PIN editable (inicial de desarrollo `2022`; mínimo 6 caracteres al cambiarlo y guardado hasheado), con límite de intentos fallidos por IP. La sesión es una cookie httpOnly de 6 h (el navegador no guarda el PIN), con límite de intentos por IP y global. Los pedidos y cierres solo se cargan después de validar el PIN. Cabecera con switch Abierto/Cerrado y toggle de sonido de alerta para pedidos web nuevos.
- **Pedidos:** buscador (`#CB`, cliente, zona o calle), botón `Pedido mostrador` (POS rápido sin fotos) y tablero Kanban de **4 columnas** en tiempo real: `Pendiente WSP/MOSTRADOR` (FIFO numerado) → `En preparación` (con conteo de medallones en plancha) → `En reparto` (solo delivery) → `Entregado` (dividido en `Por entregar en local` y `Entregados`). Los retiros nunca pasan por `En reparto`. Cada comanda tiene `Atrás`, edición completa y borrado con `Deshacer`.
- **Carta y Precios:** edición rápida de precios y stock (pausar producto), alta de platos y combos, edición completa (recetas modulares, pan, medallones, fotos, insumos extra) y gestor de categorías.
- **Ganancias:** arqueo abierto, botón `Cerrar caja` (solo cuenta pedidos entregados), historial de cierres por fecha, reimpresión de comandas y conteo de insumos vendidos: **medallones smash, panes por tipo y fetas de cheddar**.
- **Configuración:** zonas y tarifas de envío, descuento de papas en combo, WhatsApp, alias, dirección de retiro, horarios, mensaje de cierre, título de la sección de hamburguesas y cambio de PIN.
- **Comanda 80mm:** papel blanco, tinta negra, `JetBrains Mono`, sin precios, con dirección y zona enmarcadas en delivery y `TOTAL MEDALLONES PLANCHA`.

### Restricciones
- WhatsApp es solo un canal de entrada: no hay bots ni WhatsApp Cloud API.
- El planchero no usa pantalla (no hay KDS).
- Toda columna o constraint nueva en el código necesita fallback en `src/lib/repository.ts` y reflejarse en `supabase/schema.sql` (idempotente y autocontenido).
- Datos operativos editables en `/admin` (no hardcodear): alias (`campeones.burger`), dirección de retiro, WhatsApp, zonas y tarifas.

## Brand Commitments

- **Nombre:** Campeones Burger (`@campeonesbrgr`).
- **Tono y voz:** Futbolero argentino, cercano (*voseo*), claro y directo (*Titulares*, *Refuerzos*).
- **Identidad visual:** Azul marino profundo (`#05101F` / `#0B1D36`), celeste bandera (`#6CC4EE`), dorado trofeo (`#F5C518`), blanco crema (`#F8FAFC`) y patrón cuadrillé celeste/blanco característico del packaging.
- **Assets reales:** fotografías HD de las burgers y de las bandejas de papas, subidas al bucket público `imagenesBurguers` de Supabase Storage (o a `public/images/uploads/` en modo local).

## Product Principles

1. **Un mensaje de WhatsApp, cero fricción:** El cliente nunca redacta el pedido a mano; la app arma el layout y el sistema ya lo tiene registrado al instante.
2. **Comanda limpia para la plancha:** El ticket de cocina prioriza código, cantidad de medallones, tipo de pan y comentarios de cada burger sin ruido financiero.
3. **Resiliencia en demo y en turno pico:** Funciona en red local y con Supabase (sincronización por polling cada 2,5 s) sin perder pedidos ni bloquearse por horarios rígidos.
4. **Nada se pierde por un toque de más:** Toda acción destructiva (quitar ítem, borrar comanda, plato, categoría o zona) se puede deshacer, y los formularios no se pisan con la sincronización en vivo.
