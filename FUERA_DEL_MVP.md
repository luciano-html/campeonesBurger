# Alcance del MVP y Backlog Post-MVP — Campeones Burger

Este documento define el **corte funcional del MVP Demo** (lo mínimo indispensable y funcional para mostrarle al dueño cómo operan la **App de Ventas Mobile-First del Cliente** y el **Sistema de Gestión Desktop/Mobile del Empleado**) y detalla todo lo que queda **fuera del MVP** para etapas posteriores (Fase 2+).

---

## 1. Qué SÍ entra en el MVP Demo (Primera Entrega)

### App de Ventas Mobile-First (Cliente)
- **Identidad Campeones Burger:** Estética dark navy / celeste / dorado copa + detalles cuadrillé, con fotos HD reales de las burgers.
- **Catálogo con precios reales:**
  - **10 Burgers Titulares** en variantes **Simple / Doble / Triple / Cuádruple** (precio vigente + precio anterior tachado): *Toro Martínez, Rodrigo DP, Julián Álvarez, Leyenda, Leandro Paredes, Dibu Martínez, Fideo Di María, Diegote, Enzo Fernández* y *Ángel 2.0*.
  - **Refuerzos:** *Nico Paz* (variantes **Simple / Doble**).
  - **Bandejas de Papas:** *Papas fritas*, *Papas con cheddar* y *Papas cheddar y bacon*.
- **Personalización simple + Papas en Combo (1 clic):** Selección de tamaño (**Simple / Doble / Triple / Cuádruple**), opción en 1 clic dentro del modal de cada burger para **sumar bandeja de papas con descuento de combo** y **caja de texto libre para Comentarios**.
- **Combos y Promos destacados:** Creación de combos/promos (por porcentaje o precio fijo) desde el panel, mostrados **primeros** en la tienda del cliente.
- **Carrito y Checkout en 1 pantalla:**
  - Modalidad **Delivery en Santo Tomé** (tarifa plana inicial editable de \$2.000) o **Retiro en local**.
  - Medio de pago: **Transferencia** (botón para copiar Alias) o **Efectivo**.
  - Estado del local (Abierto / Cerrado) sincronizado desde el panel del empleado, con **mensaje de cierre editable** y bloqueo automático de pedidos cuando está cerrado.
- **Integración estricta con WhatsApp:** Al confirmar, el pedido se guarda en la base de datos con código único (ej. `#CB-1042`) y abre WhatsApp (`wa.me/5493424365236`) con el **mensaje layout prearmado** para que el cliente lo envíe al negocio.

### Sistema de Gestión Desktop/Mobile (Empleado / Gestor)
- **Recepción en tiempo real:** Los pedidos enviados desde la app del cliente aparecen automáticamente en el tablero sin recargar la página.
- **Flujo operativo de 4 estados con marcha atrás + scroll interno:** Cambio de estados (`Pendiente WSP` → `En preparación` → `En reparto` → `Entregado`) con botón **"Atrás"** en cada comanda y scroll propio por columna cuando se acumulan +3 pedidos.
- **Alta real de platos (`+ Cargar plato`):** Creación de nuevos productos (Refuerzos, Titulares o Papas) con subida de foto y precios por tamaño desde `Carta y Precios`.
- **Cierre de Caja, Conteo de Insumos y Ganancias por fecha:** Botón **"Cerrar caja"** junto a `Entregado` que acumula ventas (Efectivo vs. Transferencia), calcula **automáticamente los insumos consumidos en la noche** (medallones smash, panes por tipo, bandejas e insumos extra configurables por producto) y guarda el historial en **Ganancias**.
- **Edición completa de productos (`Editar completo`):** Edición de nombre, foto, descripción, categoría, tipo de pan, medallones por variante, precios, bandejas descartables e insumos adicionales de cada burger/combo.
- **Ticket / Comanda física para el planchero:** Vista de impresión limpia (formato térmico 58mm/80mm) con detalle de burger, tamaño, **Comentarios del cliente** y modalidad de entrega, para que el gestor le pase el ticket impreso al planchero *(el planchero no usa pantalla)*.
- **Controles rápidos de operación (Desktop/Mobile):**
  - Switch de **Local Abierto / Cerrado**.
  - Edición rápida del **precio de envío** (placeholder \$2.000 para todo Santo Tomé).
  - Edición rápida de precios y disponibilidad ("pausar producto sin stock") de burgers y papas.

