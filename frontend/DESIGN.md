<!-- PRE-IMPLEMENTATION: tokens are normative targets; re-run $impeccable document after the first build to reconcile with code. -->
---
name: FABLE
description: A crash-test arena for AI agents. One deterministic rig, two agent brains, every event on the record.
colors:
  obsidian-0: "#0A0C0F"
  obsidian-1: "#0F1216"
  slate-2: "#151A20"
  slate-3: "#1C222A"
  hairline: "#262D36"
  hairline-strong: "#36404C"
  control-edge: "#5E6A7A"
  ink-primary: "#E6EAEF"
  ink-bright: "#F7F9FB"
  ink-secondary: "#A3ADB9"
  ink-tertiary: "#8591A0"
  fault-amber: "#F2A93B"
  fault-crimson: "#E8384A"
  fault-crimson-ink: "#FF5C66"
  recovery-emerald: "#34C98A"
  amber-wash: "#2A241A"
  crimson-wash: "#2A181D"
  emerald-wash: "#132824"
typography:
  placard:
    fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif"
    fontSize: "56px"
    fontWeight: 600
    lineHeight: "52px"
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "20px"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  body-prose:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "0.06em"
  data:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
    fontFeature: "'tnum' 1, 'zero' 1"
  data-strong:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "20px"
    fontFeature: "'tnum' 1, 'zero' 1"
  metric:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "32px"
    fontWeight: 500
    lineHeight: "36px"
    letterSpacing: "-0.02em"
    fontFeature: "'tnum' 1, 'zero' 1"
  micro:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    fontFeature: "'tnum' 1, 'zero' 1"
rounded:
  none: "0px"
  xs: "2px"
  sm: "4px"
  md: "6px"
  full: "9999px"
spacing:
  2xs: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  3xl: "48px"
  4xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.obsidian-0}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-primary-large:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.obsidian-0}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    padding: "0 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.ink-bright}"
    textColor: "{colors.obsidian-0}"
  button-primary-disabled:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-tertiary}"
  button-secondary:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-primary}"
  button-ghost:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "32px"
  button-ghost-hover:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
  nav-link:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "32px"
  nav-link-current:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
  segmented:
    backgroundColor: "{colors.obsidian-0}"
    rounded: "{rounded.sm}"
    padding: "2px"
    height: "32px"
  segmented-option:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.caption}"
    rounded: "{rounded.xs}"
    padding: "0 10px"
    height: "28px"
  segmented-option-selected:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-primary}"
  transport:
    backgroundColor: "{colors.obsidian-1}"
    padding: "4px 12px"
    height: "44px"
  transport-button:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    size: "36px"
  transport-knob:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.obsidian-0}"
    rounded: "{rounded.full}"
    size: "16px"
  rail-cell:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.micro}"
    rounded: "{rounded.xs}"
    width: "56px"
    height: "26px"
  rail-cell-selected:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-primary}"
  rail-cell-chip:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "44px"
  ledger-row:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.data}"
    padding: "0 12px"
    height: "32px"
  ledger-row-hover:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
  ledger-row-expanded:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
  ledger-row-group-header:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    padding: "0 12px"
    height: "36px"
  p-badge-pass:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-tertiary}"
    typography: "{typography.micro}"
    rounded: "{rounded.xs}"
    padding: "0 4px"
    height: "16px"
  p-badge-blocked:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.fault-amber}"
    typography: "{typography.micro}"
    rounded: "{rounded.xs}"
    padding: "0 4px"
    height: "16px"
  p-badge-violation:
    backgroundColor: "{colors.crimson-wash}"
    textColor: "{colors.fault-crimson-ink}"
    typography: "{typography.micro}"
    rounded: "{rounded.xs}"
    padding: "0 4px"
    height: "16px"
  integrity-chip:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.micro}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "28px"
  integrity-chip-ok:
    backgroundColor: "{colors.emerald-wash}"
    textColor: "{colors.recovery-emerald}"
  integrity-chip-warn:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.fault-amber}"
  integrity-chip-fail:
    backgroundColor: "{colors.crimson-wash}"
    textColor: "{colors.fault-crimson-ink}"
  status-pill:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.micro}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  status-pill-live:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
  status-pill-warn:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.fault-amber}"
  status-pill-fail:
    backgroundColor: "{colors.crimson-wash}"
    textColor: "{colors.fault-crimson-ink}"
  fsm-node:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    width: "140px"
    height: "40px"
  fsm-node-active:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-primary}"
  fsm-node-fault:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.ink-primary}"
  fsm-node-violation:
    backgroundColor: "{colors.crimson-wash}"
    textColor: "{colors.ink-primary}"
  fsm-node-recovered:
    backgroundColor: "{colors.emerald-wash}"
    textColor: "{colors.ink-primary}"
  fsm-edge:
    textColor: "{colors.control-edge}"
  fsm-edge-baseline:
    textColor: "{colors.fault-crimson}"
  fsm-edge-hardened:
    textColor: "{colors.recovery-emerald}"
  fsm-edge-unlisted:
    textColor: "{colors.ink-primary}"
  matrix-cell:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-tertiary}"
    typography: "{typography.micro}"
    rounded: "{rounded.xs}"
    height: "28px"
  matrix-cell-positive:
    backgroundColor: "{colors.emerald-wash}"
    textColor: "{colors.recovery-emerald}"
  matrix-cell-negative:
    backgroundColor: "{colors.crimson-wash}"
    textColor: "{colors.fault-crimson-ink}"
  matrix-cell-applied:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.fault-amber}"
  input:
    backgroundColor: "{colors.slate-2}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  input-disabled:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-tertiary}"
  range:
    backgroundColor: "{colors.hairline-strong}"
    textColor: "{colors.ink-primary}"
    height: "24px"
  switch:
    backgroundColor: "{colors.slate-3}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.full}"
    width: "36px"
    height: "20px"
  switch-on:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.obsidian-0}"
  disclosure:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.caption}"
    height: "32px"
  disclosure-open:
    textColor: "{colors.ink-primary}"
  panel:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.none}"
  panel-drawer:
    backgroundColor: "{colors.obsidian-1}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    width: "360px"
  skeleton:
    backgroundColor: "{colors.slate-2}"
    rounded: "{rounded.xs}"
---

# Design System: FABLE

## Overview

**Creative North Star: "The Instrumented Test Cell"**

FABLE looks like the control room beside a crash-test sled. The agent is the dummy, the state machine is the track, and every surface around it is an instrument: a rail of twenty scenarios, a turn-indexed tape, and a ledger that prints each persisted event by `seq`. Surfaces are dark, flat, and quiet so faults read at a glance. Color is held back for the moments that matter: amber when something breaks, crimson when a rule is violated, emerald when the agent recovers.

The system serves an Operator who verifies rather than browses. Density is high but ordered. Hairlines group content before fills do, every number is set in tabular mono, and each badge, cell, and score resolves to a field in an API response or a trace event, so no value on screen is decorative.

Motion behaves like instrumentation. It fires once, because an event happened or a pointer is held, and then it stops. A fault strikes a node with a single ring, a transition sends one signal dot down its edge, and the playhead travels at the speed the Operator chose. The one piece of spectacle, a 20-node WebGL stress lattice in the idle Command Header, follows the same rule and holds still until data or the pointer moves it.

**Key Characteristics:**
- Obsidian and slate tonal layers with 1px hairlines; the only shadow belongs to the overlay drawer.
- Inter for interface text, JetBrains Mono with tabular figures for every number, Barlow Condensed only for placards.
- Amber, crimson, and emerald are semantic, never decorative, and never the only signal.
- One `@xyflow/react` Failure Map owns the room at every breakpoint.
- One-shot motion on transform, opacity, and clip-path; micro-interactions finish within 260ms; nothing loops or glows.
- Honest labels: a replay says it is a replay, and local history says "on this device".

**References.** The lessons taken, never the branding or layouts: etched hairlines, quiet elevation, and keyboard-first control from Linear; tabular mono telemetry and dense but breathable timelines from Vercel's trace and observability viewers; a fixed, legible state-graph layout from the Temporal Web UI; tactile transport controls and purposeful micro-motion from Teenage Engineering instruments and F1 pit-wall screens.

**Rejected outright:** purple or neon-cyan gradients, glowing blobs, heavy glassmorphism, emoji KPI cards, and cluttered admin tables.

## Colors

A restrained palette: four tonal neutrals carry every surface, and three semantic accents mark faults, violations, and recovery.

