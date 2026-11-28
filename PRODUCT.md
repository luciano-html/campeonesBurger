# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS + Supabase con respaldo local en servidor para demostración offline/LAN.

## Users

- **Clientes finales (Mobile-first):** Personas en Santo Tomé, Santa Fe que llegan desde el perfil de Instagram `@campeonesbrgr` o el catálogo de WhatsApp en el horario nocturno (Miércoles a Domingos de 20:30 a 23:30 hs) buscando ver fotos reales, precios claros y enviar su pedido armado sin demoras.
- **Gestor / Cajero del local (Desktop y Mobile):** Quien atiende WhatsApp, recibe los pedidos en vivo en `/admin`, verifica transferencias, imprime o entrega las comandas físicas al planchero y controla disponibilidad/precios. *(El planchero no usa pantalla; trabaja únicamente con el ticket físico impreso).*

## Product Purpose

Reemplazar la carta estática sin precios y la toma manual de pedidos por chat con una tienda mobile-first de conversión directa y un tablero operativo conectado en tiempo real. WhatsApp se utiliza exclusivamente como canal donde el cliente envía su mensaje layout prearmado al negocio (`+54 9 342 436-5236`).

## Positioning

Ordenamiento directo con identidad de Selección Argentina y precios transparentes: mientras el cliente arma su pedido con fotos reales y variantes Doble/Triple/Cuádruple más comentarios individuales por burger, el gestor ya recibe el pedido estructurado en su pantalla antes de que entre el WhatsApp, listo para imprimir la comanda de plancha en un clic.

## Operating Context

- **Localidad y entrega:** Santo Tomé, Santa Fe. Delivery con tarifa plana editable (placeholder inicial `$2.000`) o Retiro en local.
- **Horario comercial:** Miércoles a Domingos de 20:30 a 23:30 hs, con switch manual Abierto/Cerrado en `/admin` para operar picos y demostraciones fuera de horario.
- **Cocina:** El planchero opera sin KDS; recibe comandas impresas en formato térmico 80mm sin precios y con conteo total de medallones y comentarios destacados.
- **Demo portátil:** Debe funcionar conectado a Supabase (para pruebas con celular 4G del dueño) y también con respaldo local en servidor Next.js cuando se presenta en una notebook local sin credenciales cloud.

## Capabilities and Constraints

- Catálogo MVP: 10 burgers titulares (`Leyenda`, `Julián Álvarez`, `Toro Martínez`, `Rodrigo DP`, `Leandro Paredes`, `Dibu Martínez`, `Fideo Di María`, `Diegote`, `Enzo Fernández`, `Angelito 2.0`) en variantes `Doble`, `Triple` y `Cuádruple`, Refuerzo (`Nico Paz`), y 3 Bandejas de Papas (`Papas fritas`, `Papas con cheddar`, `Papas cheddar y bacon`).
- Personalización MVP: selector de variante + caja de texto libre `Comentarios` por cada ítem (sin chips de quitar ingredientes ni extras pagos, documentados en `FUERA_DEL_MVP.md`).
- Pagos en MVP: Transferencia (con copia rápida de Alias editable, placeholder `campeones.burger`) o Efectivo (con cálculo opcional de vuelto).
- Acceso al panel `/admin` protegido con PIN editable (inicial `2022`).
- Datos marcados como placeholder editables en `/admin`: dirección de retiro (`Santo Tomé — Consultar dirección por WSP`), alias (`campeones.burger`), tarifa de envío (`$2.000`).

## Brand Commitments

- **Nombre:** Campeones Burger (`@campeonesbrgr`).
- **Tono y voz:** Futbolero argentino, cercano (*voseo*), claro y directo (*Titulares*, *Refuerzos*).
- **Identidad visual:** Azul marino profundo (`#05101F` / `#0B1D36`), celeste bandera (`#6CC4EE`), dorado trofeo (`#F5C518`), blanco crema (`#F8FAFC`) y patrón cuadrillé celeste/blanco característico del packaging.
- **Assets reales:** 11 fotografías HD de burgers en `public/images/burgers/` y 3 fotografías HD de bandejas de papas en `public/images/papas/`.

## Product Principles

1. **Un mensaje de WhatsApp, cero fricción:** El cliente nunca redacta el pedido a mano; la app arma el layout y el sistema ya lo tiene registrado al instante.
2. **Comanda limpia para la plancha:** El ticket de cocina prioriza código, cantidad de medallones, tipo de pan y comentarios de cada burger sin ruido financiero.
3. **Resiliencia en demo y en turno pico:** Funciona en red local y con Supabase Realtime sin perder pedidos ni bloquearse por horarios rígidos.
