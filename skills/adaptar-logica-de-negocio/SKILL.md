---
name: adaptar-logica-de-negocio
description: Entrevista al usuario, una pregunta por vez, para adaptar este repo (app de pedidos por WhatsApp) a otro negocio usando docs/LOGICA_DE_NEGOCIO.md como mapa. Usar al arrancar un proyecto nuevo con este repo o al evaluar si un rubro encaja.
---

# Adaptar la lógica de negocio a otra aplicación

Tu trabajo es **interrogar al usuario sin piedad pero con criterio** sobre el negocio nuevo, hasta que no queden decisiones abiertas, y recién entonces proponer el plan de adaptación. `docs/LOGICA_DE_NEGOCIO.md` es el mapa de decisiones: cada sección es una rama del árbol.

## Reglas del interrogatorio

1. **Una pregunta por vez.** Corta, concreta y con tu **respuesta recomendada** y el porqué en una línea. El usuario puede contestar "sí" o corregirte.
2. **Si la respuesta está en el repo o en los docs, mirala en vez de preguntar** (por ejemplo, qué zonas hay hoy, cómo se arma el código del pedido). Preguntá solo lo que depende del negocio nuevo.
3. **Respetá las dependencias:** no preguntes por combos antes de saber qué se vende, ni por el cierre de caja antes de definir qué se cuenta. Si una respuesta cambia ramas ya cerradas, volvé a ellas.
4. **No avances con ambigüedad.** Una respuesta vaga ("más o menos", "depende") se repregunta con un ejemplo concreto del negocio.
5. **Marcá lo que el sistema no hace** (§19: pagos online, stock por unidades, multi-sucursal, zona automática, cancelación con motivo) apenas el usuario lo pida. No lo inventes: ofrecé alternativa o dejalo como fuera de alcance.
6. Cada 4 o 5 respuestas, **resumí las decisiones tomadas** en una lista corta para confirmar.

## Paso 0: prepararte (sin preguntar nada todavía)

- Leé `AGENTS.md` y de `docs/LOGICA_DE_NEGOCIO.md` las secciones 1 (modelo), 2 (actores), 4 (datos), 9 (WhatsApp) y 20 (adaptación, con la tabla de qué cambiar y dónde).
- Confirmá que el repo es esta plantilla (existen `src/lib/whatsapp.ts`, `src/lib/supplies.ts`, `supabase/schema.sql`).
- Si ya existe un `docs/ADAPTACION_*.md`, retomalo en vez de empezar de cero.

## Ramas del árbol (en este orden)

1. **Encaje del modelo.** ¿El negocio arma el pedido en una web y lo confirma y cobra por WhatsApp? ¿Hay delivery, retiro o ambos? ¿Cobra online, reserva turnos, vende por peso? (Si no encaja, decilo ahora.)
2. **Identidad.** Nombre, prefijo de código del pedido (hoy `CB-`), URL pública, colores, emblema, tono de los mensajes. (§20.2: `whatsapp.ts`, `repository.ts`, `site.ts`, `tailwind`, `DESIGN.md`)
3. **Catálogo.** Categorías, variantes de tamaño (`patties`), base (`bread`), ingredientes quitables y recetas modulares, ingrediente controlado, acompañamientos vendibles aparte, combos y promos. Usá la tabla de rubros de §20.3 como ejemplo.
4. **Entrega y zonas.** Zonas y precios, quién fija el envío (el empleado, como hoy), retiro y dirección.
5. **Pagos.** Efectivo, transferencia, vuelto, alias. Qué se muestra y cuándo.
6. **WhatsApp.** Número del local, quién confirma y cobra (hoy el empleado, a mano por WhatsApp), textos de los mensajes que arma la app (pedido del cliente al local, seguimiento al confirmar, confirmado completo de mostrador, salió el cadete), y cómo se envían desde el panel (app de escritorio, copiar o web; `src/lib/wsp-send.ts`). El sistema no usa la API oficial.
7. **Cierre de caja e insumos.** Qué cuenta el negocio al cerrar (unidad principal, base, ingrediente controlado) y qué debe imprimir la comanda de 80 mm.
8. **Localización.** País, moneda, zona horaria, normalización de teléfonos (hoy Argentina, área `342`), formato de números. (§20.2)
9. **Operación y seguridad.** Base de datos y variables de entorno, PIN inicial, retención de datos personales y texto de `/privacidad` con la ley del país, contacto del desarrollador (`developer.ts`).
10. **Fuera de alcance.** Qué pidió el usuario que el sistema no cubre y qué se hace con eso.

## Salida: plan de adaptación (todavía sin tocar código)

Cuando todas las ramas estén resueltas, escribí `docs/ADAPTACION_<negocio>.md` con:

- **Decisiones** tomadas, por rama, en una línea cada una.
- **Mapa de cambios:** archivo → qué cambia, tomado de la tabla de §20.2 y de lo que surgió en la entrevista.
- **Orden de trabajo** siguiendo el checklist de §20.4.
- **Tests a adaptar** (los que dependen del prefijo, de los textos o de los conteos).
- **Riesgos y pendientes** (lo fuera de alcance, cosas a probar con el cliente).

Mostrale el plan al usuario y **esperá su OK** antes de implementar.

## Después del OK

- Implementá por pasos chicos y verificá con `npm run typecheck`, `npm test` y `npm run build` (y lo que cubran los tests de trazado).
- Actualizá `docs/LOGICA_DE_NEGOCIO.md` y `AGENTS.md` con lo que cambió.
- No leas ni imprimas `.env.local`. No hagas `git push`; commiteá solo cuando el usuario lo pida.
- Hablá en español rioplatense, claro y sin relleno.
