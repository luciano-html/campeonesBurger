# Alcance del Producto y Backlog — Campeones Burger

> **Estado:** actualizado a noviembre 2026. Este documento nació como el corte del MVP Demo; hoy sirve para saber **qué ya se construyó después del MVP** y **qué sigue fuera**. Ante cualquier contradicción, prevalecen `AGENTS.md`, `DESIGN.md`, `src/types/domain.ts` y `supabase/schema.sql`.

---

## 1. Qué incluyó el MVP Demo (primera entrega)

- **Tienda mobile-first del cliente** con identidad dark navy / celeste / dorado, fotos HD reales y catálogo con precio vigente y precio anterior tachado.
- **Personalización simple:** selector de tamaño, opción de sumar bandeja de papas con descuento de combo y caja de `Comentarios` por ítem.
- **Checkout en una pantalla** (Delivery con tarifa plana editable o Retiro; Transferencia con alias copiable o Efectivo) y estado Abierto / Cerrado con mensaje de cierre.
- **Integración con WhatsApp:** el pedido se guarda con código único (`#CB-XXX`) y recién después se abre WhatsApp con el mensaje prearmado.
- **Consola `/admin` con PIN:** recepción en tiempo real, flujo de estados con botón `Atrás`, alta y edición completa de platos, cierre de caja con conteo de insumos, ganancias por fecha y comanda térmica para el planchero.

---

## 2. Qué estaba fuera del MVP y YA ESTÁ EN PRODUCCIÓN

| Funcionalidad | Cómo quedó hoy |
|---|---|
| **Quitar ingredientes específicos** | Chips de 1 clic en el modal del plato (`Deshacer quitas`). Se antepone `SIN <INGREDIENTE>` al comentario del ítem y llega a cocina, comanda 80mm y WhatsApp. |
| **Hamburguesas modulares** | Las 11 burgers tienen receta por módulos de ingredientes; las fetas de cheddar escalan por medallón y se editan desde `/admin`. |
| **Variante Simple y Refuerzo en Doble** | Las burgers se venden en Simple / Doble / Triple / Cuádruple; `Nico Paz` en Simple / Doble. |
| **Combos y promos** | Se crean desde `/admin` por porcentaje de descuento o precio fijo. Se muestran primero en la tienda y sus componentes se trazan hasta la comanda y el cierre de caja. |
| **Zonas de envío con tarifas diferenciadas** | 5 zonas iniciales editables (Centro, Después de Sarmiento, Adelina, Sauce (zona Mate), Country), con alta y baja desde `Configuración`. |
| **Seguimiento público del pedido** | `/p/[code]` con barra de progreso en 4 pasos, actualización cada `2,5 s`, desglose, alias copiable y reenvío del mensaje de WhatsApp. |
| **POS de mostrador** | Botón `Pedido mostrador` con botonera sin fotos; el nombre del cliente es obligatorio y el formulario se limpia al cerrar. |
| **Flujo de retiro separado** | Los pedidos de retiro pasan por `Por entregar en local` y nunca por `En reparto`. |
| **Cola FIFO y conciliación de WhatsApp** | Pendientes numerados `#1..#N` por orden de llegada; los pedidos web arrancan `Sin conciliar WSP` hasta `Venta concretada`. |
| **Cierre de caja con insumos** | Resumen de medallones, panes por tipo y fetas de cheddar (descontando los ingredientes quitados), aviso de pedidos abiertos al cerrar y reimpresión de comandas desde `Ganancias`. |
| **Categorías dinámicas** | El dueño crea, ordena y quita categorías (precio por tamaño o precio único). Permite sumar, por ejemplo, bebidas o sánguches como productos de precio único. |
| **Configuración ampliada** | Horarios, mensaje de cierre, título de la sección de hamburguesas, descuento de papas en combo, dirección de retiro y cambio de PIN desde la UI. |
| **Deshacer en acciones destructivas** | `UndoBanner` inline al quitar ítems, borrar comandas, platos, combos, categorías o zonas. |
| **Seguridad de datos y acceso** | Tablas cerradas para el rol público (solo el servidor accede con `service_role`), pedidos y cierres solo con PIN, seguimiento con token aleatorio, PIN hasheado con límite de intentos, límite de pedidos por IP y teléfono, validación de imágenes y CSP. Detalle en `AGENTS.md` sección 9. |
| **Alerta sonora** | Toggle de sonido en `/admin` al entrar un pedido web nuevo. |
| **Subida de fotos desde `/admin`** | Imágenes PNG / JPEG / WebP al bucket `imagenesBurguers` de Supabase Storage (o a `public/images/uploads/` en modo local). |

