---
name: "Campeones Burger"
description: "Mobile-first ordering storefront and night-shift kitchen management console for Campeones Burger (Santo Tomé, Santa Fe)."
colors:
  navy-deep: "#05101f"
  navy-surface: "#0b1d36"
  navy-elevated: "#112849"
  navy-border: "#1e3a63"
  scrollbar-hover: "#2b548a"
  admin-ground: "#071426"
  admin-panel: "#0e213b"
  celeste: "#6cc4ee"
  ice-muted: "#a6c3e0"
  gold: "#f5c518"
  gold-hover: "#eab308"
  cream: "#f8fafc"
  paper-white: "#ffffff"
  ink-black: "#000000"
typography:
  display:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.2
  caption:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.3
  micro:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.2
  mono:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.3
rounded:
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.navy-deep}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
  button-primary-hover:
    backgroundColor: "{colors.gold-hover}"
  button-secondary:
    backgroundColor: "{colors.navy-elevated}"
    textColor: "{colors.cream}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  card-surface:
    backgroundColor: "{colors.navy-surface}"
    textColor: "{colors.cream}"
    rounded: "{rounded.lg}"
    padding: "12px"
---

# Design System: Campeones Burger

> **Estado:** actualizado a noviembre 2026. Las reglas de diseño vigentes también están resumidas en `AGENTS.md` (sección 7); ante contradicción, prevalece `AGENTS.md`.

## Overview

**Creative North Star: "La Caja Nocturna de la Selección"**

Campeones Burger operates during the evening dinner shift (`20:30–23:30`) and receives customers straight from Instagram Stories and WhatsApp. The visual system pairs deep night-navy grounds (`#05101f` and `#071426`) with real studio burger photography against black backdrops, Argentine celeste (`#6cc4ee`) for active selection and identity stripes, and trophy gold (`#f5c518`) strictly reserved for high-intent ordering actions.

While the storefront (`/` and `/p/[code]`) uses bold condensed jersey-inspired headings (`Barlow Condensed`) for appetite and momentum, the employee management console (`/admin`) shifts into restrained `Manrope` typography and high-clarity operational columns (`Pendiente WSP/MOSTRADOR`, `En preparación`, `En reparto`, `Entregado`), culminating in a pure black-on-white 80mm thermal ticket for the grill cook.

**Key Characteristics:**
- Real high-contrast studio food photography on dark grounds instead of generic placeholders.
- Strict separation between customer persuasion surfaces (`/`) and operational kitchen/counter tooling (`/admin`).
- Packaging-inspired `6px` celeste-and-white checkered identity band without polluting reading surfaces.
- Live order tracking (`/p/[code]`) that reuses the storefront language: a 4-step progress bar, mono order code and copyable transfer alias.
- Accessible native `<dialog>` sheets with light-dismiss and contained scroll chaining.

## Colors

The palette is anchored in deep night navy and uses celeste and trophy gold with strict role discipline.

### Primary
- **Trophy Gold** (`#f5c518` / hover `#eab308`): Used exclusively for primary conversion buttons (`Pedir Refuerzo`, `Agregar al pedido`, `Confirmar y enviar por WhatsApp`, `Confirmar a cocina`) paired with `#05101f` ink for >10:1 contrast.
- **Argentine Celeste** (`#6cc4ee`): Used for active category pills, selected variant borders, bread badges, focus rings (`:focus-visible`), and the top packaging stripe.

### Neutral
- **Night Navy Deep** (`#05101f`): Primary storefront canvas background.
- **Navy Surface** (`#0b1d36`): Product cards, header bars, and `<dialog>` sheets.
- **Navy Elevated** (`#112849`) & **Navy Border** (`#1e3a63`): Interactive controls, input frames, and structural hairline borders.
- **Admin Slate Navy** (`#071426` ground / `#0e213b` panels): Slightly cooler operational layer for `/admin`.
- **Crisp Cream** (`#f8fafc`) & **Ice Muted** (`#a6c3e0`): High-contrast primary copy and navy-tinted secondary descriptions (never un-tinted neutral gray).

### Named Rules
**The Gold-for-Action Rule.** Trophy gold (`#f5c518`) is reserved for primary purchase and kitchen-advancement CTAs and price highlights; never use it as a passive card background.

**The Full-Border Rule.** Alerts, order comments, and status callouts always use full perimeters (`1px` or `2px` all around) rather than single-sided accent stripes.

## Typography

**Display Font:** `Barlow Condensed` (with `sans-serif` fallback)
**Body Font:** `Manrope` (with `system-ui, sans-serif` fallback)
**Label/Mono Font:** `JetBrains Mono` (with `monospace` fallback)

**Character:** Sporty condensed uppercase display titles evoke Argentine jersey lettering on the storefront, while `Manrope` keeps prices, ingredient lists, forms, and the `/admin` Kanban board crisp and legible under dim kitchen lighting. `JetBrains Mono` is reserved strictly for `#CB-XXX` order codes, transfer aliases, WhatsApp layout previews, and the 80mm thermal ticket.

### Hierarchy
- **Display** (`800`, `2.25rem`, `line-height: 1`, `letter-spacing: -0.02em`): Featured "Refuerzo del Mes" headline (`Nico Paz`).
- **Headline** (`800`, `1.875rem`, `line-height: 1.05`): Section titles (`Hamburguesas` or the owner-defined section title, `Bandejas de Papas`, `Combos`) and modal headings.
- **Title** (`800`, `1.5rem`, `line-height: 1`): Individual product card titles.
- **Body** (`500`, `0.875rem`, `line-height: 1.5`): Ingredient descriptions, form inputs, and operational order details.
- **Label** (`700`, `0.75rem`, `line-height: 1.2`): Variant badges, bread tags, and status pills.

