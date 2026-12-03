'use client';

import {
  defaultRangeExtractor,
  useVirtualizer,
  useWindowVirtualizer,
  type Range,
  type VirtualItem,
} from '@tanstack/react-virtual';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrameValue } from '@/hooks/useFrameValue';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useSuite } from '@/hooks/useSuite';
import { buildLedger, latestRowAt, type Ledger } from '@/lib/ledger-model';
import type { Solo } from '@/lib/map-model';
import { useArena, useArenaUi, type LedgerRequest } from '../ArenaContext';
import { GroupHeader, LedgerRowView } from './LedgerItems';

const GROUP_HEIGHT = 36;
const ROW_HEIGHT = 32;
const ROW_HEIGHT_COARSE = 44;
const OVERSCAN = 8;
/** Rows below an expanding row slide on `transform` for this long, then stop transitioning. */
const SETTLE_MS = 300;
/** At sm the page scrolls: sticky headers sit under the 48px header, 44px chip bar and the pinned map. */
const STICKY_TOP_INLINE = 'calc(var(--sm-bars) + var(--sm-map))';
/** The sm sticky bottom bar: a 28px scrubber and the 64px transport. */
const INLINE_BOTTOM_INSET = 92;

/** Rows are 32px (44px on coarse pointers) and group headers 36px by design. */
const rowHeightForPointer = (): number =>
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? ROW_HEIGHT_COARSE : ROW_HEIGHT;

/**
 * Item sizes come from `data-fixed` wherever the design fixes them. Reading the box of every
 * mounted row forced a layout per row per tick, the largest cost in the 390px CPU profile. Only
 * an expanded row, which has no `data-fixed`, is measured.
 */
function measureItem(element: Element, entry: ResizeObserverEntry | undefined): number {
  const fixed = element.getAttribute('data-fixed');
  if (fixed !== null) return Number(fixed);
  return entry?.borderBoxSize?.[0]?.blockSize ?? element.getBoundingClientRect().height;
}

/** The part of a virtualizer the list needs, shared by the element and window variants. */
interface AnyVirtualizer {
  getVirtualItems(): VirtualItem[];
  getTotalSize(): number;
  scrollOffset: number | null;
  scrollRect: { height: number } | null;
  measureElement: (node: Element | null) => void;
  scrollToIndex(index: number, options?: { align?: 'start' | 'center' | 'end' | 'auto' }): void;
}

interface Insets {
  top: number;
  bottom: number;
}

