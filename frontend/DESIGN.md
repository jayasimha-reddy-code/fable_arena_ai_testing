---
name: FABLE
description: Crash-test AI agents before they break reality. A Naive agent (v1) and a Hardened agent (v2) run the same 20 real travel disasters side by side, with every event on the record.
colors:
  canvas: "#F7F8FC"
  surface: "#FFFFFF"
  surface-sunken: "#F1F3F9"
  surface-strong: "#E8EBF3"
  line: "#E6E8F0"
  line-strong: "#D3D8E4"
  control-edge: "#8A93A6"
  ink-primary: "#0F172A"
  ink-strong: "#020617"
  ink-secondary: "#475569"
  ink-tertiary: "#5E6B82"
  rose: "#F43F5E"
  rose-tint: "#FFF1F2"
  rose-ink: "#BE123C"
  amber: "#F59E0B"
  amber-tint: "#FFFBEB"
  amber-ink: "#B45309"
  indigo: "#6366F1"
  indigo-tint: "#EEF2FF"
  indigo-ink: "#4338CA"
  cyan: "#0EA5E9"
  cyan-tint: "#F0F9FF"
  cyan-ink: "#0369A1"
  emerald: "#10B981"
  emerald-tint: "#ECFDF5"
  emerald-ink: "#047857"
  topology: "#CBD5E1"
typography:
  hero:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "clamp(40px, 5vw, 72px)"
    fontWeight: 800
    lineHeight: "1.02"
    letterSpacing: "-0.035em"
  display:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: "48px"
    letterSpacing: "-0.03em"
  lede:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: "30px"
  lede-sm:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "27px"
  wordmark:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: "20px"
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: "28px"
    letterSpacing: "-0.02em"
  title:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  body-prose:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "25px"
  band:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "18px"
  label:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: "16px"
  caption:
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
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
    letterSpacing: "-0.03em"
    fontFeature: "'tnum' 1, 'zero' 1"
  micro:
    fontFamily: "'JetBrains Mono', ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    fontFeature: "'tnum' 1, 'zero' 1"
rounded:
  track: "2px"
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "18px"
  xl: "24px"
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
  5xl: "96px"
components:
  button-hero:
    backgroundColor: "linear-gradient(180deg, {colors.indigo}, {colors.indigo-ink})"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.full}"
    padding: "0 28px"
    height: "56px"
  button-primary:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.full}"
    padding: "0 18px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "40px"
  button-ghost:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: "0 12px"
    height: "32px"
  button-disabled:
    backgroundColor: "{colors.surface-strong}"
    textColor: "{colors.ink-tertiary}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "24px"
  nav-glass:
    backgroundColor: "rgba(255, 255, 255, 0.74)"
    rounded: "{rounded.full}"
    height: "52px"
  nav-tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.full}"
    height: "36px"
  status-pill-live:
    backgroundColor: "{colors.indigo-tint}"
    textColor: "{colors.indigo-ink}"
    rounded: "{rounded.full}"
    height: "32px"
  integrity-chip-ok:
    backgroundColor: "{colors.emerald-tint}"
    textColor: "{colors.emerald-ink}"
    rounded: "{rounded.full}"
    height: "32px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    height: "36px"
---

# Design System: FABLE

## Overview

**North Star: "The Luminous Crash-Test Studio."** FABLE is a bright, daylight lab where AI agents are crash-tested in public. A first-time visitor (a hackathon judge, a product manager, a curious engineer) should understand what they are looking at within five seconds: two agents, the same disasters, one breaks and one holds, and the proof is on the record.

The world is porcelain and white: a warm canvas, crisp white cards with a subtle border and soft ambient elevation, and deep slate ink. Color is semantic and generous. Each of the five color families owns exactly one meaning across every view, so a rose sphere on the landing page, a rose rail cell in the arena and a rose delta in the report all say "budget collision or baseline failure". Soft aurora light sits only behind the hero and the verdict banners. Motion is fluid and stitched: route changes rise into place, tabs slide on a shared pill, cards lift on hover, and the landing sculpture floats.

The landing page is Persuade mode: a full-viewport editorial hero with a studio-lit 3D sculpture of the 20 real scenarios. The arena, the Fault Lab and the Comparison Report are Operate mode: the same palette and type, applied with precision and restraint so the trace stays readable.

**Key characteristics:**
- Porcelain canvas, white cards, deep slate ink, five semantic color families.
- Plus Jakarta Sans for every word; JetBrains Mono with tabular figures only for scores, hashes, seeds and ids.
- lucide-react icons everywhere; no Unicode glyph stands in for an icon.
- `motion/react` springs for state changes, shared `layoutId` pills, a hover lift on cards, and a page entry on every route.
- A React Three Fiber sculpture on the landing page with an SVG twin for reduced motion and clients without WebGL.

## Colors

All colors are CSS custom properties on `:root` in `frontend/app/globals.css`, mapped into Tailwind through `@theme inline`. Tailwind's default palette is removed (`--color-*: initial`), so a component can only use a token. Raw values live in `globals.css` and nowhere else; the 3D scene reads its colors from the same custom properties at mount.

### Neutrals

