# Surface Brief: Employee Console (/admin)

- **Mode:** operate
- **Target:** `src/app/admin/page.tsx`, `src/components/admin/`

## Direction contract

- **THESIS:** Consola operativa de turno nocturno diseñada para leer a distancia de mostrador o desde el celular del dueño: tres columnas de flujo de pedidos, comentarios encuadrados con alto contraste y comanda térmica 80mm lista para el planchero sin pantalla.
- **OWN-WORLD:** Superficie operativa sobria sobre azul pizarra oscuro (`#071426`) y paneles `#0E213B` con bordes nítidos, tipografía `Manrope` para lectura rápida de datos, `JetBrains Mono` en códigos `#CB` y ticket térmico en papel blanco puro de 80mm, y estados semánticos claros (ámbar `Pendiente WSP`, celeste `En preparación`, verde `Listo`).
- **STORY:** El gestor ingresa con PIN `2022`, verifica en un vistazo si el local está abierto, escucha la alerta al entrar un pedido desde la web, confirma al recibir el WhatsApp, imprime la comanda limpia para la plancha y ajusta tarifa de envío o stock al instante.
- **FIRST VIEWPORT:** Cabecera compacta con switch Abierto/Cerrado, toggle de sonido, pestañas `Pedidos` / `Carta y Precios` / `Configuración` y buscador, seguida de inmediato por el tablero de 3 estados con tarjetas densas y accionables.
- **FORM:** Code-led responsive Kanban + tabular price/stock editor + printable 80mm `<dialog>`; seed: none (pinned) — confirmado por el usuario ("si a todas las recomendaciones" para 3 columnas simples, ticket 80mm y PIN 2022).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
