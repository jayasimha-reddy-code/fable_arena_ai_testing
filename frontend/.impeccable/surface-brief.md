# Surface brief: Wave 3 frontend foundation

Scope: the app shell and engines that every FABLE view stands on. Routes `/`, `/designer`, `/diff`; the Command Header; the arena frame at 1440, 1024 and 390; the stream, integrity and playhead engines. Visual authority is `frontend/DESIGN.md` ("The Instrumented Test Cell"); product truth is `PRODUCT.md`. This brief only records the strategy for this surface.

## Direction contract

- **Job of the surface.** Let the Operator launch a paired crash test in one click, watch two agent brains replay on one shared playhead, and verify the run from the page itself (P5 hash, P6 mutation, P7 gapless stream and recomputed hash, P8 attribution).
- **Register.** Product UI, instrument-grade. Dark obsidian and slate planes, 1px hairlines, tabular mono numerals. Amber, crimson and emerald are semantic only and never carry meaning alone (glyph, text or stroke pattern always rides along).
- **First impression (idle `/`).** An expanded Command Header: the Barlow Condensed placard "FABLE / CRASH-TEST ARENA", one bone-white Launch button, a quiet "Design a run" secondary, a one-line health readout, recent runs on this device, and a reserved lattice slot (static poster until Prompt 5C ships WebGL). Nothing loops or glows.
- **Signature move.** The quadrant crash-test mark is a shared element (`<ViewTransition name="fable-mark">`). On launch the lattice slot collapses into the 56px docked header mark while the rest crossfades, via `router.push(url, { transitionTypes: ['launch'] })`.
- **Docked header.** Mark and 20-tick strain strip, route nav, run identity, polite live-region status pill, P5 to P8 chips with an inline detail row (never an overlay), Lattice toggle on md and lg, Re-run, Diff.
- **Layout rules.** Room For The Map: the map slot is the largest region at every breakpoint. 1440: 72px scenario rail, centre map, 168px track, collapsible 360px panel. 1024: 44px band strip, full-width map, non-modal 360px overlay drawer (Esc closes, focus returns), 144px track. 390: 48px sticky header, 44px sticky scroll-snap chip bar, pinned `42svh` map, inline ledger, sticky bottom scrubber and transport, no draggable sheets.
- **Motion.** One-shot, on transform, opacity and clip-path only, finishing within 260ms on `cubic-bezier(0.2, 0.8, 0.2, 1)`. Playhead speeds 1x 640ms, 4x 160ms (default, every launch), 16x 40ms, End (default under reduced motion). `<MotionConfig reducedMotion="user">` wraps the app; view transitions fall silent under `prefers-reduced-motion`.
- **Honesty rules.** A finished stream plays back as "Stream complete · replaying 4×", never as live. Local history is labelled "on this device". Error copy comes from the DESIGN.md error catalog, verbatim. No number on screen is typed by hand; each one is an API value or a derived check.
- **Tokens.** All 18 colours are CSS custom properties on `:root`, mapped in `@theme inline`. Components use utilities and `var(--token)`; raw hex lives only in `globals.css`.
- **Out of scope for this wave.** The xyflow Failure Map internals, the virtualized ledger and turn track (Task 3.5), the Designer form (3.3), the Diff Theater body (3.6), and the WebGL lattice (Prompt 5C). Each has a sized, named slot in this shell.

## Acceptance for this surface

- Task 3.1 token tests and the client P7 `trace_hash` contract test pass.
- `npx tsc --noEmit` and `npm run build` exit 0.
- Every view fits at 390, 1024 and 1440 with no horizontal page scroll.