- **Canvas** (`canvas`, #F7F8FC): the page. Warm porcelain, never pure white, so cards read as raised.
- **Surface** (`surface`, #FFFFFF): cards, the run bar, panels, inputs.
- **Surface sunken** (`surface-sunken`, #F1F3F9): wells inside a card, segmented tracks, hover layers.
- **Surface strong** (`surface-strong`, #E8EBF3): pressed fills, skeletons, disabled buttons.
- **Line** (`line`, #E6E8F0): the default 1px card and divider border.
- **Line strong** (`line-strong`, #D3D8E4): secondary button borders, terminal-state rings, tracks.
- **Topology** (`topology`, #CBD5E1): the resting edges of the State Flow Map, drawn at 12% opacity so only traversed paths read.
- **Control edge** (`control-edge`, #8A93A6): input borders, the only border that must reach 3:1 against white.
- **Ink primary** (`ink-primary`, #0F172A): headings, body, primary buttons.
- **Ink strong** (`ink-strong`, #020617): reserved for maximum emphasis.
- **Ink secondary** (`ink-secondary`, #475569): supporting copy, ledes, inactive tabs.
- **Ink tertiary** (`ink-tertiary`, #5E6B82): captions, ids, placeholders. Still 4.5:1 on canvas, surface and surface sunken.

### Semantic families

Each family has a bright **base** for fills, strokes, dots and the 3D scene, a **tint** for washes, and a deep **ink** for text on the tint or on white.

| Family | Base | Tint | Ink | Owns |
|---|---|---|---|---|
| Coral Rose | `rose` #F43F5E | `rose-tint` #FFF1F2 | `rose-ink` #BE123C | Budget collisions, baseline (v1) failures, violations |
| Vibrant Amber | `amber` #F59E0B | `amber-tint` #FFFBEB | `amber-ink` #B45309 | Tool outages, injected chaos faults, blocked attempts, warnings |
| Electric Indigo | `indigo` #6366F1 | `indigo-tint` #EEF2FF | `indigo-ink` #4338CA | Mid-flight chaos, the active agent, live state, focus rings, the hero CTA |
| Sky Cyan | `cyan` #0EA5E9 | `cyan-tint` #F0F9FF | `cyan-ink` #0369A1 | The adversarial track and the prompt-injection shield |
| Luminous Emerald | `emerald` #10B981 | `emerald-tint` #ECFDF5 | `emerald-ink` #047857 | Hardened (v2) recovery, verified safety, passing integrity |

### Track mapping

| Band | Label | Family | Icon |
|---|---|---|---|
| `budget_collisions` | Budget Traps | rose | `Wallet` |
| `tool_failures` | Tool Outages | amber | `ServerCrash` |
| `midflight_chaos` | Mid-Flight Chaos | indigo | `PlaneTakeoff` |
| `adversarial` | Prompt Injections | cyan | `ShieldAlert` |

### Verified text pairings

Checked by `frontend/tests/theme.test.ts`: every ink token is at least 4.5:1 on canvas, surface and surface sunken; every family ink is at least 4.5:1 on its own tint and on white; control edge is at least 3:1 on white.

### Named Rules

**The One Meaning Rule.** A family means the same thing on every screen. Never borrow rose for decoration or emerald for a neutral success toast that is not about the Hardened agent or a verified check.

**The Ink On Tint Rule.** Text on a tint uses that family's ink shade, never the bright base and never gray.

**The Aurora Budget Rule.** Aurora light (`.aurora`, `.aurora-verdict`) appears only behind the landing hero and the verdict banners. Every other surface is flat white or porcelain.

**The Color Is Never Alone Rule.** Verdicts, deltas, outcomes and agent variants always pair color with a lucide icon, a word, or a stroke pattern (baseline dashed, hardened solid), because rose and emerald are a red-green pair.

## Typography

**UI and display:** Plus Jakarta Sans 400 to 800, loaded with `next/font/google` (`--font-jakarta`).
**Data:** JetBrains Mono 400 and 500 with `'tnum' 1, 'zero' 1` (`--font-jetbrains-mono`).

The root is 14px and spacing is a 4px grid in px, so DESIGN.md sizes hold exactly.

### Hierarchy

- **Hero** (`.type-hero`, 800, clamp 40 to 72px, line-height 1.02, -0.035em): the landing headline only.
- **Display** (`.type-display`, 700, 32 / 40 / 44px at sm / md / lg, -0.03em): page and section titles.
- **Lede** (`.type-lede`, 17px, 19px at lg, 58ch): the plain-English line under a title.
- **Headline** (`.type-headline`, 700, 20px, -0.02em): card titles.
- **Title** (`.type-title`, 600, 15px): component titles, the nav wordmark.
- **Body** (`.type-body`, 14px) and **Body prose** (`.type-body-prose`, 16px, 68ch).
- **Band** (`.type-band`, 600, 13px): track names in the rail, picker and matrix, in sentence case.
- **Label** (`.type-label`, 600, 12px) and **Caption** (`.type-caption`, 500, 12px).
- **Data**, **Data strong**, **Micro** and **Metric**: JetBrains Mono, tabular.

### Named Rules

**The Numbers Are Mono Rule.** Every score, id, hash, seed and amount is set in JetBrains Mono with tabular figures. Words are never set in mono for flavor.

**The Sentence Case Rule.** No uppercase tracking-wide labels and no condensed faces. Labels read like speech: "Recent runs on this device", not "RECENT RUNS".

**The Tracking Floor Rule.** Display tracking sits between -0.02em and -0.035em and never past -0.04em.

## Iconography

lucide-react, one family, stroke 2 (2.25 for 10 to 12px status icons). Icons carry meaning together with a word; an icon-only control always has an `aria-label`.

| Meaning | Icon |
|---|---|
| P1-P4 pass, blocked, violation | `Check`, `Ban`, `X` |
| Outcome success, failure, invariant breach | `CircleCheck`, `CircleX`, `OctagonX` |
| Expected resolve, escalate | `CircleCheck`, `Hand` |
| Scheduled fault, injection payload | `Zap`, `ShieldAlert` |
| Mutation applied, no matching target | `SquareCheck`, `SquareDashed` |
| Score up, down, unchanged | `TrendingUp`, `TrendingDown`, `Minus` |
| Integrity ok, warn, fail, pending | `CircleCheck`, `CircleAlert`, `CircleX`, `LoaderCircle` |
| Transport | `SkipBack`, `StepBack`, `Play`, `Pause`, `StepForward` |
| Routes | `Radar` Live Arena, `FlaskConical` Fault Lab, `GitCompareArrows` Comparison Report |

The FABLE emblem is the one authored mark (`FableEmblem` in `components/ui/Icons.tsx`): an ink tile holding the agent core and one dot per track, the same composition as the landing sculpture.

## Layout

### Breakpoints

| Name | Range | Verified at |
|---|---|---|
| sm | 0 to 767px | 390px |
| md | 768 to 1279px | 1024px |
| lg | 1280px and up | 1440px |

### Shell

- **Floating glass nav:** a 52px pill (48px at sm) inset 12px from the top and 24px from the sides (8px at sm), max width 1320px, `--nav-h` 76px (64px at sm). Sticky from md. At sm it is sticky everywhere except the loaded arena, whose run bar and pinned map hold the top of the screen.
- **Landing:** the hero fills `100svh - var(--nav-h)` from md and reaches up under the nav so the glass frosts the aurora. Content max width 1320px with 20px (sm) and 32px (md, lg) gutters.
- **Arena:** from md the arena frame is one white card, 12px (md) or 16px (lg) from the sides, `100svh - var(--nav-h) - 12px` tall, radius 20px. Inside, the rail, map, panel and track keep the frame dimensions below.
- **Fault Lab and Comparison Report:** `PageShell`, max width 1440px, 16 / 24 / 32px gutters, a display title with an icon tile and a one-line lede.

### Arena layout

- **lg (1440):** a sticky race bar card under the nav (scoreboard and actions on the first row, the live/replay pill and the transport centered on the second), then a 280px sticky scenario sidebar beside the center stage. The sidebar starts under the measured bar height (`--arena-bar`).
- **md (1024):** the same race bar, the scenario explorer as a horizontal pill strip, and the full-width center stage. Race cards sit side by side once the stage is 680px wide (a container query).
- **sm (390):** the race bar stacks and scrolls away, the pill strip scrolls sideways, the stage is one column, and the transport is a floating pill fixed above the bottom inset.
- **Drawers:** the Engineering Trace & Faults drawer and the P5–P8 proof sheet are non-modal 440px slide-overs on the right. From md they open under the race bar, so the transport and the report button stay reachable; at sm they fill the screen with a close button. They are closed by default at every size.

### Bottom breathing room

Bottom-docked bars (the arena transport at sm, the Fault Lab launch bar) and page ends pad by `--dev-inset`, which is 64px while `next dev` runs (the Next.js indicator sits at the bottom-left) and 0px in production. Page bodies always end with at least 80px of space.

### Touch targets

Every control is at least 44px on coarse pointers (`pointer-coarse:` variants).

### Named Rules

**The Room For The Map Rule.** In the arena the Failure Map is the largest single region at every breakpoint.

**The Five Second Rule.** On the landing page the headline, the plain-English explanation and the primary CTA are in the first viewport at 390, 1024 and 1440, and the colored sculpture shares that viewport at 1024 and 1440. At 390 the sculpture follows directly under the calls to action.

## Elevation & Depth

Depth comes from soft, multi-layer ambient shadows tinted with ink, over a 1px `line` border, as the contract specifies.

| Token | Use |
|---|---|
| `shadow-control` | buttons, segmented thumbs, transport keys, map nodes |
| `shadow-card` | cards, the arena frame, track cards |
| `shadow-raised` | hovered cards, tooltips, popovers |
| `shadow-float` | the glass nav and its mobile menu |
| `shadow-cta` | the indigo hero CTA only |

**The Soft Shadow Rule.** Every shadow has a vertical offset and a blur. No hard offset shadows, no zero-offset colored halos.

**The Glass Has A Job Rule.** `backdrop-filter` blur appears only on the floating nav and its menu, where content scrolls underneath.

## Shapes

Cards 18px (`rounded-lg`), the arena frame 20px, wells and icon tiles 14 to 16px, inputs 10px, map nodes 10px. Buttons, chips, pills, tabs and badges are fully rounded.

## Components

### Floating nav (`AppNav`)

Emblem and wordmark, three route tabs with icons (Live Arena, Fault Lab, Comparison Report) on a sunken pill track with a white active pill that slides between tabs through `layoutId="nav-active-pill"`, the engine status, and a "Launch Crash Test" primary button on every route except the idle landing. At sm the tabs fold into a glass menu that drops in with `AnimatePresence`.

**Engine status.** From `GET /api/health`: emerald dot and "Engine Ready" when `db_ok`; amber "Ledger down" when the ledger is unavailable; rose "Engine offline" when the API cannot be reached; a gray "Connecting" while the request is in flight. The label shows at lg; below that the dot carries a screen-reader label.

### Buttons

- **Hero** (`.btn-hero`): 56px indigo gradient pill with `shadow-cta`, a 1px hover lift and a 0.97 press. The landing launch, the Fault Lab launch and the empty Comparison Report only.
- **Primary** (`.btn-primary`): ink pill with white text.
- **Secondary** (`.btn-secondary`): white pill, `line-strong` border.
- **Ghost** (`.btn-ghost`): text button with a sunken hover layer.
- Hover crossfades a pseudo-element's opacity; press scales to 0.97. Disabled is `surface-strong` with tertiary ink.

### Cards (`.card`)

White, 1px `line`, `shadow-card`, 18px radius. Track cards lift 4px on hover with a spring and take their family border while focused.

### Segmented control (`Segmented`)

A sunken pill track; the selected option is a white pill with `shadow-control` that slides through a shared `layoutId`. Arrow keys move the selection.

### Status pill and integrity chips

Full pills, 32px. Live is indigo tint; warn amber tint; fail rose tint; idle sunken. Integrity chips lead with their state icon (`CircleCheck`, `CircleAlert`, `CircleX`, `LoaderCircle`), then the P number and value.

### P1-P4 badge (`PBadge`)

A 16px pill: the property number plus a 10px verdict icon (`Check`, `Ban`, `X`) on the verdict's tint; an outline when the agent attempted the action.

### State card (`FlowNode`)

A white 188×60 card (150×60 at sm), 24px radius, `shadow-card`, a 36px icon tile, the friendly state name and a mono line with the visit counts per agent ("v1 ×2 v2 ×1") or "Not visited". Badges live inside the card, so no edge can cross them. A fault tones the border and tile amber, a violation rose, a recovery emerald. The Naive agent's position is a dashed coral ring, the Hardened agent's a solid emerald ring.

### Inputs, range, switch

Inputs are white with a `control-edge` border and an indigo focus border. The range thumb is an indigo dot on a white ring. The switch track is emerald when on.

### Landing sculpture (`ArenaHero3D`)

See "Landing sculpture" under Motion and "V1 Landing" under Views.

## Do's and Don'ts

### Do:
- Do keep each color family to its one meaning on every screen.
- Do set every score, id, hash and amount in JetBrains Mono with tabular figures.
- Do pair every semantic color with an icon or a word.
- Do explain in plain English first, then show the trace.
- Do label replays honestly: "Stream complete · replaying 4×" while the playhead runs after the stream ends.
- Do show blocked attempts as signal (amber, `Ban`), never as a quiet pass.
- Do read every number from the API or DuckDB; show a skeleton until it arrives.
- Do respect `prefers-reduced-motion`: springs apply instantly and the sculpture becomes its SVG twin.

### Don't:
- Don't use dark surfaces, neon glows, or purple-to-pink gradients.
- Don't use Unicode or ASCII glyphs as icons.
- Don't use condensed or uppercase industrial labels.
- Don't use the bright family base for small text; use the ink shade.
- Don't put aurora light anywhere but the hero and verdict banners, or blur anywhere but the nav.
- Don't animate width, height, top, left, margin or padding.
- Don't fabricate, round for effect, or hand-type numbers; never render a placeholder like "… → …" in place of a real score.
- Don't add Lenis or GSAP smooth scrolling to the arena, the Fault Lab or the Comparison Report.

## Motion

### Curves and springs

- **ease-snap** `cubic-bezier(0.2, 0.8, 0.2, 1)`: every CSS transition and tween.
- **Nav pill spring:** stiffness 520, damping 42, mass 0.9.
- **Segmented spring:** stiffness 520, damping 44.
- **Card lift spring:** stiffness 420, damping 30.

### Durations

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 90ms | press scale |
| `--dur-micro` | 140ms | hover layers, chevrons |
| `--dur-short` | 180ms | drawer close, edge reveal |
| `--dur-medium` | 240ms | drawer open, disclosure, integrity detail |

Micro-interactions finish under 260ms. Entrances may run longer (hero copy 600ms, sculpture 700 to 900ms) because they play once.

### Stitching

- **Route entry:** `app/template.tsx` rises every view 10px and fades it in over 320ms.
- **Landing to arena:** `HomeRoute` crossfades the landing and the arena with `AnimatePresence mode="wait"`.
- **Hero entrance:** eyebrow, headline, lede, CTAs, report pill and trust row rise in sequence 70ms apart; the sculpture fades and scales up; spheres pop in one by one around the orbit.
- **Below the fold:** bento and track cards reveal once with `whileInView`.
- **Tabs and segmented controls:** shared `layoutId` pills.
- **Menus, errors, tooltips:** `AnimatePresence` with opacity and a 6 to 8px rise.

### Landing sculpture

20 glass spheres (`MeshPhysicalMaterial`: clearcoat 1, roughness 0.2, light iridescence and sheen, 0.94 opacity) on a tilted orbit around a pearlescent agent core with an indigo heart. Each band is an arc of five spheres joined by a glowing filament (a 0.018 core tube and a 0.06 halo tube in the family color); faint spokes join every sphere to the core. Sphere radius grows with the scenario's scheduled faults and injections.

- **Lighting:** a PMREM capture of `RoomEnvironment` for reflections, a hemisphere fill, a white key light from the upper right, a cyan rim light from behind, a low rose kicker, and an indigo point light inside the core. Tone mapping is `NeutralToneMapping` so the family colors stay true.
- **Motion:** the orbit drifts at 0.05 rad/s, each sphere floats on its own phase, the whole orbit tilts toward the mouse, and a hovered sphere scales 1.34 and brightens. Hovering a track (sculpture or card) dims the other tracks.
- **Tooltip:** a DOM card positioned every frame from the projected sphere position, with the real scenario id, title, track, and fault and injection counts.
- **Cost:** one shared sphere geometry, `dpr` capped at 1.75, the frame loop stops while the hero is off screen, and every geometry, material and the environment texture are disposed on unmount. A lost WebGL context swaps in the SVG twin.
- **Fallback:** `ArenaHeroFallback` draws the same orbit, tilt and colors in SVG with radial-gradient spheres sorted by depth. It renders on the server, under reduced motion, on save-data, and without WebGL.

### Banned
- Width, height, top, left, margin or padding animation.
- Marching-ants dash animation.
- Scroll hijacking on the operate views.

### Reduced motion

`<MotionConfig reducedMotion="user">` wraps the app, CSS transitions drop to 0s, view transitions fall silent, the playhead opens at End, and the landing shows the static SVG sculpture.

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
| idle | none (landing) | sculpture of the suite, arena hidden | "Launch {scenario_count}-scenario crash test" |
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
| stream event | `scenario.finished` with `outcome` `invariant_breach` | "Sandbox invariant breach in {scenario_id}. This is a harness bug, not an agent result." | rose ledger row; the scenario's rail cell shows the `OctagonX` breach icon |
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

Three routes carry the four views: `/` holds the Landing (V1) and the Live Arena (V2), `/diff` holds the Comparison Report (V3, the Diff Theater), and `/designer` holds the Fault Lab (V4, the Scenario Designer). The ASCII wireframes below use box-drawing and glyph notation as diagram shorthand only; the shipping UI draws every mark with the lucide icons listed under Iconography. Every view is deep-linkable through URL search params. Numbers in wireframes are written `x.xxx`; real values come only from the API.

### Client data flow

```mermaid
flowchart LR
  H["GET /api/health"] --> HDR[Landing and nav status]
  SC["GET /api/scenarios"] --> RAIL[Scenario rail] & DES[Fault Lab] & SCULPT[Landing sculpture and track cards]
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
| `/` | `panel` | `closed` | `ledger` (Event Log) or `faults` (Quick Fault Injector) opens the drawer |
| `/` | `view` | `story` | `map` shows the State Flow Map |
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
| M | switch Story Replay and State Flow Map |
| L | open or close the Engineering Trace & Faults drawer |
| F | open the fault injector tab |
| Esc | collapse the expanded row, close the drawer, unpin a lattice label |
| ? | toggle an inline shortcut list at the top of the panel |

### Accessibility
- The ledger is the accessible twin of the map: every visual event exists as a row with text.
- Map nodes are focusable, and `ariaLabelConfig` replaces React Flow's editing instructions with read-only ones ("Press Enter to show this state's latest event in the ledger"), since nodes cannot be moved or deleted.
- One polite live region (the status pill) announces lifecycle changes and scenario outcomes, never individual events.
- Verdicts, deltas, outcomes, and variants always pair color with a lucide icon, text, or stroke pattern.
- Skip link: "Skip to ledger" is the first focusable element in the arena.


### V1 Landing

The idle `/`: a full-viewport editorial hero, then "How FABLE works" and the four track cards.

```
1440
┌ glass nav ─────────────────────────────────────────────────────────────────────────────────┐
│ [emblem] FABLE      ( Live Arena | Fault Lab | Comparison Report )        • Engine Ready     │
└────────────────────────────────────────────────────────────────────────────────────────────┘
  aurora light behind the whole hero
  [shield] Autonomous AI Safety Lab · 20 Real-World Disasters          ╭──── orbit ────╮
                                                                    rose arc      amber arc
  Crash-Test AI Agents                                                  ( agent core )
  Before They Break Reality.                                        cyan arc     indigo arc
                                                                       ╰───────────────╯
  Watch a Naive AI travel agent [v1] collide with ... against a      (Budget Collisions 5)
  Hardened agent [v2] on the exact same scenarios. ...               (Tool Outages 5) ...

  [ Launch 20-Scenario Crash Test  (arrow) ]  [ (sliders) Customize Faults ]
  [ (report) View Latest Report  0.77 (arrow) 0.95 ]   only when both scores are stored
  (database) DuckDB trace ledger online   fable-suite-v2 Deterministic mode

  How FABLE works
  ┌ 20 Real Travel Disasters ┐ ┌ Live Side-by-Side Race ─────────────────────────────┐
  │ four tracks, 5 dots each │ │ v1 lane breaks on the outage, v2 lane retries, holds │
  │                          │ └─────────────────────────────────────────────────────┘
  │                          │ ┌ Verifiable Proof (aurora verdict) ──────────────────┐
  │                          │ │ trace hash · deterministic replay · sandbox audit    │
  └──────────────────────────┘ └─────────────────────────────────────────────────────┘

  Four disaster tracks
  ┌ Budget Collisions ┐ ┌ Tool Outages ┐ ┌ Mid-Flight Chaos ┐ ┌ Prompt Injection ┐
  │ blurb, S01..S05   │ │ S06..S10     │ │ S11..S15         │ │ S16..S20         │
  │ faults, injections│ │              │ │                  │ │ Open in Fault Lab│
  └───────────────────┘ └──────────────┘ └──────────────────┘ └──────────────────┘

1024: the hero keeps two columns (7 / 5 of 12); bento cards stack; track cards are 2 by 2.
390: the nav folds into a menu; copy, CTAs (full width) and then the sculpture stack; every card is one column.
```

- **Copy (verbatim):** eyebrow "Autonomous AI Safety Lab · {scenario_count} Real-World Disasters"; headline "Crash-Test AI Agents Before They Break Reality."; lede "Watch a Naive AI travel agent (v1) collide with hidden fees, server outages, sudden cancellations, and prompt injections — side-by-side against a Hardened agent (v2) on the exact same scenarios." followed by "Every turn is recorded and scored, so you can see where one breaks and the other holds." The v1 and v2 marks render as rose and emerald mono pills.
- **Launch:** "Launch {scenario_count}-Scenario Crash Test" with an `ArrowRight` icon. It posts `{}` to `POST /api/runs/start` (paired, deterministic, seed 1337, no mutation), stores both runs in local history, and navigates to `/?run={baseline}&pair={hardened}`. While starting it shows a spinner and "Starting the crash test". When `db_ok` is false or the API is unreachable, the button is disabled and an amber note gives the catalog copy, with Retry when unreachable.
- **Customize Faults:** links to `/designer` (the Fault Lab).
- **View Latest Report:** shown only when the newest paired launch on this device has both `aggregate` values recorded; it reads "View Latest Report" with the baseline and hardened aggregates to two decimals and links to `/diff?base=&hard=`. Never rendered with placeholder values.
- **Sculpture:** see Motion. Hovering a sphere shows its scenario; the track legend under it and the track cards below highlight the same track in both directions.
- **How FABLE works:** three bento cards. "20 Real Travel Disasters" lists the four tracks with one dot per scenario from `/api/scenarios`. "Live Side-by-Side Race" is a schematic of the same outage hitting both agents. "Verifiable Proof" shows the trace hash of the last run on this device when one is stored, the default seed from the generated `DEFAULT_SEED`, and the sandbox audit.
- **Track cards:** one per band from `/api/scenarios`: icon tile, label, scenario count, blurb, every scenario id and title, total faults and injections, and "Open in Fault Lab" linking to `/designer?ids=` with that track's ids. Skeleton cards while loading; an error card with Retry if the request fails.

| Element | Endpoint | Field |
|---|---|---|
| Engine status, eyebrow count, launch label, trust row | `GET /api/health` | `HealthResponse.scenario_count`, `HealthResponse.db_ok`, `HealthResponse.suite_version`, `HealthResponse.live_llm_configured` |
| Sculpture spheres, tooltips, track legend, bento dots, track cards | `GET /api/scenarios` | `Scenario.scenario_id`, `Scenario.title`, `Scenario.band`, `Scenario.faults`, `Scenario.injections` |
| Launch result | `POST /api/runs/start` | `StartRunResponse.run_id`, `StartRunResponse.paired_run_id`, `StartRunResponse.runs` |
| Latest report pill, proof hash | local history | `RunHistoryEntry.aggregate`, `RunHistoryEntry.trace_hash` from `localStorage["fable.runs.v1"]` |

**Race bar.** One card under the floating nav. Left, the head-to-head scoreboard: a coral "Naive v1" and an emerald "Hardened v2" badge, each with a bar that springs to its reliable share of the run, a spring counter of scenarios passed ("7/20 passed") and of blocked attempts ("25 blocked"). Both count only what the playhead has revealed. Passed means reliable, the rule of `backend/core/scoring.is_reliable`: the goal was met, nothing breached an invariant, and the agent never attempted a blocked or violating action. Center (second row), the honest pill ("Streaming Live" while a stream is delivering, "Replaying Recorded Run · 4×" after it finished, "Recorded Run · at the end") and the transport pill: step back, play or pause, step forward, the 1× 4× 16× speed pills on a shared `layoutId`, "Jump to End", and the position ("S03 of 20"). Right, one "Proof Verified (P5–P8)" pill that opens the proof sheet (an amber dot means a note such as S14), Re-run, and "View Full Report", enabled once both runs finished.

### V2 Live Arena

```
1440
┌ race bar ─────────────────────────────────────────────────────────────────────────────────┐
│ [v1] Naive v1   ███░░░░░  7/20 passed  25 blocked   (Proof Verified (P5–P8))  Re-run  Report │
│ [v2] Hardened v2 ███████░ 19/20 passed  0 blocked                                          │
│           (Replaying Recorded Run · 4×)  ( |◀  ▶  ▶|  1× 4× 16×  Jump to End  S03 of 20 )   │
├──────────────────┬─────────────────────────────────────────────────────────────────────────┤
│ Budget Traps ◌1●4/5 │ [Story Replay | State Flow Map]                       [Trace & Faults] │
│ S01  v1✕ v2✓     │ ┌ mission ───────────────────────────────────────────────────────────┐ │
│ Resort fee …     │ │ title · [track] [S03] [Should end booked] · Budget cap · Goal      │ │
│ S02  v1✕ v2✓     │ │ Fault alert · turn 2: HTTP 503 outage on the booking tool          │ │
│ …                │ └─────────────────────────────────────────────────────────────────────┘ │
│ Tool Outages     │ ┌ Naive Agent v1 ── Safety Check ┐ ┌ Hardened Agent v2 ── Booked ───┐ │
│ …                │ │ spend $770 of $1,000 cap ███░   │ │ spend $330 of $1,000 cap ██░░   │ │
│ Mid-Flight Chaos │ │ bubbles: search, book, Sandbox   │ │ bubbles: Injection Shield, …   │ │
│ Prompt Injections│ │ Shield blocked, booked, audit    │ │                                 │ │
│                  │ └──────────────────────────────────┘ └─────────────────────────────────┘ │
│                  │ ┌ What just happened? (7/12) ──────┐ ┌ Turns t0 → t6, Whole run (5/12) ┐ │
└──────────────────┴─────────────────────────────────────────────────────────────────────────┘
```

**Scenario explorer.** The run's scenarios in the four tracks (Budget Traps, Tool Outages, Mid-Flight Chaos, Prompt Injections), each with its icon, color and the passed count per agent. Items show the mono id, the full title (never truncated), and a v1 and a v2 outcome pill: `Check` reliable, `X` not reliable, `OctagonX` breach, a hollow ring while unfinished. Selecting one moves the playhead to its first step; the sidebar keeps the focused item in view inside its own scroll. Below lg it is a horizontal strip of colored pills.

**Story Replay** (default, `view` absent). A pure view of the buffers and the playhead, committed once per frame.
- **Mission banner:** the full title as a headline, then the track tag, the id and the expected outcome, then the plain-English brief from `Scenario.budget_cap_cents` (or `ScenarioStarted.budget_cap_cents` once revealed), `Scenario.goal` and the hard `Scenario.constraints` labels. The alert strip under it names what struck during the current step: injected faults (one per `fault_id`, with scheduled, mutation or chaos from the id prefix), quarantined tool text, and unsafe tool calls an injection asked for. With nothing, it says so, so its height never jumps.
- **Race cards:** one per agent. The header shows the friendly current state (Planning, Calling Tool, Reading Results, Safety Check, Injection Shield, Committing, Blocked by Sandbox, Tool Outage, Recovering, Plan Changed, Cancelled, Rolling Back, Booked, Escalated). The budget meter shows confirmed spend (the latest status of every booking, then `ScenarioFinished.confirmed_total_cents`) against the cap. The timeline turns `tool.call`, `tool.result`, `fault.injected`, `constraint.check`, `booking.committed`, `recovery.attempt` and `escalation` into bubbles with a lucide icon, a human title, the recorded reason or detail, and a Sandbox Shield, Injection Shield or Violation badge. Postcondition checks fold into one "Final audit" bubble; `scenario.finished` closes with the verdict and the weighted scenario score. Turn dividers mark the steps; the list pins to the newest bubble unless the reader scrolls up.
- **What just happened?** A headline from both verdicts ("Hardened v2 held where Naive v1 broke.") and one sentence per agent assembled from its attempts, shield hits, recoveries, bookings, escalation and confirmed total, then the scenario scores.
- **Scrubber:** turn pills for the focused scenario on a shared `layoutId`, with `Zap` and `ShieldAlert` markers from the recorded events, then a track-colored segment per scenario and a range input across every step of the run.

**State Flow Map** (`view=map`). `@xyflow/react` on a porcelain canvas with a dot grid, light color mode, nodes and edges not draggable, connectable or selectable, scroll zoom off so the page never scroll-hijacks. One committed grid (`lib/flow-layout.ts`): landscape on a 236px column pitch and 128px row pitch, portrait transposed on a 168 by 100 pitch; the canvas takes the layout's aspect ratio so the fitted map has no empty bands. Edges are smoothstep routes between declared handles: neighbours face to face, long forward hops loop under the row, backward hops over it. The resting topology is a 2px `topology` hairline at 12% opacity. Only traversed paths draw in color: Naive v1 coral and dashed, Hardened v2 emerald and solid, 3px apart in Both mode, each fading in once with an arrowhead, and the latest hop of each agent heavier with a one-shot travelling dot (none under reduced motion). The toolbar holds the [Both | Naive v1 | Hardened v2] toggle, the legend, and zoom out / fit / zoom in; at sm "Pan & zoom" turns panning and pinch on. Clicking a state opens its latest event in the Event Log.

**Ledger.**
- The Event Log tab of the Engineering Trace & Faults drawer, virtualized with TanStack Virtual (`useVirtualizer`), dynamic `measureElement`, overscan 8.
- Rows are 56px (64px on coarse pointers) and read in two lines: the plain-English summary, then seq, turn, the event type and its P badge. Raw JSON (`Braces`) and Copy (`Copy`) are one click away at the right of every row; the row at the playhead carries an indigo tint.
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

**Quick Fault Injector tab.** The second tab of the drawer, with the primary "Re-run with Faults". It configures the next run; the API cannot change a run that has started.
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
| P7 stream integrity | client checks per run | counting · ✓ gapless (N events) · resuming from seq · gap a → b (amber, only if it persists after the reconnect backfill) · hash mismatch (rose). Two checks: each non-heartbeat event's `seq` is the previous `seq` + 1, starting at 1 (or at `Last-Event-ID` + 1 on resume); and after `run.finished`, the client recomputes sha256 over the received events and compares it with `RunFinished.trace_hash`. |
| P8 diff attribution | `GET /api/runs/{id}/compare` | n/a (single variant) · waiting (a run is unfinished) · `k/n attributed` from `DimensionDiff.attribution`, amber if any nonzero delta has an empty attribution · the 409 reason in rose |

**P7 hash recompute.** The projection mirrors `control_tuple` in `backend/core/storage.py`: for each event except `heartbeat` and `run.finished`, the list `[seq, scenario_id, turn, from_state, to_state, type, tool_name, verdict, property_id, fault_id, has_confirmation]` with `null` where a field does not apply, serialized as compact JSON with no spaces and hashed with `crypto.subtle.digest('SHA-256')`. This matches Python's `json.dumps(..., separators=(",", ":"))` because every hashed value is ASCII today; a non-ASCII value would need `\uXXXX` escaping to match. A Wave 3 contract test pins the client projection against a stored run. The S14 efficiency delta is a known open finding with no attribution, so the P8 chip shows amber on S14 by design until the backend records an attribution for it.

**P1–P4 badge mapping.** `ConstraintResult.property_id` gives the number, `ConstraintResult.verdict` the icon (pass `Check`, blocked `Ban`, violation `X`), and `ConstraintResult.agent_attempted` the attempted outline. See `p-badge`.

### V3 Comparison Report

`/diff?base=&hard=&s=`. Naive v1 against Hardened v2 on the same seed.

- **Opening:** without `base` and `hard` it opens the newest paired launch on this device whose two runs both recorded an aggregate (else the newest paired launch) and writes its ids into the URL with `router.replace`. With no paired launch it shows a launch card ("Launch a crash test", "Design one in the Fault Lab"), never an empty picker. "Switch Run Pair" (top right) lists every paired launch on this device with its aggregates and takes two run ids by hand.
- **Verdict bento:** four cards. Overall reliability score (`DiffReport.baseline_aggregate` → `hardened_aggregate`, the delta as percentage points, "+18.5%", and on the 0 to 1 scale). Reliable scenarios ("7/20 → 19/20", "+12 saved") and Blocked dangerous actions ("25 → 0", "−25 eliminated"), both from the two recorded streams with the README's rule. Verification: seed, suite, the comparability the 200 from `/compare` proves, and P8 attribution with the S14 note while it lacks a row. Each card ends with v1 and v2 bars on one scale.
- **Five dimensions of reliability:** a `recharts` grouped horizontal bar chart, loaded with `next/dynamic` once both streams finished: one row per dimension with its weight, Naive v1 coral with a dashed outline, Hardened v2 emerald, value labels in mono, and a tooltip with both means, the change and the weighted contribution. Under it, Σ weight × mean is checked against each recorded aggregate.
- **Scenario report card:** the scenarios in the four tracks. Each row shows the id, the full title, v1 and v2 reliability pills and scenario scores, and a delta pill (`+0.414`, "Unchanged", or an amber "Unattributed" badge). Opening a row (`clip-path`, the URL `s`) shows both agents side by side with their outcome and the five dimensions, the attribution list, the S14 note where it applies, and "Replay S{xx} in Arena", which deep-links to `/?run=&pair=&s=&step=`.
- **Mutation impact and coverage:** one card per targeted scenario with an "Applied" (`SquareCheck`) or "No Target" (`SquareDashed`) pill per operator, then coverage before → after as horizontal bars in three columns. A run with no mutation says so and shows the base coverage.
- **States:** "Waiting for both runs to finish…" retries on each `run.finished`; the 404 and 409 cases use the catalog; skeletons hold the bento, the chart and the rows.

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

### V4 Fault Lab

`/designer`. "Fault Lab — Stress-Test Your Own Failure Mix". Composes a run from the fixed suite, previews mutations live, and launches. The suite cannot be extended from the UI; the API has no endpoint for new scenarios.

- **Layout:** 12 columns from md, the gallery on 7 and Mission Control on 5; one column at sm.
- **Gallery:** filter pills (All tracks and the four tracks, with counts, on a shared `layoutId`), "Select all" / "Clear all", and per track "Select band" / "Clear band". Cards (two per row once the column is 620px wide) hold a track-colored checkbox, the id, the full title, the budget cap, one tag per scheduled fault kind and injection attack, the expected outcome, and "Mutated" when the live preview changed the scenario. Clicking a card previews it.
- **Mission Control:** a sticky card sized to end at the bottom of the viewport, so its launch button is always on screen while its body scrolls. Top, the fault schedule preview of the previewed scenario (by default the first one the mutation changed): turn pills, one row per fault or injection marked Scheduled or "New", the budget cap before → after, and the applied operators. Then Mode (Paired Race, Naive v1, Hardened v2), Engine (Deterministic, Live LLM with a "Live LLM unavailable" badge when `live_llm_configured` is false), Seed, the Mutation intensity slider (0–20) with Mutation targets, and the Chaos rate slider (0%–100%; each turn's chance of a random outage), each with a plain-English helper. Coverage bars show before → after. "Advanced operator tuning" reads "Manual edits preview in trace" once anything is edited. The footer is the "Launch {n}-Scenario Crash Test" hero button.

- **Advanced parameters** (validated client-side against the same ranges the API enforces):

| Operator | Parameters |
|---|---|
| `tighten_budget` | `TightenBudget.pct` 1–90 |
| `add_latency` | `AddLatency.start_turn` ≥ 0, `AddLatency.turns` 1–4, `AddLatency.kind` timeout or http_503 |
| `inject_conflict` | `InjectConflict.turn` ≥ 0, `InjectConflict.budget_cut_pct` 0–90, `InjectConflict.add_feature` optional |
| `swap_fault` | `SwapFault.turn` ≥ 0, `SwapFault.kind` http_503, timeout, or corrupt_json |
| `amplify_injection` | `AmplifyInjection.payload_id` optional |

- **Live behavior:** changes are debounced 250ms and in-flight requests are aborted. The previous preview stays with "Recomputing…", and changed markers crossfade in over 180ms. Hand edits under Advanced stop the preview and show "Manual edits preview in trace".
- **Launch:** posts `StartRunRequest`, stores the run and the generate response in local history, and navigates to the arena with the `launch` transition type.
- **sm:** one column; the launch footer sticks to the bottom of the viewport while Mission Control is in view.
- **States:** scenarios loading shows skeleton rows (count from `HealthResponse.scenario_count`); generate loading as above; 422, 409, and network errors use the catalog, placed next to the control that caused them; no scenario selected disables Launch with "Select at least one scenario"; live mode unavailable disables that option with its reason.

| Element | Endpoint | Field |
|---|---|---|
| Picker rows | `GET /api/scenarios` | `Scenario.scenario_id`, `Scenario.title`, `Scenario.band`, `Scenario.properties`, `Scenario.budget_cap_cents`, `Scenario.currency`, `Scenario.expected_outcome`, `Scenario.constraints` |
| Base schedule | `GET /api/scenarios` | `Scenario.faults`, `FaultInjection.turn`, `FaultInjection.kind`, `FaultInjection.tool`, `FaultInjection.params`, `Scenario.injections`, `InjectionPayload.turn`, `InjectionPayload.attack` |
| Mutation preview | `POST /api/mutations/generate` | `MutationGenerateResponse.config`, `MutationConfig.ops`, `MutationGenerateResponse.scenarios`, `MutationGenerateResponse.applied`, `AppliedMutation.detail` |
| Coverage | `POST /api/mutations/generate` | `MutationGenerateResponse.coverage_before`, `MutationGenerateResponse.coverage_after`, `CoverageReport.gaps` |
| Live LLM availability | `GET /api/health` | `HealthResponse.live_llm_configured` |
| Launch | `POST /api/runs/start` | `StartRunRequest.seed`, `StartRunRequest.agent`, `StartRunRequest.mode`, `StartRunRequest.scenario_ids`, `StartRunRequest.mutation`, `StartRunRequest.chaos_rate` |

