# Surface Brief: Storefront (/) & Tracking (/p/[code])

- **Mode:** persuade
- **Target:** `src/app/page.tsx`, `src/app/p/[code]/page.tsx`, `src/components/store/`
- **Last synced with the product:** noviembre 2026 (11 hamburguesas, combos, papas incluidas, zonas de envío y seguimiento en vivo ya en producción). Ante contradicción prevalece `AGENTS.md`.

## Direction contract

- **THESIS:** Una carta nocturna de vestuario campeón: fotografía de estudio sobre fondo negro puro, jerarquía tipográfica condensada de camiseta y acción directa de compra sin hero genérico ni relleno decorativo. Rechaza el menú de tarjetas iguales con relleno gris.
- **OWN-WORLD:** Fondo azul marino nocturno (`#05101F`), superficies elevadas `#0B1D36`, filete identidad cuadrillé celeste-blanco de 6px en la cabecera, dorado trofeo (`#F5C518`) reservado para la conversión y celeste (`#6CC4EE`) para selección activa; tipografía `Barlow Condensed` en titulares y `Manrope` en cuerpo y formularios, `JetBrains Mono` en el código `#CB-XXX` y el alias.
- **STORY:** Quien llega desde Instagram ve al instante si el local está abierto, elige el Refuerzo del Mes, un combo o una de las 10 hamburguesas titulares en Simple, Doble, Triple o Cuádruple con foto HD real y precio claro (todas vienen con papas), quita ingredientes en un clic, deja su comentario por burger si hace falta, elige su zona de envío o retiro y dispara su pedido por WhatsApp en menos de un minuto. El pedido ya quedó guardado, y puede seguirlo en vivo desde `/p/[code]` hasta que llega.
- **FIRST VIEWPORT:** Barra superior compacta con emblema Copa-Burger y estado en vivo (Abierto / Cerrado ahora), seguida inmediatamente por el destacado horizontal del Refuerzo `Nico Paz` con fotografía HD real y precio (`$12.500` Simple, `$14.500` Doble), más la barra adhesiva de categorías que ya deja visible el inicio de la carta. Si hay combos o promos, aparecen primero (una sola promo ocupa todo el ancho).
- **FORM:** Code-led mobile-first storefront con bottom-sheet `<dialog>` para configurador (variantes, chips de ingredientes y notas; sin papas extra con descuento) y checkout (zonas de envío, pago y redirección a WhatsApp), más pantalla de seguimiento con barra de progreso en 4 pasos; seed: none (pinned) — confirmado por el usuario ("si a todas las recomendaciones" para MVP mobile-first + Code-first con paleta de @campeonesbrgr).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