---

## 2. Qué queda FUERA del MVP (Backlog Fase 2+)

### A. Personalización estructurada de ingredientes y extras pagos
- **Chips para sacar ingredientes específicos** (*Sin cebolla, Sin pepinillos, Sin lechuga, Sin tomate, Sin salsa*) — *en el MVP se resuelve únicamente con la textbox libre de **Comentarios***.
- **Adicionales pagos por unidad:** Extra medallón smash, Extra cheddar, Extra bacon, Dips individuales de *Salsa Tasty*, *Salsa Big Campeones* o *Ahumada*.
- **Bebidas en combo y catálogo de bebidas** (cervezas, gaseosas, aguas) con control de stock por envase.

### B. Motor de Promociones, Cupones y Gamificación
- **Promociones programadas por día de la semana:** Activación automática según calendario, por ejemplo *"Jueves de Campeones: 2x Leandro Dobles a \$25.999"*.
- **Cupones de descuento y códigos de sorteos:** Validación de códigos únicos de un solo uso para acciones de Instagram como *"Encontrala del Mundo"* (50% OFF o burger gratis por un mes) y sorteos por número de pedido.
- **Banner dinámico con contador de cupo limitado** para ediciones mensuales (*Refuerzo del Mes*).

### C. Logística avanzada de Envíos
- **Zonas / barrios diferenciados en Santo Tomé y Santa Fe:** Tarifas variables por distancia o validación geográfica por mapa/polígono *(en el MVP el delivery es tarifa plana fija editable para todo Santo Tomé)*.
- **Gestión de cadetes / repartidores:** Asignación de pedidos a cada moto/cadete y liquidación automática de envíos al finalizar la noche.
- **Seguimiento público detallado paso a paso** con notificaciones o tiempo de demora dinámico por volumen de cola en cocina.

### D. Operación en Cocina y Mostrador (POS / KDS)
- **Descartado por operatoria del negocio:** Pantalla KDS (*Kitchen Display System*) para el planchero. El planchero trabaja exclusivamente con las comandas físicas impresas que le entrega el gestor.
- **Carga rápida manual (POS de mostrador):** Formulario express para cargar desde el mostrador pedidos de clientes que escriban directo al WhatsApp o pidan de forma presencial sin pasar por la app web.

### E. Caja, Stock e Informes Gerenciales
- **Analítica avanzada:** Ranking de burgers más vendidas, ticket promedio, horarios pico (dentro de la ventana 20:30–23:30), egresos de caja chica y exportación a planilla.

### F. Administración Avanzada de Catálogo y Usuarios
- **Actualización masiva de precios:** Aumento porcentual global o por categoría en un solo clic y programación de precios promocionales tachados por rango de fechas.
- **Gestor visual de imágenes (Supabase Storage UI):** Subida y recorte de fotos nuevas directamente desde el celular del dueño para futuros *Refuerzos* mensuales.
- **Roles y permisos diferenciados:** Separación estricta entre perfil *Dueño/Administrador* (acceso a caja, precios y configuración) y perfil *Empleado/Cajero* (solo pedidos, comandas e imprimir).

### G. Integraciones Externas Automatizadas
- **Pasarela de pagos online (Mercado Pago Checkout):** Validación automática del pago sin que el cajero tenga que revisar el comprobante enviado por WhatsApp.
- **Bots o WhatsApp Cloud API:** Respuestas automáticas o envío de mensajes desde servidor. *WhatsApp se mantiene estrictamente como canal donde el cliente envía su mensaje layout prearmado al negocio.*