### Named Rules
**The Tabular Price Rule.** Every currency amount, cart subtotal, quantity stepper, and timestamp uses `font-variant-numeric: tabular-nums` so prices never jitter during state updates.

**The Self-Standing Heading Rule.** Section headings never carry uppercase eyebrow/kicker labels above them; hierarchy comes directly from weight, size, and generous top spacing.

## Layout

The storefront runs inside a focused `max-w-4xl` (`896px`) container designed for one-handed `390px` mobile thumb reach, placing the featured monthly Refuerzo immediately in the first viewport followed by a sticky category bar and 1-column mobile / 2-column desktop product cards. Combos and promos come first: a single active promo spans the full width as a horizontal hero, and two or more become a 2-column grid. Every burger card states that fries are included. A fixed bottom cart bar surfaces only when items exist in the cart.

The `/admin` console expands to `max-w-7xl` (`1280px`) with a sticky operational header (Open/Closed toggle, alert sound toggle, tab switcher) and a 4-column Kanban on desktop that collapses into single-column status tabs on mobile:

1. `Pendiente WSP/MOSTRADOR` — FIFO queue numbered `#1..#N`.
2. `En preparación` — with a live count of patties on the grill.
3. `En reparto` — delivery orders only.
4. `Entregado` — split into `Por entregar en local` (pickup bags waiting at the counter) and `Entregados` (the only orders the `Cerrar caja` button counts).

The tab bar keeps `Pedidos` and `Carta y Precios` on the left and `Ganancias` and `Configuración` aligned right (`ml-auto`). Status colors stay semantic: amber for `Pendiente WSP`, celeste for `En preparación`, green for delivered. The `Sin conciliar WSP` → `Venta concretada` toggle goes red → green.

## Elevation & Depth

Surfaces rely primarily on tonal layering (`#05101f` → `#0b1d36` → `#112849`) bounded by crisp `1px` `#1e3a63` borders rather than heavy drop shadows. Elevated `<dialog>` overlays use deep modal backdrop scrims (`rgba(3, 9, 20, 0.8)` with `4px` backdrop blur) and a soft ambient shadow (`0 24px 48px rgba(0, 0, 0, 0.45)`).

## Shapes

Cards use generous `16px` corners (`rounded-2xl`) on the storefront and `12px` (`rounded-xl`) for buttons, variant selectors, and inputs. Category navigation filters and status badges use full pill geometry (`9999px`). Mobile `<dialog>` product and checkout sheets dock to the bottom (`rounded-t-3xl` on mobile, `rounded-2xl` centered on desktop).

## Components

### Buttons
- **Shape:** Curved `12px` radius (`rounded-xl`), `16px` (`rounded-2xl`) on the floating cart bar.
- **Primary:** Solid Trophy Gold (`#f5c518`) with `#05101f` extrabold text (`12px 18px` padding), shifting to `#eab308` on hover.
- **Secondary:** Navy Elevated (`#112849`) with `1px` celeste ring (`rgba(108, 196, 238, 0.35)`), transitioning to solid gold on hover for quick menu picking.

### Cards / Containers
- **Corner Style:** `16px` (`rounded-2xl`).
- **Background:** `#0b1d36` on storefront, `#0e213b` on `/admin`.
- **Border:** `1px solid #1e3a63`, brightening to `rgba(108, 196, 238, 0.45)` on interactive hover.

### Inputs / Fields
- **Style:** `#05101f` / `#071426` dark well, `1px solid #1e3a63`, `12px` radius, `#6cc4ee` caret color.
- **Focus:** `2px solid #6cc4ee` focus ring with `2px` offset.

### Undo Banner
- **Style:** Inline `<UndoBanner />` rendered **inside** the active view or `<dialog>`, with an 8-second window, for every destructive action. Never a floating toast outside an open modal: the page behind a `.showModal()` dialog is `inert` and would not receive clicks.

### Thermal Kitchen Ticket (80mm)
- **Style:** Pure white paper (`#ffffff`) and solid black ink (`#000000`) rendered in `JetBrains Mono` inside a `72mm` printable container, hiding all financial amounts and highlighting customer `COMENTARIO` notes inside `2px solid #000000` boxes alongside total patty count (`TOTAL MEDALLONES PLANCHA`).

## Do's and Don'ts

### Do:
- **Do** use real studio photography for every menu item (uploaded to the `imagenesBurguers` Supabase bucket, or `public/images/uploads/` in local mode).
- **Do** write prices inside backticks in agent-rendered Markdown (`$ 2.000`) so paired `$` signs never trigger math mode.
- **Do** highlight kitchen comments on `/admin` cards and 80mm tickets with full-perimeter borders (`border border-amber-400/50` / `2px solid #000`).
- **Do** keep native `<dialog closedby="any">` with `.showModal()` and `overscroll-behavior: contain` for configurator, checkout, POS, order editing, and ticket preview.
- **Do** render delivery options and extra-fries options as a 1-column list with the full name visible (`+ Papas con Cheddar`).
- **Do** use `tabular-nums` on every price, counter, `#1..#N` badge, patty and cheddar count, and timestamp.

### Don't:
- **Don't** place uppercase eyebrows or kickers above headings.
- **Don't** use Unicode emojis as UI icons; use `lucide-react` or the `CampeonesEmblem` SVG.
- **Don't** display prices on the 80mm planchero kitchen ticket.
- **Don't** use one-sided `border-left` accent stripes on cards or alerts.
- **Don't** use `truncate` on delivery-zone or extra-fries selectors: names like `Después de Sarmiento` must read in full.
- **Don't** use pure neutral grays for secondary text; use the navy-tinted `ice-muted` (`#a6c3e0`).
- **Don't** use trophy gold as a passive decorative fill.