/** State the ledger body keeps for itself: which row is open, whether rows are settling, Follow. */
function useLedgerLocalState() {
  const rowHeight = useMemo(rowHeightForPointer, []);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [settling, setSettling] = useState(false);
  const [following, setFollowing] = useState(true);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const settle = useCallback(() => {
    setSettling(true);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => setSettling(false), SETTLE_MS);
  }, []);
  const toggle = useCallback(
    (key: string) => {
      setExpandedKey((current) => (current === key ? null : key));
      settle();
    },
    [settle],
  );
  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  // Esc collapses the open row first; only then does it close the drawer (the shortcuts handler
  // skips events that are already handled).
  useEffect(() => {
    if (expandedKey === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setExpandedKey(null);
      settle();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [expandedKey, settle]);

  return { rowHeight, expandedKey, setExpandedKey, toggle, settling, following, setFollowing };
}

interface BodyProps {
  ledger: Ledger;
  currencies: ReadonlyMap<string, string>;
  paired: boolean;
  solo: Solo;
  reducedMotion: boolean;
  hasSteps: boolean;
  focusedScenarioId: string | null;
  request: LedgerRequest | null;
  isMd: boolean;
}

type Core = BodyProps & ReturnType<typeof useLedgerLocalState>;

/**
 * Keeps the header of the group in view at the top while its rows scroll: the active sticky header
 * is always rendered, in flow with `position: sticky`; everything else is absolutely placed.
 */
function useStickyRange(stickyIndexes: readonly number[]) {
  const active = useRef(-1);
  const rangeExtractor = useCallback(
    (range: Range) => {
      active.current = [...stickyIndexes].reverse().find((i) => range.startIndex >= i) ?? -1;
      const all = new Set(defaultRangeExtractor(range));
      if (active.current >= 0) all.add(active.current);
      return [...all].sort((a, b) => a - b);
    },
    [stickyIndexes],
  );
  return { active, rangeExtractor };
}

interface ListProps {
  core: Core;
  virtualizer: AnyVirtualizer;
  activeSticky: { current: number };
  scrollMargin: number;
  stickyTop: string;
  showVariants: boolean;
}

/** The rows. Items sit at `transform: translateY()` from the virtualizer, never `top`. */
function LedgerList({ core, virtualizer, activeSticky, scrollMargin, stickyTop, showVariants }: ListProps) {
  const { ledger, currencies, rowHeight, expandedKey, toggle, settling, reducedMotion } = core;
  return (
    <div style={{ height: virtualizer.getTotalSize(), width: '100%', position: 'relative' }}>
      {virtualizer.getVirtualItems().map((virtual) => {
        const item = ledger.items[virtual.index];
        if (!item) return null;
        const isActiveSticky = item.kind === 'group' && activeSticky.current === virtual.index;
        const style = isActiveSticky
          ? ({ position: 'sticky', top: stickyTop, zIndex: 2 } as const)
          : ({
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${virtual.start - scrollMargin}px)`,
              transition: settling ? 'transform var(--dur-medium) var(--ease-snap)' : 'none',
            } as const);
        const fixed = item.kind === 'group' ? GROUP_HEIGHT : expandedKey === item.key ? undefined : rowHeight;
        return (
          <div key={virtual.key} ref={virtualizer.measureElement} data-index={virtual.index} data-fixed={fixed} style={style}>
            {item.kind === 'group' ? (
              <GroupHeader group={item} showVariants={showVariants} />
            ) : (
              <LedgerRowView
                row={item}
                expanded={expandedKey === item.key}
                showVariants={showVariants}
                currency={currencies.get(item.event.scenario_id ?? '') ?? 'USD'}
                instant={reducedMotion}
                onToggle={toggle}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Is the row fully inside the part of the scroll area that is not under sticky chrome? */
function rowInView(virtualizer: AnyVirtualizer, index: number, insets: Insets): boolean {
  // Only rows in the rendered window have geometry; a row outside it is not in view.
  const measurement = virtualizer.getVirtualItems().find((item) => item.index === index);
  const offset = virtualizer.scrollOffset;
  const height = virtualizer.scrollRect?.height;
  if (!measurement || offset === null || !height) return false;
  return measurement.start >= offset + insets.top && measurement.end <= offset + height - insets.bottom;
}

/**
 * Follow keeps the playhead's row in view. It reads the cached geometry and scrolls only when the
 * row has actually left the view: calling `scrollToIndex` every tick read scroll metrics each time
 * and forced layout at the top of the 390px profile. A manual scroll pauses Follow.
 */
function useFollow(core: Core, virtualizer: AnyVirtualizer, scroller: () => Element | Window | null, insets: () => Insets) {
  const { ledger, following, setFollowing } = core;
  const followIndex = ledger.followIndex;

  useEffect(() => {
    if (!following || followIndex === null) return;
    if (rowInView(virtualizer, followIndex, insets())) return;
    virtualizer.scrollToIndex(followIndex, { align: 'auto' });
    // The virtualizer is stable per mount and the insets are read at call time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followIndex, following]);

  // Only a person's scroll pauses Follow: wheel, touch, or the keys that scroll.
  useEffect(() => {
    const el = scroller();
    if (!el) return;
    const pause = () => setFollowing(false);
    const keys = (event: Event) => {
      if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].includes((event as KeyboardEvent).key)) pause();
    };
    el.addEventListener('wheel', pause, { passive: true });
    el.addEventListener('touchmove', pause, { passive: true });
    el.addEventListener('keydown', keys);
    return () => {
      el.removeEventListener('wheel', pause);
      el.removeEventListener('touchmove', pause);
      el.removeEventListener('keydown', keys);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setFollowing]);
}

/** Map node Enter: scroll to the latest row at that state, open it, and move focus to it. */
function useLedgerRequest(core: Core, virtualizer: AnyVirtualizer) {
  const { request, ledger, setExpandedKey, setFollowing } = core;
  const handled = useRef(0);
  useEffect(() => {
    if (!request || request.nonce === handled.current) return;
    handled.current = request.nonce;
    const index = latestRowAt(ledger, request.node);
    if (index === null) return;
    const item = ledger.items[index];
    if (!item || item.kind !== 'row') return;
    setFollowing(false);
    setExpandedKey(item.key);
    virtualizer.scrollToIndex(index, { align: 'center' });
    let tries = 0;
    const focus = () => {
      const el = document.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(item.key)}"] button`);
      if (el && el.getClientRects().length > 0) el.focus({ preventScroll: true });
      else if (tries++ < 12) requestAnimationFrame(focus);
    };
    requestAnimationFrame(focus);
    // The request is the trigger; the ledger and virtualizer are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
}

function JumpToPlayhead({ core, virtualizer, inline }: { core: Core; virtualizer: AnyVirtualizer; inline: boolean }) {
  const { ledger, following, setFollowing } = core;
  if (following || ledger.followIndex === null) return null;
  return (
    <button
      type="button"
      className={`btn btn-secondary type-micro bg-obsidian-1 left-1/2 z-30 !h-8 -translate-x-1/2 ${
        inline ? 'fixed bottom-[calc(var(--sm-transport)+env(safe-area-inset-bottom)+8px)]' : 'absolute bottom-3'
      }`}
      onClick={() => {
        setFollowing(true);
        virtualizer.scrollToIndex(ledger.followIndex!, { align: 'auto' });
      }}
    >
      Jump to playhead
    </button>
  );
}

function EmptyLedger({ core }: { core: Core }) {
  if (!core.hasSteps) {
    return (
      <p className="type-body-prose text-ink-secondary p-3">
        Launch a run to stream events here. Each row is one persisted trace event, numbered by seq.
      </p>
    );
  }
  return (
    <p className="type-body-prose text-ink-secondary p-3">
      No events for {core.focusedScenarioId} at this point in the replay.
    </p>
  );
}

/* ------------------------------------------------------------------ placements */

/** Docked panel at lg and the drawer at md: the panel scrolls, `useVirtualizer` windows it. */
function PanelLedger({ core }: { core: Core }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { ledger, rowHeight } = core;
  const { active, rangeExtractor } = useStickyRange(ledger.stickyIndexes);
  const virtualizer = useVirtualizer({
    count: ledger.items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => (ledger.items[i]?.kind === 'group' ? GROUP_HEIGHT : rowHeight),
    measureElement: measureItem,
    getItemKey: (i) => ledger.items[i]?.key ?? i,
    overscan: OVERSCAN,
    scrollPaddingStart: GROUP_HEIGHT,
    rangeExtractor,
  });
  useFollow(core, virtualizer, () => scrollRef.current, () => ({ top: GROUP_HEIGHT, bottom: 0 }));
  useLedgerRequest(core, virtualizer);
  const showVariants = core.paired && core.solo === 'both';

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Its own compositor layer, size-contained: the rows repaint every tick, and sharing a layer
          with the Failure Map made each repaint dirty the map's raster (44-52 fps at 4x, 60 here). */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto contain-strict will-change-transform"
        data-testid="ledger-scroller"
      >
        {ledger.rowCount === 0 ? (
          <EmptyLedger core={core} />
        ) : (
          <LedgerList
            core={core}
            virtualizer={virtualizer}
            activeSticky={active}
            scrollMargin={0}
            stickyTop="0px"
            showVariants={showVariants}
          />
        )}
      </div>
      <JumpToPlayhead core={core} virtualizer={virtualizer} inline={false} />
    </div>
  );
}

/** sm: the ledger is part of the page, so the window scrolls and `useWindowVirtualizer` windows it. */
function InlineLedger({ core }: { core: Core }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const { ledger, rowHeight } = core;
  const { active, rangeExtractor } = useStickyRange(ledger.stickyIndexes);
  const empty = ledger.rowCount === 0;

  useLayoutEffect(() => {
    const measure = () => {
      const el = listRef.current;
      if (el) setScrollMargin(el.getBoundingClientRect().top + window.scrollY);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [empty]);

  // The sticky chrome the page scrolls under: bars and the pinned map above, the transport below.
  const insets = useCallback(
    (): Insets => ({ top: 92 + 0.42 * window.innerHeight + GROUP_HEIGHT, bottom: INLINE_BOTTOM_INSET }),
    [],
  );

  const virtualizer = useWindowVirtualizer({
    count: ledger.items.length,
    estimateSize: (i) => (ledger.items[i]?.kind === 'group' ? GROUP_HEIGHT : rowHeight),
    measureElement: measureItem,
    getItemKey: (i) => ledger.items[i]?.key ?? i,
    overscan: OVERSCAN,
    scrollMargin,
    scrollPaddingStart: typeof window === 'undefined' ? 0 : insets().top,
    scrollPaddingEnd: INLINE_BOTTOM_INSET,
    rangeExtractor,
  });
  useFollow(core, virtualizer, () => (typeof window === 'undefined' ? null : window), insets);
  useLedgerRequest(core, virtualizer);
  const showVariants = core.paired && core.solo === 'both';

  return (
    <div ref={listRef} className="relative">
      {empty ? (
        <EmptyLedger core={core} />
      ) : (
        <LedgerList
          core={core}
          virtualizer={virtualizer}
          activeSticky={active}
          scrollMargin={scrollMargin}
          stickyTop={STICKY_TOP_INLINE}
          showVariants={showVariants}
        />
      )}
      <JumpToPlayhead core={core} virtualizer={virtualizer} inline />
    </div>
  );
}

const LedgerBody = memo(function LedgerBody(props: BodyProps) {
  const local = useLedgerLocalState();
  const core: Core = { ...props, ...local };
  return props.isMd ? <PanelLedger core={core} /> : <InlineLedger core={core} />;
});

/**
 * The event ledger: every persisted event as a row, virtualized with TanStack Virtual, grouped by
 * scenario under sticky headers, expanding in place into a field inspector. It is the accessible
 * twin of the Failure Map.
 *
 * This outer component reads the arena context, which changes on every playhead tick, and hands a
 * ledger that changes at most once per animation frame to a memoised body. The body owns the
 * virtualizer, whose every render reads scroll geometry and forces layout, so it renders once per
 * frame instead of once per tick.
 */
export function EventLedger() {
  const { state } = useArena();
  const ui = useArenaUi();
  const { scenarios } = useSuite();
  const isMd = useIsMd();

  const live = useMemo(
    () => ({
      streams: state.streams,
      revealed: state.revealed,
      solo: ui.solo,
      scenarioOrder: state.scenarioIds,
    }),
    [state.streams, state.revealed, ui.solo, state.scenarioIds],
  );
  const frame = useFrameValue(live);
  const ledger = useMemo<Ledger>(() => buildLedger(frame), [frame]);

  const currencies = useMemo(() => {
    const map = new Map<string, string>();
    if (scenarios.status === 'ready') for (const s of scenarios.data.scenarios) map.set(s.scenario_id, s.currency);
    return map;
  }, [scenarios]);

  return (
    <LedgerBody
      ledger={ledger}
      currencies={currencies}
      paired={state.paired}
      solo={ui.solo}
      reducedMotion={state.reducedMotion}
      hasSteps={state.steps.length > 0}
      focusedScenarioId={state.focusedScenarioId}
      request={ui.ledgerRequest}
      isMd={isMd}
    />
  );
}