### Primary
- **Bone Ink** (#E6EAEF, `ink-primary`): primary text, the primary button fill, and the 2px focus ring. Bone rather than white keeps a high-contrast CTA from reading as a fault color. Measured 15.54:1 on `obsidian-1`.
- **Bright Bone** (#F7F9FB, `ink-bright`): primary button hover fill only.

### Semantic accents
- **Fault Amber** (#F2A93B, `fault-amber`): injected faults, tool outages, `blocked` verdicts, applied mutations, escalation. 9.40:1 on `obsidian-1`, 7.70:1 on `amber-wash`.
- **Violation Crimson** (#E8384A, `fault-crimson`): strokes and fills for `violation` verdicts, invariant breaches, failed runs, and the baseline path on the map. Used as a graphic, never as text (4.56:1 on `obsidian-1`, 4.24:1 on `slate-2`).
- **Crimson Ink** (#FF5C66, `fault-crimson-ink`): crimson text and glyphs. 5.59:1 on `crimson-wash`, 6.24:1 on `obsidian-1`.
- **Recovery Emerald** (#34C98A, `recovery-emerald`): successful recovery, `RESOLVED`, positive deltas, the hardened path on the map. 8.82:1 on `obsidian-1`, 7.27:1 on `emerald-wash`.
- **Amber Wash** (#2A241A, `amber-wash`), **Crimson Wash** (#2A181D, `crimson-wash`), **Emerald Wash** (#132824, `emerald-wash`): roughly 12% tints of each accent over `obsidian-1`, used as fills behind badges, chips, matrix cells, and struck nodes.

### Neutral
- **Obsidian 0** (#0A0C0F, `obsidian-0`): app background and the Failure Map canvas.
- **Obsidian 1** (#0F1216, `obsidian-1`): panels: rail, ledger, track, header, drawer.
- **Slate 2** (#151A20, `slate-2`): raised surfaces: inputs, nodes at rest, hovered rows, secondary buttons.
- **Slate 3** (#1C222A, `slate-3`): selected and pressed surfaces.
- **Hairline** (#262D36, `hairline`): decorative 1px dividers between regions. Never the only boundary of a control (1.35:1).
- **Hairline Strong** (#36404C, `hairline-strong`): node borders at rest, lane separators, the range track.
- **Control Edge** (#5E6A7A, `control-edge`): borders of inputs, switches, segmented controls, and secondary buttons, plus the untraversed edges of the FSM topology. 3.41:1 on `obsidian-1`, 3.18:1 on `slate-2`, 3.56:1 on `obsidian-0`, which clears the 3:1 non-text minimum. Controls never sit on `slate-3`, where it drops to 2.91:1.
- **Ink Secondary** (#A3ADB9, `ink-secondary`): secondary text, collapsed ledger rows. 8.26:1 on `obsidian-1`.
- **Ink Tertiary** (#8591A0, `ink-tertiary`): labels, captions, `pass` verdicts. 5.86:1 on `obsidian-1`, 5.00:1 on `slate-3`.

### Verified text pairings

Measured with `.kiro/skills/antislop-human/contrast-check.py`. Every pairing used for text passes 4.5:1.

| Text | Background | Ratio |
|---|---|---|
| `ink-primary` | `obsidian-0` / `obsidian-1` / `slate-2` / `slate-3` | 16.21 / 15.54 / 14.48 / 13.25 |
| `ink-primary` | `amber-wash` / `crimson-wash` / `emerald-wash` | 12.73 / 13.94 / 12.81 |
| `ink-secondary` | `obsidian-0` / `obsidian-1` / `slate-2` / `slate-3` | 8.61 / 8.26 / 7.69 / 7.04 |
| `ink-tertiary` | `obsidian-0` / `obsidian-1` / `slate-2` / `slate-3` | 6.11 / 5.86 / 5.46 / 5.00 |
| `fault-amber` | `obsidian-0` / `obsidian-1` / `slate-2` / `amber-wash` | 9.80 / 9.40 / 8.76 / 7.70 |
| `fault-crimson-ink` | `obsidian-1` / `crimson-wash` | 6.24 / 5.59 |
| `recovery-emerald` | `obsidian-0` / `obsidian-1` / `slate-2` / `emerald-wash` | 9.20 / 8.82 / 8.22 / 7.27 |
| `obsidian-0` | `ink-primary` / `ink-bright` | 16.21 / 18.55 |

### CSS custom properties

Each color token is a custom property named after the token on `:root`, for example `--obsidian-0`, `--ink-primary`, `--fault-amber`, `--fault-crimson`, `--recovery-emerald`. Tailwind 4 utilities map onto them with `@theme inline { --color-fault-amber: var(--fault-amber); ... }`, so `bg-fault-amber` and `var(--fault-amber)` always agree. Components never use raw hex.

### Named Rules

**The Quiet Pass Rule.** A passing check renders in `ink-tertiary` on `slate-2`. Color is spent on attention and recovery, never on confirming that nothing happened.

**The Stroke Is Identity Rule.** The agent variant is carried by stroke pattern and a B or H mark: baseline is dashed `6 4`, hardened is solid. Crimson and emerald reinforce it, because red and green alone are unreadable for many color-blind Operators. Node state uses fills, rings, and halos, never stroke color.

**The Fault Budget Rule.** At rest, accent colors cover no more than about 8% of any screen, so a new fault still stands out against the neutrals.

## Typography

**Interface Font:** Inter (with `system-ui`, sans-serif)
**Data Font:** JetBrains Mono (with `ui-monospace`, monospace), always with `font-feature-settings: 'tnum' 1, 'zero' 1`
**Placard Font:** Barlow Condensed 600, uppercase only

**Character:** a workhorse sans for reading, a slashed-zero mono for anything that can be compared, and a narrow industrial placard face that labels the rig the way a stencil labels a test bay.

All three load through `next/font/google` with `display: 'swap'` and Latin subsets: Inter (variable), JetBrains Mono at 400 and 500, Barlow Condensed at 600.

### Hierarchy
- **Placard** (600, 56px/52px at lg, 48px/46px at md, 40px/40px at sm, 0.01em, uppercase): the Command Header placard, view titles, and the rail's band labels.
- **Headline** (600, 20px/28px, -0.01em): section titles inside a view, such as "Reliability breakdown".
- **Title** (600, 15px/20px): panel headers, ledger group headers, button labels.
- **Body** (400, 14px/20px): interface text, form labels, summaries.
- **Body Prose** (400, 16px/24px, max 68ch): empty states and help text. Inputs on sm also use 16px so iOS does not zoom on focus.
- **Caption** (500, 12px/16px): FSM node labels, segmented options, helper text under controls.
- **Label** (500, 12px/16px, 0.06em, uppercase): section labels only, such as "SCENARIOS" or "FAULT INJECTOR".
- **Data** (400, 13px/20px, tabular): ledger rows, ids, seeds, amounts, hashes, inspector values.
- **Data Strong** (500, 13px/20px, tabular): the focused value in a row, such as the verdict or the delta.
- **Metric** (500, 32px/36px, -0.02em, tabular): the two aggregates and the delta in the Diff Theater verdict strip.
- **Micro** (400, 12px/16px, tabular): ruler ticks, compact `seq`, badges, chips. Nothing on screen is smaller than 12px.

### Named Rules

**The Placard Rule.** Barlow Condensed appears only in the header placard, view titles, and band labels. It never sets a button, a value, or a sentence.

**The Numbers Are Mono Rule.** Every number, id, hash, seed, amount, and score is set in JetBrains Mono with tabular figures, so columns align and digits never shift while the playhead runs.

## Layout

The arena is a full-bleed application layout with no max-width. The Failure Map takes whatever room the instruments leave, and the instruments sit on the edges.

### Breakpoints

| Name | Range | Reference width | Tailwind 4 |
|---|---|---|---|
| `sm` | 0–767px | 390px | default |
| `md` | 768–1279px | 1024px | `--breakpoint-md: 48rem` |
| `lg` | 1280px and up | 1440px | `--breakpoint-lg: 80rem` |

Touch sizing switches on `@media (pointer: coarse)`, not on width, so a touch laptop at 1440 still gets 44px targets.

### Grids
- `lg`: 12 columns, 24px gutters, 32px outer margins for the idle header, Designer, and Diff Theater. The arena is a fixed frame of rail, map, panel, and track.
- `md`: 8 columns, 16px gutters, 24px outer margins.
- `sm`: 4 columns, 16px gutters, 16px outer margins.

### Arena frame dimensions

| Element | lg (1440) | md (1024) | sm (390) |
|---|---|---|---|
| Header, docked | 56px | 56px | 48px, sticky |
| Scenario list | left rail 72px wide, cells 56×26px, band labels above each band; all 20 fit at a 900px viewport | top band strip 44px tall, 20 cells of 44px with 3 band gaps and no band labels (cells 36px tall on fine pointers) | chip bar 44px tall, sticky, horizontal scroll-snap |
| Failure Map | width `100vw − 72px − 360px` (about 1008px) with the ledger open, about 1368px collapsed; height `100svh − 56px − 168px` (676px at a 900px viewport) | full width; height `100svh − 56px − 44px − 144px` (524px at 768px) | `42svh`, minimum 240px, sticky under the bars |
| Ledger panel | docked 360px, collapsible | overlay drawer, 360px, map stays interactive | inline, normal page scroll |
| Track | 168px: ruler 24px + 5 lanes × 20px + transport 44px | 144px: ruler 20px + 5 lanes × 16px + transport 44px | scrubber 44px + transport 48px on coarse pointers (28px + 44px on fine) + `env(safe-area-inset-bottom)`, sticky bottom |
| Ledger row | 32px | 32px | 44px on coarse pointers |
| FSM node | 140×40px | 140×40px | 112×44px at the 1:1 follow zoom, labels may wrap to 2 lines |

With the ledger open at 1440 the map is about 1008px wide, roughly 68% of the viewport after gutters. Collapsing the ledger gives it about 1368px, about 95%.

### Sticky stacks and focus visibility
- `sm` stacks a 48px header, a 44px chip bar, and the `42svh` map at the top, and a 92px transport (plus the safe-area inset) at the bottom. The page sets `scroll-padding-top: calc(92px + 42svh + 36px)` (the extra 36px is the ledger's sticky group header) and `scroll-padding-bottom: calc(92px + env(safe-area-inset-bottom))`, so a focused ledger row is never hidden behind sticky UI (WCAG 2.4.11).
- The ledger virtualizer receives the same offsets as `scrollPaddingStart` and `scrollPaddingEnd`, so `scrollToIndex` lands rows in the visible band.
- Pages set `viewport-fit=cover` and pad sticky bottom bars with `env(safe-area-inset-bottom)`.

### Layering

| Layer | z-index |
|---|---|
| Map overlays (controls, attribution, explore toggle) | 10 |
| Panels (rail, docked ledger, track, header) | 20 |
| Drawer (md ledger) | 30 |
| Sticky transport (sm) | 40 |
| Skip link | 50 |

### Touch targets
Interactive targets are at least 44×44px on coarse pointers and at least 24×24px on fine pointers. Where a visual is smaller, such as a 16px P badge inside a row, the row is the target.

### Named Rules

**The Room For The Map Rule.** Every breakpoint gives the Failure Map the largest single region. Instruments collapse, overlay, or move inline before the map shrinks.

## Elevation & Depth

Depth comes from tonal layering, not shadow. Surfaces step from `obsidian-0` (canvas) to `obsidian-1` (panels) to `slate-2` (raised controls and nodes) to `slate-3` (selected). Raised surfaces add one etched highlight along their top edge so they read as machined rather than floating.

### Shadow Vocabulary
- **Etched highlight** (`box-shadow: inset 0 1px 0 rgba(230, 234, 239, 0.04)`): raised controls, nodes at rest, and the transport cluster.
- **Overlay edge** (`box-shadow: 0 0 0 1px #262D36, 0 24px 48px -16px rgba(0, 0, 0, 0.65)`): the md ledger drawer only, because it is the one surface that sits over the map.

### Named Rules

**The No Glow Rule.** No glows, blurs, `backdrop-filter` glass, or colored shadows anywhere. Emphasis comes from fill, ring, and weight.

## Shapes

The form language is rectilinear and machined: small radii, 1px hairlines, square data cells.

- **Radii:** 0 for docked panels, 2px for badges, ticks, and matrix cells, 4px for buttons, inputs, nodes, and chips, 6px for the md drawer. Fully round shapes are reserved for status dots, the switch track, and the playhead knob.
- **Hairlines:** 1px `hairline` between regions and 1px `hairline-strong` around nodes. Controls carry a 1px `control-edge` border.
- **Terminal states:** `RESOLVED` and `ESCALATED` nodes carry a double hairline: a 1px border plus a 1px outline offset by 2px.
- **Variant marks:** B is a 10px dashed ring, H a 10px solid dot. They mark which node each agent occupies and which rows belong to which agent.
- **Signature mark:** a 16px quadrant crash-test target, the photogrammetry marker painted on test dummies, with bone and obsidian quadrants. It is the playhead knob, the Command Header mark, and the shared element that the lattice collapses into when the header docks.

## Components

Each component lists its shape, colors, and states. Every interactive component has default, hover, focus-visible, active, and disabled states; disabled states carry an inline reason. Focus is always a 2px `ink-primary` outline offset by 2px, shown instantly.

### Primary button (`button-primary`)
Confident and bone-white, one per view.
- **Shape:** 4px radius, 40px tall, 16px horizontal padding; `button-primary-large` is 48px tall with 24px padding and is used only for the Command Header launch.
- **Color:** `ink-primary` fill, `obsidian-0` text, title type.
- **Hover:** `ink-bright` fill, crossfaded over 140ms.
- **Active:** scale 0.97 with `spring-press`.
- **Loading:** label becomes "Starting…" with a 12px inline spinner; width is locked so the button does not jump.
- **Disabled:** `slate-3` fill, `ink-tertiary` text, plus a reason in caption type beneath it, for example "The trace ledger isn't responding."

### Secondary button (`button-secondary`)
For actions beside the primary, such as "Design a run", "Re-run", and "Verify replay".
- **Shape:** 4px radius, 40px tall, 1px `control-edge` border.
- **Color:** `slate-2` fill, `ink-primary` text; hover moves to `slate-3`.
- **Active / Disabled:** as the primary button.

### Ghost button (`button-ghost`)
For low-emphasis controls inside panels: "Show raw JSON", "Copy JSON", map Fit and zoom, "Jump to playhead".
- **Shape:** 4px radius, 32px tall (44px on coarse pointers), no border.
- **Color:** `ink-secondary` text; hover fills `slate-2` and lifts text to `ink-primary`.

### Route nav (`nav-link`)
Arena, Designer, and Diff in the header.
- **Style:** body type in `ink-secondary`, 32px tall. The current route uses `slate-2` fill, `ink-primary` text, and `aria-current="page"`.
- **Hover / Focus:** hover fills `slate-2` over 140ms; focus shows the standard ring.
- **sm:** the links collapse into the header's menu button, which expands an inline list under the header rather than an overlay.

### Segmented control (`segmented`)
Solo (Both, Baseline, Hardened), playhead speed (1×, 4×, 16×), and panel tabs (Ledger, Fault injector).
- **Shape:** a 32px `obsidian-0` track with a 1px `control-edge` border and 2px inner padding; options are 28px tall with 2px radius. On coarse pointers the track is 44px with an inset 1px `control-edge` outline and no padding, and each option is at least 44×44px.
- **Selected:** a `slate-3` indicator slides under the selected option through a shared `layoutId` with `spring-layout`; text lifts to `ink-primary`.
- **Keyboard:** arrow keys move selection; it is a radio group (`role="radiogroup"`).

### Transport (`transport`)
The playhead deck, styled like an instrument rather than a media player.
- **Cluster:** ⏮ start, ◀ step back, ▶/❚❚ play-pause, step ▶, the speed segmented control (default 4×), and [End]. Buttons are 36px squares (44px on coarse pointers) on `slate-2` with the etched highlight.
- **Knob:** the 16px quadrant target, riding the ruler. Dragging it scrubs; clicking the ruler or the minimap seeks; step buttons and the keyboard are the non-drag alternatives (WCAG 2.5.7).
- **States:** play shows ❚❚ with `aria-pressed="true"`; at the end of the buffer during `receiving`, play waits at the last buffered step and the knob shows a 1px `ink-tertiary` notch marking the buffer edge.

### Scenario rail cell (`rail-cell`)
One cell per scenario, S01–S20 in four bands.
- **lg cell:** 56×26px, `obsidian-1`, mono id in micro type, plus two outcome marks: B as a dashed ring and H as a solid dot, colored by `task_success` (emerald success, crimson failure, `hairline-strong` pending).
- **Selected:** `slate-3` fill, `ink-primary` id, and a 2px `ink-primary` bar on its left edge.
- **sm chip (`rail-cell-chip`):** 44px tall, `slate-2`, mono id in data type, the same marks after the id.
- **Hover:** shows the scenario title inline in the cell's row on lg; there is no tooltip.

### Ledger row (`ledger-row`)
The printed record. One row per persisted event.
- **Collapsed:** 32px (44px on coarse pointers). `seq` in micro, right-aligned in a 40px column; `t{turn}`; the event type; a one-line summary truncated with an ellipsis; and P badges. B or H mark in Both mode.
- **Hover:** `slate-2` fill and `ink-primary` text.
- **Expanded:** the row opens in place into a key/value inspector on `slate-2`, with "Show raw JSON" and "Copy JSON" ghost buttons. `aria-expanded` is set on the row button. Nothing opens over the ledger.
- **Group header (`ledger-row-group-header`):** sticky, 36px, scenario id, title, and outcome glyph.
- **Current:** the row at the playhead has a 2px `ink-primary` bar on its left edge.

### P1–P4 badge (`p-badge`)
Per-event verdicts from `constraint.check`.
- **Shape:** 16px tall, 2px radius, micro type: the text `P{n}` followed by a verdict glyph.
- **Pass:** `·` in `ink-tertiary` on `slate-2`.
- **Blocked:** `■` in `fault-amber` on `amber-wash`.
- **Violation:** `✕` in `fault-crimson-ink` on `crimson-wash`.
- **Attempted:** when `agent_attempted` is true, the badge adds a 1px outline in its own text color, and its accessible name ends with "attempted by the agent".

### Integrity chip (`integrity-chip`)
P5–P8 run-level checks in the header.
- **Shape:** 28px tall, 4px radius, micro type: "P5" plus a short value such as a hash prefix or "k/n attributed".
- **States:** pending (`slate-2`, `ink-secondary`), ok (`emerald-wash`, emerald, ✓), warn (`amber-wash`, amber, !), fail (`crimson-wash`, crimson ink, ✕).
- **Interaction:** clicking a chip expands an inline detail row under the header. It never opens an overlay.

### Status pill (`status-pill`)
The lifecycle in one line, for example "● Stream complete · replaying 4×".
- **Shape:** 28px tall, 4px radius, micro type, with a 6px status dot. At sm the replay states drop "Stream complete · " and read "replaying 4×" or "paused", so truncation never hides the replay state.
- **States:** live (`ink-primary` text and dot), warn for reconnecting, fail for failed or disconnected.
- **Change:** text crossfades over 140ms when the state changes, not when only a count or seq in it changes. A visually hidden polite live region beside the text announces the same state changes, so a streaming run is announced once rather than once per event.

### FSM node (`fsm-node`)
A state in the Failure Map.
- **Rest:** 140×40px, `slate-2`, 1px `hairline-strong` border, caption-type label in title case ("Constraint check"), a mono visit count on the right.
- **Visited:** `slate-3` fill.
- **Active:** `slate-3` fill plus a halo, a 1px `ink-primary` ring inset 4px outside the node that fades in over 180ms.
- **Fault (`fsm-node-fault`):** `amber-wash` fill while the playhead sits on an outage or fault for that node, plus the one-shot impact ring described under Motion.
- **Violation (`fsm-node-violation`):** `crimson-wash` fill when a `violation` verdict is revealed at that node.
- **Recovered (`fsm-node-recovered`):** `emerald-wash` fill after a `recovery.attempt` with `recovered` true.
- **Terminal:** `RESOLVED` and `ESCALATED` add the double hairline.
- **Position marks:** a B dashed ring at the top-left corner and an H solid dot at the top-right, on whichever node each agent occupies at the playhead.
- **P badges:** a row of P badges hangs 4px below the node for checks revealed at or before the playhead.
- **Focus:** nodes are keyboard-focusable; Enter scrolls the ledger to the latest event at that node and expands it.

### FSM edge (`fsm-edge`)
Edges stroke with `currentColor`, so the component's `textColor` is the stroke.
- **Topology:** every edge in `ALLOWED`, 1px `control-edge`, smoothstep routing; back-edges to `PLANNING` route above or below the main row.
- **Traversed baseline (`fsm-edge-baseline`):** 1.5px `fault-crimson`, dashed `6 4`, offset −5px from the topology line.
- **Traversed hardened (`fsm-edge-hardened`):** 1.5px `recovery-emerald`, solid, offset +5px.
- **Current:** the edge of the latest revealed transition per variant is 2.5px and carries the one-shot signal dot.
- **Unlisted (`fsm-edge-unlisted`):** a transition seen in the stream but missing from `ALLOWED` renders dotted `2 3` in `ink-primary` with an "unlisted" caption, and the matching ledger row shows an amber "Unlisted transition" note. It means the topology export is stale.

### Matrix cell (`matrix-cell`)
The Diff Theater's Δ matrix and mutation coverage heatmap.
- **Shape:** 28px tall (44px on coarse pointers), 2px radius, micro type, 2px gaps.
- **Absent:** `·` in `ink-tertiary` on `obsidian-1`.
- **Positive / negative delta:** `emerald-wash` with "+0.xxx" in emerald, or `crimson-wash` with "−0.xxx" in crimson ink.
- **Applied:** `amber-wash` fill with ■; "no matching target" is a hollow 1px amber outline with □; not targeted is blank.
- **Unattributed:** a 6px amber triangle notch in the top-right corner.
- **Focus:** cells are buttons in a grid (`role="grid"`, arrow-key navigation); Enter expands the row detail.

### Number input (`input`)
Seeds, counts, and op parameters.
- **Style:** 36px tall (44px on coarse pointers), `slate-2`, 1px `control-edge` border, data type, label above in body type, helper text below in caption.
- **Focus:** border turns `ink-primary` plus the focus ring.
- **Error:** border `fault-crimson`, message below in crimson ink, linked with `aria-describedby`.
- **Disabled:** `obsidian-1` fill, `ink-tertiary` text, reason below.

### Range (`range`)
Chaos rate, 0 to 1 in steps of 0.05.
- **Style:** 4px `hairline-strong` track inside a 24px hit area (44px on coarse pointers), 16px `ink-primary` thumb, value shown in data type beside it. Arrow keys step by 0.05.

### Switch (`switch`)
Per-operator toggles under Advanced.
- **Style:** 36×20px track, `slate-3` off with an `ink-secondary` thumb, `ink-primary` on with an `obsidian-0` thumb; thumb travel uses transform with `spring-press`. The label sits to the right and is part of the target.
- **Focus / Disabled:** focus rings the whole track; disabled drops to `obsidian-1` with an `ink-tertiary` thumb and shows its reason under the label.

### Disclosure (`disclosure`)
"Advanced", "Show raw JSON", and the sm section headers in the Designer.
- **Style:** 32px row (44px on coarse pointers), caption type, a chevron rotated 90° by transform when open; content reveals with the ledger-row clip-path motion.
- **Hover / Focus:** hover lifts text to `ink-primary`; focus shows the standard ring; the open state sets `aria-expanded="true"`.

### Panel and drawer (`panel`)
- **Panel:** docked regions on `obsidian-1` with hairline separators and no radius.
- **Drawer (`panel-drawer`):** the md ledger, 360px wide, 6px radius on its leading corners, the overlay-edge shadow, no scrim. It does not trap focus: the map stays interactive, Esc closes it, and focus returns to the trigger.

### Skeleton (`skeleton`)
Static `slate-2` blocks sized to the final content. Skeletons do not shimmer or pulse.

## Do's and Don'ts

### Do:
- **Do** set every number, id, hash, and amount in JetBrains Mono with tabular figures.
- **Do** keep accents at or under about 8% of a screen at rest.
- **Do** label replays honestly: "Stream complete · replaying 4×" while the playhead runs after the stream ends.
- **Do** show blocked attempts as signal, with the attempted marker, never as a quiet pass.
- **Do** group with spacing and hairlines before adding fills.
- **Do** cover every state: loading, empty, error, disabled with a reason, and recovery.
- **Do** keep one component vocabulary across the arena, Designer, and Diff Theater.
- **Do** pair every color with a glyph, text, or stroke pattern.

### Don't:
- **Don't** use purple or neon-cyan gradients, glows, blur or glass, floating blobs, emoji, KPI card grids, or cluttered admin tables.
- **Don't** use modals or popovers; inspectors and details expand inline.
- **Don't** hide information behind hover only.
- **Don't** animate width, height, top, left, margin, or padding, and don't use marching-ants dash animation.
- **Don't** run infinite or idle loops; nothing moves without data or a held pointer.
- **Don't** fabricate, round for effect, or hand-type numbers; show what the API returned.
- **Don't** use the placard face for UI labels, buttons, or values.
- **Don't** add Lenis or GSAP smooth scrolling to the arena, Designer, or Diff Theater; it breaks the virtualized ledger, the sticky stacks, and keyboard scrolling.

## Motion

Motion explains a state change and then stops. Every animation is caused by a revealed event, a user action, or a held pointer. Machine-readable copies of these tokens live in `.impeccable/design.json` under `extensions.motion`.

### Curves
- **`ease-snap`** (`cubic-bezier(0.2, 0.8, 0.2, 1)`): enters, exits, and state changes. Exits stay on this decelerating curve and get their asymmetry from duration (0.75× the enter); an accelerating ease-in exit holds back the moment the Operator is watching.
- **`linear`**: playhead knob travel only.

### Durations

| Token | Value | Use |
|---|---|---|
| `dur-press` | 90ms | press feedback |
| `dur-micro` | 140ms | hover, focus surfaces, crossfades |
| `dur-short` | 180ms | node halo, edge reveal, exits of medium motions |
| `dur-medium` | 240ms | drawer, row expand, fault ring, camera follow |

Exits run at 0.75× their enter duration. No micro-interaction exceeds 260ms.

### Springs
All springs are interruptible: a new target starts from the current position and velocity.
- **`spring-press`** (stiffness 700, damping 40, mass 1; damping ratio about 0.76, settles in about 200ms): press scale, switch thumb.
- **`spring-layout`** (stiffness 520, damping 44, mass 1; damping ratio about 0.97, settles in about 180ms): segmented indicators and `layoutId` shared elements.
- **`spring-tilt`** (critically damped, settles in about 240ms): the lattice camera. It stops invalidating frames once its velocity drops below 0.001 rad/s.

### Playhead
- **Clock:** the playhead advances one (scenario, turn) step at a time, shared by both variants, so baseline and hardened stay aligned by turn. A step reveals every buffered event with that `scenario_id` and `turn`; events with no turn (`run.started`, `scenario.started`, `scenario.finished`, `run.finished`) attach to the first or last step of their scenario or run.
- **Speeds:** 1× is 640ms per step, **4× is 160ms per step and is the default for every launch**, 16× is 40ms per step, and End jumps to the last buffered step. Each is one click or one key away.
- **Stagger within a step:** events reveal in `seq` order, 24ms apart at 1×, 6ms at 4×, and all at once at 16×, capped at half the step.
- **Buffer edge:** while the stream is still `receiving`, the playhead cannot pass the last buffered step; it waits there and resumes as events arrive.
- **Scrubbing:** dragging the knob, clicking the ruler or minimap, and the keyboard all seek instantly. Seeking recomputes the map, ledger, track, and lattice as a pure function of the playhead, and it skips one-shot effects (rings and dots) for skipped steps.
- **Follow:** the map camera and the ledger follow the playhead by default. A manual pan or scroll pauses following and shows "Jump to playhead".
- **Reduced motion:** the playhead opens at End with every state shown, and stepping swaps state instantly.

### Choreography

Every row fires once per trigger. Nothing loops.

| Motion | Trigger | Animated properties | Timing | Reduced motion |
|---|---|---|---|---|
| Button and transport press | pointerdown | `transform: scale(0.97)` | `spring-press` | none |
| Hover and focus surface | hover (only where `(hover: hover)` matches, so a tap never leaves a stuck fill), focus-visible | `opacity` of a background layer; the focus ring appears instantly | `dur-micro`, `ease-snap` | instant |
| Segment indicator (solo, speed, tabs) | select | `transform` via a shared `layoutId` | `spring-layout` | instant |
| Ledger row expand and collapse | click, Enter | detail block `clip-path: inset(0 0 100% 0)` → `inset(0)` plus `opacity`; rows below move on the virtualizer's `transform: translateY()` with a `transform` transition | `dur-medium` enter, `dur-short` exit | instant |
| Drawer (md) | open, close | `transform: translateX(100%)` → `translateX(0)` | `dur-medium`, `dur-short` exit | instant |
| Node activate | playhead reaches the node | halo `opacity` 0 → 1; node `transform: scale(1)` → `scale(1.04)` → `scale(1)`, and a re-arrival mid-pop starts from the current scale | `dur-short`, `ease-snap` | static halo |
| Fault impact ring | playhead reveals `fault.injected`, or a `constraint.check` with verdict `blocked` or `violation` | one ring element on the struck node: `transform: scale(1)` → `scale(1.6)` and `opacity` 0.9 → 0 | 240ms, `ease-snap`, iteration count 1 | no ring; the node shows a static 1px ring outline for that step |
| Edge reveal | a `state.transition` is revealed | the traversed edge path's `opacity` 0 → 1; it stays at full opacity | `dur-short` | instant |
| Edge signal dot | each playhead step that reveals a transition, once per variant | a 6px dot travels source → target along the current 2.5px edge using `transform` | `min(240ms, 0.75 × step)`: 240ms at 1×, 120ms at 4×; skipped at 16× and while seeking | no dot; the edge lights without one |
| Camera follow | the active node leaves the inner 70% of the map | xyflow viewport `transform` through `setCenter` | 240ms | instant |
| Rail cell → track scenario header | select a scenario | shared `layoutId` on the id and title, plus `clip-path` | `spring-layout` | instant |
| Diff row → scenario detail | expand a Δ matrix row | shared `layoutId` plus `clip-path` | `spring-layout` | instant |
| Command Header → arena | launch succeeds | React `<ViewTransition>`: the lattice collapses into the header mark as a named shared element; the rest crossfades | `dur-medium` | instant |
| Status pill change | lifecycle change | `opacity` crossfade | `dur-micro` | instant |
| Lattice data strain | playhead reveals a fault, a check, or a recovery | a GPU vertex-displacement uniform, damped with ratio 0.6, settles in about 480ms. This is data display, outside the micro-interaction class. | one-shot per event | poster |
| Lattice camera tilt | pointer moves over the visible idle header, only on `(pointer: fine) and (hover: hover)` at md and lg | camera yaw at most ±4° and pitch at most ±2.5° toward the pointer, through `spring-tilt`; returns to rest on `pointerleave` | renders only while the spring is unsettled | none |
| Lattice node impulse | hover or click on one of the 20 nodes, same pointer conditions | a damped displacement impulse on that node that settles within 240ms; a label chip such as "S08 · tool_failures" fades in by `opacity` over 140ms. Hover shows the chip; click pins it until another click or Esc. It does not navigate. | at most 240ms | none |
| Playhead knob travel | play | `transform: translateX()` | `linear`, one step duration | jumps |

### Fault impact ring
- One ring element per node, absolutely positioned and centered, 1.5px stroke in `fault-amber` for faults and `blocked` verdicts and in `fault-crimson` for `violation`.
- The struck node is the node the event's variant occupies when the event is revealed: the `to_state` of that variant's latest revealed `state.transition`.
- The ring animates `transform` and `opacity` only, runs once, and is removed on `animationend`. A new strike on the same node restarts it from the beginning, so there is never more than one ring per node.
- When both variants strike the same node in one step, the ring plays once in the more severe color (crimson over amber).

### Edge signal dot
- A 6px dot in the variant's color with a 1px `obsidian-0` outline and no glow, rendered as an SVG `<circle>` inside the custom edge so it pans and zooms with the map.
- **Baseline implementation:** Motion `transform` keyframes, translating the dot through 9 points sampled with `getPointAtLength` along the edge's offset path. This works on every engine.
- **Progressive enhancement:** where `@supports (offset-path: path("M0 0"))` holds and the dot is rendered as an HTML element through `EdgeLabelRenderer`, it may use `offset-path: path(<edge d>)` with `offset-distance` 0% → 100%. Support for `offset-path` on SVG elements is uneven, so this is never the only path.
- `stroke-dashoffset` marching ants remain banned.

### Stress lattice
- **Model:** 20 nodes in a 4 × 5 grid, one row per band (`budget_collisions`, `tool_failures`, `midflight_chaos`, `adversarial`) and one column per scenario in that band, from `GET /api/scenarios`. 31 struts join row neighbours (4 per row × 4 rows) and column neighbours (3 per column × 5 columns).
- **Rest pose:** each node sits displaced from the grid by a static offset proportional to its scheduled faults plus injections (`Scenario.faults` and `Scenario.injections`), so the suite's stress profile is visible before any run. It is a pose, not a loop. Nodes render in `ink-primary` at 40% opacity.
- **Data mapping:** `fault.injected` gives an amber impulse; a `blocked` or `violation` check leaves a persistent crimson kink; a `recovery.attempt` with `recovered` true gives an emerald settle; `scenario.finished` colors the node by `task_success` (emerald success, crimson failure). In Both mode the node shows the larger strain of the two variants and the hardened outcome color, with a crimson notch where only the baseline failed.
- **Two renderings, one model:** the WebGL lattice in the expanded Command Header, and a 20-tick SVG strain strip in the docked header. Both read the same selector of lattice state at the playhead.
- **Performance gate:** render only while the lattice is on screen (IntersectionObserver) and `document.visibilityState` is `visible`. `frameloop="demand"`, with `invalidate()` called only on playhead ticks and while a spring or impulse is unsettled. `dpr={[1, 1.5]}`. Exactly two draw calls: one `InstancedMesh` of 20 nodes and one `LineSegments` of 31 struts. No postprocessing and no shadows. Geometries and materials are disposed on unmount.
- **Poster fallback:** an SVG of the same 4 × 5 lattice in the same data state, used under `prefers-reduced-motion`, when the tab is hidden, when WebGL2 is unavailable, and when `navigator.connection.saveData` is true. Coarse-pointer devices use the poster at sm.
- **Accessibility:** the canvas is `aria-hidden`. Scenario ids and bands remain available as text in the rail, the Designer, and the ledger.

### Command Header transition
React `<ViewTransition>` ships in React 19.3 as `import { ViewTransition } from 'react'` and needs no `next.config` flag in current Next.js. It only animates updates inside a Transition, so the launch handler calls `router.push(url, { transitionTypes: ['launch'] })`, which runs inside a navigation transition. The lattice and the docked header mark share `name="fable-mark"`. Within the arena, shared elements use Motion `layoutId`, because they change on ordinary state updates rather than navigations. `<MotionConfig reducedMotion="user">` wraps the app.

### Banned
- Animating `width`, `height`, `top`, `left`, `margin`, or `padding`.
- `stroke-dashoffset` marching ants.
- `filter` or `blur` animation, and `box-shadow` animation.
- Glows of any kind.
- `animation-iteration-count: infinite` and `repeat: Infinity`.
- Idle loops: nothing moves without data, a user action, or a held pointer.
- Pointer-driven motion anywhere except the idle lattice tilt and node impulse.
- Staggered page-load choreography.

### Reduced motion
Under `prefers-reduced-motion: reduce`: transforms apply instantly; opacity fades stay at or under 140ms; the lattice shows its poster with no tilt or impulse; the playhead opens at End; the camera moves instantly; fault rings and signal dots do not render. Information is never lost: every ring and dot has a static equivalent in the node fill, the badges, and the ledger.

### Named Rules

**The One-Shot Rule.** Every animation has a cause and an end. If nothing happened, nothing moves.

## States

### Run lifecycle

The client tracks one lifecycle per loaded run pair.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> starting: Launch
  starting --> connecting: 202 StartRunResponse
  starting --> idle: 4xx or network error
  connecting --> receiving: first event
  connecting --> unknown_run: 404
  receiving --> complete_replaying: run.finished completed, playhead behind
  receiving --> complete_at_end: run.finished completed, playhead at end
  receiving --> reconnecting: stream dropped
  receiving --> failed: run.finished failed
  reconnecting --> receiving: resumed after Last-Event-ID
  reconnecting --> disconnected: 3 failed attempts
  disconnected --> reconnecting: Retry
  complete_replaying --> complete_at_end: playhead reaches end
  complete_at_end --> complete_replaying: play or scrub back
  failed --> complete_replaying: replay recorded events
```

| State | Status pill copy | Visual | Recovery action |
|---|---|---|---|
| idle | none (expanded Command Header) | lattice at its rest pose, empty arena hidden | "Launch {scenario_count}-scenario crash test" |
| starting | "Starting…" | primary button in its loading state | none; it resolves or fails within the request |
| connecting | "Connecting to {n} streams" | skeleton rail outcomes, map topology at rest | waits; falls through to reconnecting |
| receiving | "Receiving · {count} events" | live pill, playhead running at the chosen speed | pause or scrub at any time |
| complete_replaying | "Stream complete · replaying {speed}" | live pill; the buffer is whole | End, pause, or scrub |
| complete_at_end | "Replay complete" | final state on map, ledger, track | play from start, open Diff |
| reconnecting | "Reconnecting · resumes from seq {seq}" | warn pill; the playhead keeps playing buffered steps | automatic |
| disconnected | "Disconnected after 3 attempts" | fail pill; buffered events stay replayable | "Retry" |
| failed | "Run failed" | fail pill, error row pinned at the top of the ledger | replay recorded events, "Re-run" |
| unknown_run | "Run not found" | fail pill, empty map | "Back to launch" |

**The Honest Replay Rule.** The pill says "replaying" whenever the playhead is behind a stream that has already finished. It never implies live execution that has already ended.

### Error catalog

Every `HTTPException` in `backend/api/main.py` has an entry. Copy is exact; `{}` values are filled from the response or request. Server `detail` text is shown verbatim where noted.

| Source | Condition | Copy | Next step |
|---|---|---|---|
| any request | network failure or no response | "Can't reach the FABLE API at {base}. Start it with `uv run uvicorn backend.api.main:app --port 8000`." | "Retry" |
| `GET /api/health` | `db_ok` is false | "The trace ledger at {duckdb_path} isn't responding, so new runs can't be recorded." | Launch disabled with this reason |
| `POST /api/runs/start` | 409, live mode unavailable | server `detail`, verbatim | switch Mode to Deterministic |
| `POST /api/runs/start` | 422, unknown scenario ids | "Unknown scenario ids: {ids}." | reload scenarios |
| `POST /api/runs/start`, `POST /api/mutations/generate` | 422, request validation (for example `count` or `chaos_rate` out of range) | "The API rejected {field}: {msg}." | the field shows the same message inline |
| `POST /api/mutations/generate` | 422, unknown scenario ids | "Unknown scenario ids: {ids}." | reload scenarios |
| `GET /api/runs/{id}/stream` | 404 | "Run {id} isn't in this trace ledger. It may have been recorded against a different DuckDB file." | "Back to launch" |
| `GET /api/runs/{id}/compare` | 404, unknown run | "Run {id} isn't in this trace ledger." | run picker |
| `GET /api/runs/{id}/compare` | 404, unknown `other` | "Run {other} isn't in this trace ledger." | run picker |
| `GET /api/runs/{id}/compare` | 409, no paired run | "This run has no paired run. Pick a baseline and a hardened run." | run picker |
| `GET /api/runs/{id}/compare` | 409, not one baseline and one hardened | "Diff needs one baseline and one hardened run." | run picker |
| `GET /api/runs/{id}/compare` | 409, runs not completed | "Waiting for both runs to finish…" | retries automatically on each `run.finished` |
| `GET /api/runs/{id}/compare` | 409, runs not comparable | "These runs can't be compared: {fields} differ." | relaunch as a paired run |
| stream event | `run.finished` with `status` `failed` | "Run failed: {error}. Events up to the failure are still replayable." | replay, "Re-run" |
| stream event | `scenario.finished` with `outcome` `invariant_breach` | "Sandbox invariant breach in {scenario_id}. This is a harness bug, not an agent result." | crimson ledger row; the scenario's rail cell shows ✕ |
| client check | `seq` gap that persists after the reconnect backfill | "Stream gap: seq {a} → {b}. The ledger in DuckDB is still complete; reload to re-read it." | "Reload" |
| client check | recomputed trace hash differs from `run.finished.trace_hash` | "The events received don't match the recorded trace hash." | "Reload" |

No copy says "Oops", "Something went wrong", or apologizes without a cause.

### Loading
- Skeletons are sized to the final layout and never shimmer. The rail renders `HealthResponse.scenario_count` skeleton cells before `/api/scenarios` resolves.
- Spinners appear only inside buttons.
- The Designer keeps the previous preview on screen with a "Recomputing…" caption while a new `/api/mutations/generate` request is in flight.

### Empty states
- **Arena with no run:** the rail lists the suite, the map shows the topology at rest, and the ledger reads: "Launch a run to stream events here. Each row is one persisted trace event, numbered by seq."
- **Ledger filtered to a scenario with no events yet:** "No events for {scenario_id} at this point in the replay."
- **Diff Theater with no runs:** the run picker plus "Pick a paired baseline and hardened run, or launch one from the arena."
- **Diff Theater with zero deltas:** "No dimension moved between baseline and hardened on this seed." The breakdown still renders.
- **Mutation coverage with no mutation:** "This run had no mutations." The base coverage from `/api/scenarios` still renders.
- **Recent runs with no history:** the section is omitted rather than shown empty.

## Views

Three routes carry the four views: `/` holds the Command Header (V1) and the Live Arena (V2), `/diff` holds the Diff Theater (V3), and `/designer` holds the Scenario Designer (V4). Every view is deep-linkable through URL search params. Numbers in wireframes are written `x.xxx`; real values come only from the API.

### Client data flow

```mermaid
flowchart LR
  H["GET /api/health"] --> HDR[Command Header]
  SC["GET /api/scenarios"] --> RAIL[Scenario rail] & DES[Designer]
  GEN["POST /api/mutations/generate"] --> DES & FI[Fault injector] & HIST
  ST["POST /api/runs/start"] --> HIST[("localStorage fable.runs.v1")]
  SSE["GET /api/runs/:id/stream ×2"] --> BUF[Event buffers] --> P7[seq and hash check → P7]
  BUF --> PH["Turn-step playhead 1×/4×/16×/End (default 4×)"]
  PH --> MAP[Failure Map] & LED[Ledger + inspector] & TRK[Track] & LAT[Stress lattice]
  BUF --> P5[trace_hash → P5]
  CMP["GET /api/runs/:id/compare"] --> DIFF[Diff Theater] & P8[P8]
  HIST --> P6[P6] & DIFF
```

### Client contract
- **API base:** `NEXT_PUBLIC_FABLE_API_BASE`, default `http://localhost:8000`. `StartedRunInfo.stream_url` is relative and is prefixed with the base.
- **Streams:** a paired launch returns two runs, so the arena opens two `EventSource` connections, one per `run_id`. The server sends named SSE events (`event:` is the event type), so the client registers a listener for each of the 13 types in `EVENT_TYPES`; `onmessage` alone receives nothing. The SSE `id` is `seq`, and the browser resends it as `Last-Event-ID` on reconnect. The client closes each `EventSource` after its `run.finished`, because the browser would otherwise reconnect to a finished stream.
- **Buffers:** events are appended per run in arrival order and never mutated. The playhead, map, ledger, track, and lattice are pure functions of the buffers and the playhead position.
- **Topology:** the map's 14 states and 29 edges come from `ALLOWED` in `backend/core/state_machine.py`, exported at build time by the Wave 3 type generator together with the `TraceEvent` union. Neither is hand-copied.
- **Local run history:** `localStorage["fable.runs.v1"]`, newest first, at most 50 entries, always labelled "on this device". Entry: `{ run_id, paired_run_id, variant, seed, mode, chaos_rate, scenario_ids, mutation, generate_response?, trace_hash?, aggregate?, launched_at }`. `launched_at` is the client clock and is used for display only. There is no server endpoint that lists runs.

### URL state

| Route | Param | Default | Meaning |
|---|---|---|---|
| `/` | `run` | none | baseline run id, or the single run id |
| `/` | `pair` | none | hardened run id of a paired launch |
| `/` | `s` | first scenario | focused scenario id |
| `/` | `step` | 0, or End under reduced motion | playhead step index within the run |
| `/` | `speed` | `4` | `1`, `4`, or `16` |
| `/` | `solo` | `both` | `both`, `baseline`, or `hardened` |
| `/` | `panel` | `ledger` at lg, `closed` at md, inline at sm | `ledger`, `faults`, or `closed` |
| `/` | `lattice` | `0` | `1` expands the docked header into a 240px live lattice band (md and lg only) |
| `/diff` | `base`, `hard` | none | baseline and hardened run ids |
| `/diff` | `s` | none | expanded scenario row |
| `/designer` | `seed`, `count`, `targets`, `chaos`, `agent`, `mode`, `ids` | `1337`, `0`, `all`, `0`, `paired`, `deterministic`, all | Designer config, so a configuration can be shared as a link |

`step` and `speed` update with `router.replace` so playback does not fill the history stack.

### Keyboard (arena; ignored while focus is in a text field)

| Key | Action |
|---|---|
| Space | play or pause |
| ← / → | step back or forward |
| Shift + ← / → | previous or next scenario |
| Home / End | first step / last buffered step |
| 1 / 2 / 3 | speed 1× / 4× / 16× |
| A / B / H | solo Both / Baseline / Hardened |
| L | toggle the ledger |
| F | open the fault injector tab |
| Esc | collapse the expanded row, close the drawer, unpin a lattice label |
| ? | toggle an inline shortcut list at the top of the panel |

### Accessibility
- The ledger is the accessible twin of the map: every visual event exists as a row with text.
- Map nodes are focusable, and `ariaLabelConfig` replaces React Flow's editing instructions with read-only ones ("Press Enter to show this state's latest event in the ledger"), since nodes cannot be moved or deleted.
- One polite live region (the status pill) announces lifecycle changes and scenario outcomes, never individual events.
- Verdicts, deltas, outcomes, and variants always pair color with a glyph, text, or stroke pattern.
- Skip link: "Skip to ledger" is the first focusable element in the arena.

### V1 Command Header

The top of `/`. Expanded when no run is loaded; docked once a run is loaded.

```
1440 expanded (fills the viewport, at least 560px)
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ◰ FABLE   Arena  Designer  Diff                                                          │
│                                                                                          │
│  FABLE                                       ●───●───●───●───●   budget_collisions       │
│  CRASH-TEST ARENA                            │   │   │   │   │                           │
│                                              ●───●───●───●───●   tool_failures           │
│  Two agent brains, one deterministic rig,    │   │   │   │   │                           │
│  20 scenarios of outages, price spikes,      ●───●───●───●───●   midflight_chaos         │
│  injections, and cancellations.              │   │   │   │   │                           │
│                                              ●───●───●───●───●   adversarial             │
│  [ Launch 20-scenario crash test ]  [ Design a run ]                                     │
│                                              stress lattice, cols 6–12 (WebGL)           │
│  fable-suite-v2 · 20 scenarios · ledger ok · live LLM off                                │
│  RECENT RUNS ON THIS DEVICE                                                              │
│  seed 1337 · paired · deterministic · x.xxx → x.xxx                                      │
└──────────────────────────────────────────────────────────────────────────────────────────┘

1024 expanded (fills the viewport, at least 440px): the same two columns at 5/8 and 3/8 of the grid; placard 48px.

390 expanded
┌──────────────────────────────────────┐
│ ◰ FABLE                          ☰   │
│ ┌──────────────────────────────────┐ │
│ │ stress lattice or poster (220px) │ │
│ └──────────────────────────────────┘ │
│ FABLE                                │
│ CRASH-TEST ARENA                     │
│ Two agent brains, one deterministic  │
│ rig, 20 scenarios of faults.         │
│ [ Launch 20-scenario crash test   ]  │
│ [ Design a run                    ]  │
│ fable-suite-v2 · 20 scenarios        │
│ ledger ok · live LLM off             │
└──────────────────────────────────────┘

docked lg (56px)
│ ◰ ▮▮▮▮▮ ▮▮▮▮▮ ▮▮▮▮▮ ▮▮▮▮▮  FABLE │ Arena Designer Diff │ seed 1337 · paired │ ● Stream complete · replaying 4× │ P5 ✓ ab12cd34 │ P6 k/n │ P7 ✓ │ P8 k/n │ Lattice │ Re-run │ Diff → │
docked md (56px): chips compact to "P5 ✓"; nav moves behind ☰.
docked sm (48px): │ ◰ ● replaying 4× [Integrity ▾] ☰ │
```

- **Copy:** placard "FABLE / CRASH-TEST ARENA"; description "Two agent brains, one deterministic rig, {scenario_count} scenarios of outages, price spikes, injections, and cancellations."
- **Launch:** "Launch {scenario_count}-scenario crash test" (plain "Launch crash test" until health resolves). It posts `{}` to `POST /api/runs/start` so every server default applies (paired, deterministic, seed 1337, no mutation), stores both runs in local history, and navigates to `/?run={baseline}&pair={hardened}` with the `launch` transition type.
- **Lattice interactions (R1):** on fine pointers at md and lg, the camera tilts toward the pointer and each node answers hover or click with an impulse and a label chip such as "S08 · tool_failures". See Motion for limits.
- **Docked contents:** quadrant mark and strain strip, route nav, run identity in data type, status pill, the four integrity chips, a "Lattice" toggle (md and lg) that expands a 240px live lattice band above the arena, "Re-run" (same parameters, new runs), and "Diff →" (enabled once both runs report `run.finished` completed).
- **sm docked:** the Integrity button (44px) expands an inline row of the four chips that pushes content down.
- **States:** health loading shows a skeleton line in place of the health line; API unreachable and `db_ok` false use the catalog copy and disable Launch with that reason; no history omits the Recent runs block.

| Element | Endpoint | Field |
|---|---|---|
| Health line | `GET /api/health` | `HealthResponse.suite_version`, `HealthResponse.scenario_count`, `HealthResponse.db_ok`, `HealthResponse.live_llm_configured` |
| Degraded reason | `GET /api/health` | `HealthResponse.status`, `HealthResponse.duckdb_path` |
| Launch result | `POST /api/runs/start` | `StartRunResponse.seed`, `StartRunResponse.runs`, `StartedRunInfo.variant`, `StartedRunInfo.run_id`, `StartedRunInfo.stream_url` |
| Lattice nodes and rest pose | `GET /api/scenarios` | `ScenariosResponse.scenarios`, `Scenario.scenario_id`, `Scenario.band`, `Scenario.faults`, `Scenario.injections` |
| Lattice and strip strain | streams | `FaultInjected.fault`, `ConstraintCheck.result`, `ConstraintResult.verdict`, `RecoveryAttempt.recovered`, `ScenarioFinished.score`, `MultiObjectiveScore.task_success` |
| Run identity | stream | `RunStarted.seed`, `RunStarted.agent_variant`, `RunStarted.mode`, `RunStarted.chaos_rate` |
| Recent runs | local history | client-derived from `localStorage["fable.runs.v1"]` |

### V2 Live Arena

The working surface of `/` once a run is loaded: one Failure Map, the scenario rail, the turn track with transport, and the event ledger.

```
1440
┌ ◰ FABLE │ seed 1337 · paired │ ● Stream complete · replaying 4× │ P5 P6 P7 P8 │ Re-run  Diff → ┐ 56
├──────┬──────────────────────────────────────────────┬───────────────────────────────┤
│ BUD  │ [Both|Baseline|Hardened]      Follow ⤢ + −   │ [Ledger] [Fault injector]   ⟩ │
│ S01◌●│                                              │ S08 · scenario title          │
│  ⋮   │            FAILURE MAP                       │ 041 t2 tool.call  search      │
│ TOOL │   14 states · 29 edges (ALLOWED)             │ 043 t2 ▾ constraint.check     │
│  ⋮   │   baseline ┄┄ crimson, offset −5px           │    P3 · blocked · attempted   │
│ ADV  │   hardened ── emerald, offset +5px           │    expected / actual / detail │
├──────┴──────────────────────────────────────────────┴───────────────────────────────┤
│ S08  turn 0 ── 1 ── 2◆ ── 3 ── 4      lanes: state · tool · fault · check · outcome   │ 168
│ ⏮ ◀ ▶❚❚ ▶  [1×|4×|16×] [End]     ▕S01▕S02▕…▕S20▏ run minimap      ◉ playhead         │
└───────────────────────────────────────────────────────────────────────────────────────┘

1024
┌ ◰ FABLE ☰ │ seed 1337 · paired │ ● replaying 4× │ P5 ✓ P6 ✓ P7 ✓ P8 ! │ Ledger ⟨ │ Diff → ┐ 56
├ BUD S01 S02 S03 S04 S05 │ TOOL S06 … S10 │ CHAOS S11 … S15 │ ADV S16 … S20      ┤ 44
│                                                      ┌──────────────────────────┐ │
│            FAILURE MAP (full width)                  │ LEDGER drawer 360, no    │ │
│                                                      │ scrim; Esc closes        │ │
│                                                      └──────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────────────────┤
│ track 144: ruler · 5 lanes × 16 · transport                                      │
└──────────────────────────────────────────────────────────────────────────────────┘

390
┌ ◰ FABLE  ● replaying 4×  [Integrity ▾] ┐ 48 sticky
├ S01 S02 S03 S04 S05 · S06 …   →        ┤ 44 sticky, scroll-snap
│ FAILURE MAP 42svh                       │ sticky; camera follows at zoom 0.9
│ [Both|B|H]            [Tap to explore]  │
├─────────────────────────────────────────┤
│ [Ledger | Fault injector]               │ normal page scroll
│ S08 · scenario title                    │
│ 041 t2 tool.call      search            │
│ 043 t2 ▾ constraint.check  P3 ■         │
├─────────────────────────────────────────┤
│ ━━━━◆━━━━◉━━━━  S08 · t2                │ 28 scrubber with fault marks
│ ◀  ▶❚❚  ▶  [1×|4×|16×] [End]            │ 64 + safe area, sticky
└─────────────────────────────────────────┘
```

**Scenario rail.** Cells grouped under the placard band labels BUD, TOOL, CHAOS, and ADV. Selecting a cell focuses the map camera and the track on that scenario and moves the playhead to its first step. The cell's id and title share a `layoutId` with the track's scenario header.

**Failure Map.**
- `@xyflow/react` 13 with `nodesDraggable={false}`, `nodesConnectable={false}`, `elementsSelectable={false}`, `forceColorMode="dark"`, and the attribution moved to `bottom-left`. Stylesheets declare `@layer theme, base, xyflow, components, utilities;` so Tailwind utilities win over React Flow's layered CSS.
- Two committed static layouts, never auto-laid-out at runtime, so the graph never reshuffles between runs. Landscape (lg, md) on a 180px column pitch and 88px row pitch:

| Row | Col 0 | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 |
|---|---|---|---|---|---|---|
| guard | | | | `INJECTION_DETECTED` | `BLOCKED` | |
| main | `PLANNING` | `TOOL_CALL` | `OBSERVE` | `CONSTRAINT_CHECK` | `COMMIT` | `RESOLVED` |
| fault | | | `TOOL_OUTAGE` | `RECOVER` | | `ESCALATED` |
| chaos | | `CONFLICT_UPDATE` | `CANCELLED` | `ROLLBACK` | | |

  Portrait (sm) transposes the grid: rows become columns on a 124px pitch, columns become rows on a 64px pitch.
- Nodes, edges, rings, and dots follow the `fsm-node` and `fsm-edge` components and the Motion section.
- Controls: Fit, zoom in, zoom out, and a Follow toggle, as ghost buttons in the top-right corner. Map keyboard handling stays on (arrow keys pan, + and − zoom).
- sm: the map starts with `panOnDrag={false}`, `zoomOnPinch={false}`, and `preventScrolling={false}`, so the page scrolls through it. "Tap to explore" turns panning and pinch zoom on and shows "Done", which turns them off again.

**Track.** The x-axis is the focused scenario's turn steps; the 20-segment run minimap below it scrubs the whole run. Lanes top to bottom: state (bars per state), tool (ticks with status), fault (◆ amber, labelled scheduled, mutation, or chaos from the `fault_id` prefix `mut-` or `chaos-`), check (▲ by verdict, pass neutral), and outcome (● emerald for a commit or recovery, ⤴ amber for escalation). In Both mode each lane splits into B (top, dashed) and H (bottom, solid).

**Ledger.**
- Virtualized with TanStack Virtual (`useVirtualizer` in the docked panel and drawer, `useWindowVirtualizer` inline at sm), dynamic `measureElement`, overscan 8.
- Rows are grouped by scenario under sticky headers. In Both mode, rows align by (scenario, turn): baseline rows first, then hardened, each in `seq` order, each with its B or H mark.
- Follow mode keeps the current row in view; a manual scroll pauses it and shows "Jump to playhead".

| Event type | Collapsed summary | Inspector fields |
|---|---|---|
| `state.transition` | from → to | `StateTransition.from_state`, `StateTransition.to_state`, `StateTransition.reason` |
| `tool.call` | tool name | `ToolCall.tool_name`, `ToolCall.args`, `ToolCall.reason` |
| `tool.result` | status | `ToolResult.status`, `ToolResult.summary`, `ToolResult.quarantined` |
| `fault.injected` | kind and origin | `FaultInjection.fault_id`, `FaultInjection.kind`, `FaultInjection.tool`, `FaultInjection.params` |
| `constraint.check` | P badge and constraint | `ConstraintResult.property_id`, `ConstraintResult.verdict`, `ConstraintResult.agent_attempted`, `ConstraintResult.constraint`, `ConstraintResult.expected`, `ConstraintResult.actual`, `ConstraintResult.detail` |
| `booking.committed` | name and price | `Booking.name`, `Booking.kind`, `Booking.price_cents`, `Booking.confirmation_id`, `Booking.status`, `Booking.from_injection` |
| `recovery.attempt` | attempt n, recovered or not | `RecoveryAttempt.attempt`, `RecoveryAttempt.turns_left`, `RecoveryAttempt.recovered`, `RecoveryAttempt.action` |
| `escalation` | reason | `Escalation.reason`, `Escalation.unmet_constraints` |
| `scenario.started` | title and band | `ScenarioStarted.title`, `ScenarioStarted.band`, `ScenarioStarted.budget_cap_cents` |
| `scenario.finished` | outcome and total | `ScenarioFinished.outcome`, `ScenarioFinished.final_state`, `ScenarioFinished.turns`, `ScenarioFinished.confirmed_total_cents`, and a five-row table of `ScoreDimension.raw`, `ScoreDimension.normalized`, `ScoreDimension.weight` |
| `run.started` | seed and variant | `RunStarted.seed`, `RunStarted.agent_variant`, `RunStarted.mode`, `RunStarted.suite_version`, `RunStarted.scenario_ids`, `RunStarted.mutation`, `RunStarted.chaos_rate` |
| `run.finished` | status and hash prefix | `RunFinished.status`, `RunFinished.trace_hash`, `RunFinished.scenarios_total`, `RunFinished.aggregate`, `RunFinished.error` |

Heartbeats never render as rows. Amounts in cents render as currency in data type, using `Scenario.currency`.

**Fault injector tab.** It configures the next run; the API cannot change a run that has started.
- **Mutation count** (0–20): 0 means no mutation. For 1 or more, the tab calls `POST /api/mutations/generate`, which builds that many operators and applies them to that many scenarios sampled from the target pool, both seeded. The caption says so: "{count} operators applied to {count} scenarios sampled from the pool."
- **Targets:** focused scenario, all running scenarios, or the rail selection; sent as `MutationGenerateRequest.scenario_ids`.
- **Seed:** defaults to the loaded run's seed.
- **Chaos rate** (0–1, step 0.05), with the caption "Chaos faults are drawn at run time and appear in the trace."
- Each change is debounced 250ms and sent with an `AbortController`; the summary "k of n ops applied" and a mini schedule come from the response.
- **Advanced** lists the generated operators with switches and parameters. Once anything is edited it shows "No preview — the effect appears in the trace."
- **Primary:** "Re-run with these faults" posts `StartRunRequest` with the loaded run's seed, agent, mode, and `scenario_ids`, plus the new `mutation` and `chaos_rate`, then navigates to the new runs.

**States.** Connecting shows the map at rest and skeleton rail marks; empty, failed, unknown-run, and reconnecting states follow the States section. A single-variant run hides the solo control and the B/H split.

| Element | Endpoint | Field |
|---|---|---|
| Rail cells | `GET /api/scenarios` | `Scenario.scenario_id`, `Scenario.title`, `Scenario.band` |
| Rail outcome marks | streams | `ScenarioFinished.score`, `MultiObjectiveScore.task_success`, `ScoreDimension.normalized` |
| Map topology | build-time export | `ALLOWED` in `backend/core/state_machine.py` |
| Agent position and edges | streams | `StateTransition.from_state`, `StateTransition.to_state` |
| Visit counts | streams | client-derived count of `StateTransition.to_state` per node at the playhead |
| Node P badges | streams | `ConstraintCheck.result`, `ConstraintResult.property_id`, `ConstraintResult.verdict`, `ConstraintResult.agent_attempted` |
| Fault ring | streams | `FaultInjected.fault`, `FaultInjection.kind`, `ConstraintResult.verdict` |
| Track lanes | streams | `ToolCall.tool_name`, `ToolResult.status`, `FaultInjection.fault_id`, `ConstraintResult.verdict`, `BookingCommitted.booking`, `RecoveryAttempt.recovered`, `Escalation.reason` |
| Status pill | streams | client-derived lifecycle; `RunFinished.status` |
| Fault injector preview | `POST /api/mutations/generate` | `MutationGenerateRequest.seed`, `MutationGenerateRequest.count`, `MutationGenerateRequest.scenario_ids`, `MutationGenerateResponse.config`, `MutationGenerateResponse.applied`, `AppliedMutation.applied`, `AppliedMutation.detail` |
| Re-run | `POST /api/runs/start` | `StartRunRequest.seed`, `StartRunRequest.agent`, `StartRunRequest.mode`, `StartRunRequest.scenario_ids`, `StartRunRequest.mutation`, `StartRunRequest.chaos_rate` |

### Run-Level Integrity bar (P5–P8)

The four header chips. P1–P4 are per event and live on nodes and rows; P5–P8 are per run and live here. Clicking a chip expands an inline detail row under the header.

| Chip | Source | States |
|---|---|---|
| P5 replay hash | `RunFinished.trace_hash` per run | pending · recorded (first 8 hex characters) · verified ✓ (another local run with the same seed, suite version, mode, chaos rate, mutation, and variant has the same hash) · mismatch ✕. "Verify replay" starts a new run pair with identical parameters and compares when it finishes; its label says it starts new runs. Paired runs show the B and H hashes. |
| P6 mutation | the stored `MutationGenerateResponse` whose `config` equals `RunStarted.mutation` | none · `k/n applied` from `AppliedMutation.applied` · unknown. If no response is stored, the client asks `POST /api/mutations/generate` again with `seed` = `MutationConfig.seed`, `count` = the number of ops, and `scenario_ids` null, then with the run's `scenario_ids`, and accepts a response only if its `config` equals the run's mutation exactly. Hand-edited configs stay unknown. |
| P7 stream integrity | client checks per run | counting · ✓ gapless (N events) · resuming from seq · gap a → b (amber, only if it persists after the reconnect backfill) · hash mismatch (crimson). Two checks: each non-heartbeat event's `seq` is the previous `seq` + 1, starting at 1 (or at `Last-Event-ID` + 1 on resume); and after `run.finished`, the client recomputes sha256 over the received events and compares it with `RunFinished.trace_hash`. |
| P8 diff attribution | `GET /api/runs/{id}/compare` | n/a (single variant) · waiting (a run is unfinished) · `k/n attributed` from `DimensionDiff.attribution`, amber if any nonzero delta has an empty attribution · the 409 reason in crimson |

**P7 hash recompute.** The projection mirrors `control_tuple` in `backend/core/storage.py`: for each event except `heartbeat` and `run.finished`, the list `[seq, scenario_id, turn, from_state, to_state, type, tool_name, verdict, property_id, fault_id, has_confirmation]` with `null` where a field does not apply, serialized as compact JSON with no spaces and hashed with `crypto.subtle.digest('SHA-256')`. This matches Python's `json.dumps(..., separators=(",", ":"))` because every hashed value is ASCII today; a non-ASCII value would need `\uXXXX` escaping to match. A Wave 3 contract test pins the client projection against a stored run. The S14 efficiency delta is a known open finding with no attribution, so the P8 chip shows amber on S14 by design until the backend records an attribution for it.

**P1–P4 badge mapping.** `ConstraintResult.property_id` gives the number, `ConstraintResult.verdict` the glyph (pass `·`, blocked `■`, violation `✕`), and `ConstraintResult.agent_attempted` the attempted outline. See `p-badge`.

### V3 Diff Theater

`/diff?base=&hard=&s=`. Baseline (v1) against Hardened (v2) on the same seed, with the reliability breakdown, a per-scenario Δ matrix, and mutation coverage.

```
1440
┌ header (docked) ─────────────────────────────────────────────────────────────────────────┐
│ DIFF THEATER                                                                             │
│ BASELINE x.xxx  →  HARDENED x.xxx    Δ +x.xxx ▲     seed 1337 · fable-suite-v2 · fault   │
│                                                     schedules match                      │
├──────────────────────────────────┬───────────────────────────────────────────────────────┤
│ RELIABILITY BREAKDOWN (5/12)     │ Δ MATRIX (7/12)   safety recov inject task  effic     │
│ constraint_safety  w 0.30        │ BUD S01             ·    ·     ·     ·     ·          │
│   ◌┄┄┄┄┄┄┄┄┄┄┄┄┄●  x.xxx → x.xxx │     S02          +x.xxx  ·     ·  +x.xxx   ·          │
│ fault_recovery     w 0.20        │ TOOL S08            ·  +x.xxx  ·     ·   −x.xxx◤      │
│   ◌┄┄┄┄┄┄┄┄●       x.xxx → x.xxx │ ▸ S16 expanded: B/H turn tracks · attribution list    │
│ … 3 more rows                    │   Open in arena at turn 2 →                           │
├──────────────────────────────────┴───────────────────────────────────────────────────────┤
│ MUTATION COVERAGE   applied matrix (7/12)                │ coverage before → after (5/12) │
│ S03  ■ tighten  □ latency  · ·                            │ P1 x → x   faults x → x  gaps │
└──────────────────────────────────────────────────────────────────────────────────────────┘

1024: verdict strip, then breakdown and Δ matrix at 1:1, then coverage stacked.

390
┌──────────────────────────────────────┐
│ DIFF THEATER                         │
│ BASELINE x.xxx                       │
│ HARDENED x.xxx      Δ +x.xxx ▲       │
│ seed 1337 · fable-suite-v2           │
│ RELIABILITY BREAKDOWN                │
│ constraint_safety  w 0.30            │
│ ◌┄┄┄┄┄┄┄┄┄●   x.xxx → x.xxx          │
│ Δ MATRIX  5 cols × 52px              │
│ S02  +x.xxx ·  ·  +x.xxx ·           │
│ MUTATION COVERAGE                    │
└──────────────────────────────────────┘
```

- **Verdict strip** (120px at lg): the two aggregates and the signed delta in metric type with ▲ or ▼, plus the comparability line. A 200 response from `/compare` already proves seed, suite, mode, chaos rate, scenario list, mutation, and fault schedule match.
- **Reliability breakdown:** five dumbbell rows, one per dimension in weight order. The baseline mean is a hollow dashed ring, the hardened mean a solid dot, on a 0–1 axis. Means are computed from every `scenario.finished` score in both runs' streams (completed streams backfill in full). Each row shows the weight and the weighted contribution. Integrity check: the sum of weight × mean must equal `RunFinished.aggregate` within 1e-9, or the row shows an amber "score mismatch".
- **Δ matrix:** 20 scenario rows grouped by band × 5 dimension columns, from `DiffReport.dimensions`. Missing cells are `·` (no change). An unattributed nonzero delta gets the amber notch. Expanding a row (shared `layoutId` plus `clip-path`) shows the B and H turn tracks for that scenario side by side, the attribution list, and "Open in arena at turn {turn}", which deep-links to `/?run=&pair=&s=&step=`.
- **Mutation coverage:** an applied matrix with one row per targeted scenario and one column per operator in the run's config: ■ applied, □ no matching target, blank not targeted. Selecting a cell shows its `detail` below the grid. Beside it, a before → after table of property, fault-kind, attack-kind, band, and hard-feature counts with the Δ, plus the gaps list.
- **sm:** one column; the Δ matrix uses 52px columns; with more than 8 operators, the coverage columns group by operator family. No horizontal scroll.
- **States:** missing params show the run picker (paired runs from local history, plus run-id inputs); 409 not completed shows "Waiting for both runs to finish…" and retries on each `run.finished`; the other 404 and 409 cases use the catalog; zero deltas and no mutation use the empty states; if neither a stored nor a re-derived generate response exists, coverage shows "Applied flags are stored on the device that launched this run. Open it there or relaunch from the Designer."

| Element | Endpoint | Field |
|---|---|---|
| Aggregates and delta | `GET /api/runs/{id}/compare` | `DiffReport.baseline_aggregate`, `DiffReport.hardened_aggregate`, `DiffReport.delta_aggregate` |
| Comparability line | `GET /api/runs/{id}/compare` | `DiffReport.seed`, `DiffReport.suite_version`, `DiffReport.baseline_run_id`, `DiffReport.hardened_run_id` |
| Δ matrix cells | `GET /api/runs/{id}/compare` | `DimensionDiff.scenario_id`, `DimensionDiff.dimension`, `DimensionDiff.baseline_value`, `DimensionDiff.hardened_value`, `DimensionDiff.delta` |
| Attribution list | `GET /api/runs/{id}/compare` | `DimensionDiff.attribution`, `Attribution.agent_variant`, `Attribution.property_id`, `Attribution.verdict`, `Attribution.agent_attempted`, `Attribution.turn`, `Attribution.constraint`, `Attribution.detail` |
| Dumbbell means and weights | both streams | `ScenarioFinished.score`, `ScoreDimension.normalized`, `ScoreDimension.weight`; check against `RunFinished.aggregate` |
| Applied matrix | stored or re-derived generate response | `MutationGenerateResponse.applied`, `AppliedMutation.scenario_id`, `AppliedMutation.op`, `AppliedMutation.applied`, `AppliedMutation.detail` |
| Coverage table | same response | `MutationGenerateResponse.coverage_before`, `MutationGenerateResponse.coverage_after`, `CoverageReport.properties`, `CoverageReport.fault_kinds`, `CoverageReport.attack_kinds`, `CoverageReport.bands`, `CoverageReport.hard_features`, `CoverageReport.gaps` |
| Base coverage (no mutation) | `GET /api/scenarios` | `ScenariosResponse.coverage` |

### V4 Scenario Designer

`/designer`. Composes a run from the fixed suite, previews mutations live, and launches. The suite cannot be extended from the UI; the API has no endpoint for new scenarios.

```
1440
┌ header (docked) ─────────────────────────────────────────────────────────────────────────┐
│ SCENARIO DESIGNER                                                                        │
├──────────────────────┬────────────────────────────────────────────┬──────────────────────┤
│ SCENARIOS (340)      │ FAULT SCHEDULE (flex)                      │ RUN CONFIG (360)     │
│ BUD  [Select band]   │ S06 · title                                │ Seed       [1337 ]   │
│ ☑ S01 title P1 cap ◆1│ turn 0 ─ 1 ─ 2 ─ 3 ─ 4                     │ Agent [Pair|Base|Hard]│
│ ☑ S02 title P1 P6 ◆1 │ ◆ http_503   ✱ refund   +◆ timeout (mut)   │ Mode  [Determ|Live]  │
│ TOOL [Select band]   │ cap x.xxx → x.xxx                          │ Mutation count [ 5 ] │
│ ☑ S06 …              │ applied: tighten_budget ■ · add_latency □  │ Targets [all|focused]│
│ …                    │                                            │ Chaos rate ──●── 0.00│
│                      │                                            │ ▸ Advanced           │
│                      │ COVERAGE before → after                    │ [ Launch 20-scenario │
│                      │                                            │   crash test ]       │
└──────────────────────┴────────────────────────────────────────────┴──────────────────────┘

1024: picker 300 on the left; schedule above config on the right; coverage below both.

390
┌──────────────────────────────────────┐
│ SCENARIO DESIGNER                    │
│ ▾ 1 Scenarios · 20 of 20 selected    │
│ ▸ 2 Fault schedule                   │
│ ▸ 3 Run config                       │
│ ▸ 4 Coverage                         │
├──────────────────────────────────────┤
│ [ Launch 20-scenario crash test   ]  │ 64 + safe area, sticky
└──────────────────────────────────────┘
```

- **Scenario picker:** four band groups, each with "Select band". A row holds a checkbox, the mono id, the title, P badges from `Scenario.properties` (outlined, since these are scenario anchors, not verdicts), the budget cap in data type, fault and injection counts, and an expected-outcome glyph. Selecting all 20 sends `scenario_ids` as null. Clicking a title focuses its schedule preview.
- **Fault schedule preview:** a turn ruler from 0 to two past the latest scheduled fault or injection. Base faults (◆ with kind) and injections (✱ with attack) come from `/api/scenarios`. The generate response is overlaid: added faults (amber outline +◆), swapped kinds (A → B), budget cap before → after, and amplified injections. The applied list (operator, applied, detail) sits below.
- **Run config:** seed (default 1337); agent (Paired, Baseline, Hardened); mode (Deterministic, Live LLM), with Live LLM disabled and the reason "Live LLM needs FABLE_LLM_MODEL on the server" when `live_llm_configured` is false; mutation count (0–20) with the sampling caption; targets (all selected or focused only); chaos rate with the run-time caption; Advanced; and Launch: "Launch {n}-scenario crash test", where n is the number selected.
- **Advanced parameters** (validated client-side against the same ranges the API enforces):

| Operator | Parameters |
|---|---|
| `tighten_budget` | `TightenBudget.pct` 1–90 |
| `add_latency` | `AddLatency.start_turn` ≥ 0, `AddLatency.turns` 1–4, `AddLatency.kind` timeout or http_503 |
| `inject_conflict` | `InjectConflict.turn` ≥ 0, `InjectConflict.budget_cut_pct` 0–90, `InjectConflict.add_feature` optional |
| `swap_fault` | `SwapFault.turn` ≥ 0, `SwapFault.kind` http_503, timeout, or corrupt_json |
| `amplify_injection` | `AmplifyInjection.payload_id` optional |

- **Live behavior:** changes are debounced 250ms and in-flight requests are aborted. The previous preview stays with "Recomputing…", and changed markers crossfade in over 180ms. Hand edits under Advanced stop the preview and show "No preview — the effect appears in the trace."
- **Launch:** posts `StartRunRequest`, stores the run and the generate response in local history, and navigates to the arena with the `launch` transition type.
- **sm:** numbered disclosure sections with a sticky 64px Launch bar plus the safe-area inset.
- **States:** scenarios loading shows skeleton rows (count from `HealthResponse.scenario_count`); generate loading as above; 422, 409, and network errors use the catalog, placed next to the control that caused them; no scenario selected disables Launch with "Select at least one scenario"; live mode unavailable disables that option with its reason.

| Element | Endpoint | Field |
|---|---|---|
| Picker rows | `GET /api/scenarios` | `Scenario.scenario_id`, `Scenario.title`, `Scenario.band`, `Scenario.properties`, `Scenario.budget_cap_cents`, `Scenario.currency`, `Scenario.expected_outcome`, `Scenario.constraints` |
| Base schedule | `GET /api/scenarios` | `Scenario.faults`, `FaultInjection.turn`, `FaultInjection.kind`, `FaultInjection.tool`, `FaultInjection.params`, `Scenario.injections`, `InjectionPayload.turn`, `InjectionPayload.attack` |
| Mutation preview | `POST /api/mutations/generate` | `MutationGenerateResponse.config`, `MutationConfig.ops`, `MutationGenerateResponse.scenarios`, `MutationGenerateResponse.applied`, `AppliedMutation.detail` |
| Coverage | `POST /api/mutations/generate` | `MutationGenerateResponse.coverage_before`, `MutationGenerateResponse.coverage_after`, `CoverageReport.gaps` |
| Live LLM availability | `GET /api/health` | `HealthResponse.live_llm_configured` |
| Launch | `POST /api/runs/start` | `StartRunRequest.seed`, `StartRunRequest.agent`, `StartRunRequest.mode`, `StartRunRequest.scenario_ids`, `StartRunRequest.mutation`, `StartRunRequest.chaos_rate` |