---

## 3. Qué SIGUE fuera (Backlog Fase 2+)

### A. Extras pagos y catálogo de bebidas
- **Adicionales pagos por unidad:** extra medallón smash, extra cheddar, extra bacon y dips individuales (*Salsa Tasty*, *Salsa Big Campeones*, *Ahumada*). Hoy el cheddar y el medallón solo se editan como parte de la receta, no se venden como extra.
- **Bebidas en combo con control de stock por envase.** Hoy se pueden cargar como productos de una categoría de precio único, pero no tienen stock ni entran en combos con control de insumos.

### B. Motor de promociones, cupones y gamificación
- **Promociones programadas por día de la semana** (ej. *"Jueves de Campeones: 2x Leandro Dobles a `$ 25.999`"*). Los combos actuales se activan o pausan a mano.
- **Cupones y códigos de sorteo** de un solo uso para acciones de Instagram (*"Encontrala del Mundo"*) y sorteos por número de pedido.
- **Banner dinámico con contador de cupo limitado** para el *Refuerzo del Mes*.

### C. Logística avanzada de envíos
- **Validación geográfica por mapa o polígono.** Hoy el cliente elige la zona a mano.
- **Gestión de cadetes:** asignar pedidos a cada moto y liquidar envíos al final de la noche.
- **Tiempo de demora dinámico y notificaciones** al cliente según la cola de cocina. El seguimiento actual muestra el estado, no una demora estimada.

### D. Cocina
- **Pantalla KDS para el planchero: descartada por operatoria del negocio.** El planchero trabaja solo con la comanda térmica impresa de 80mm.

### E. Caja, stock e informes gerenciales
- **Analítica avanzada:** ranking de burgers más vendidas, ticket promedio y horarios pico dentro de la ventana 20:30–23:30.
- **Egresos de caja chica y exportación a planilla.**
- **Control de stock de insumos** (descontar medallones, panes y cheddar de un inventario). Hoy solo se cuentan los insumos vendidos en cada cierre.

### F. Administración avanzada de catálogo y usuarios
- **Actualización masiva de precios:** aumento porcentual global o por categoría en un clic.
- **Programación de precios promocionales tachados** por rango de fechas (hoy el precio anterior se edita a mano).
- **Recorte de imágenes** al subirlas desde el celular.
- **Roles y permisos diferenciados:** perfil *Dueño* (caja, precios y configuración) y perfil *Empleado/Cajero* (solo pedidos, comandas e impresión). Hoy existe un único PIN para todo `/admin`.

### G. Integraciones externas automatizadas
- **Pasarela de pagos online (Mercado Pago Checkout)** para validar el pago sin revisar el comprobante por WhatsApp.
- **Bots o WhatsApp Cloud API.** WhatsApp se mantiene estrictamente como canal donde el cliente envía su mensaje prearmado al negocio.

### H. Seguridad: lo que queda pendiente
La auditoría de las APIs ya está resuelta en el código (ver `AGENTS.md`, sección 9). Falta, antes de salir a producción:
- **Cargar `SUPABASE_SERVICE_ROLE_KEY` y correr `supabase/schema.sql`** (en ese orden) para que se cierren las tablas del rol público en la base real.
- **Cambiar el PIN inicial (`2022`)** desde `Configuración` (estamos en desarrollo; se hace cuando llegue el momento).
- **Captcha en el checkout** (Cloudflare Turnstile o similar): hoy el anti-spam es solo por límite de pedidos por IP y por teléfono.
- **Sesión con cookie `httpOnly`** en lugar de guardar el PIN en `sessionStorage` y mandarlo en cada request.
- **Límite global de intentos de PIN** (hoy es por IP: un ataque distribuido desde muchas IPs no se frena).
