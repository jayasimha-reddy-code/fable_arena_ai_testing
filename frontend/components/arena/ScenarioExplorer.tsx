'use client';

import { Check, Circle, OctagonX, X } from 'lucide-react';
import { memo, useEffect, useMemo, useRef } from 'react';
import { TRACKS, type TrackMeta } from '@/components/home/tracks';
import { AgentMark } from '@/components/ui/AgentBadge';
import { useSuite } from '@/hooks/useSuite';
import type { Scenario } from '@/lib/api-types';
import type { Variant } from '@/lib/map-model';
import { AGENT_NAME, raceResults, type RaceResults, type ScenarioResult } from '@/lib/story-model';
import { useArena } from './ArenaContext';

interface Item {
  id: string;
  title: string;
  band: Scenario['band'];
}

const OUTCOME_TONE = {
  reliable: 'bg-emerald-tint text-emerald-ink',
  unreliable: 'bg-rose-tint text-rose-ink',
  breach: 'bg-rose-tint text-rose-ink',
  pending: 'bg-surface-sunken text-ink-tertiary',
} as const;

type Verdict = ScenarioResult['verdict'] | undefined;

function outcomeWord(verdict: Verdict): string {
  if (!verdict) return 'not finished yet';
  if (verdict === 'reliable') return 'passed reliably';
  if (verdict === 'breach') return 'breached a sandbox invariant';
  return 'did not pass reliably';
}

/**
 * v1 or v2 with a check, a cross, a breach octagon, or a hollow ring while it is still running.
 * Memoized on the verdict: the explorer re-renders every frame of a replay, its 40 icons do not.
 */
const OutcomePill = memo(function OutcomePill({ variant, verdict }: { variant: Variant; verdict: Verdict }) {
  const Icon = !verdict ? Circle : verdict === 'reliable' ? Check : verdict === 'breach' ? OctagonX : X;
  return (
    <span
      className={`type-micro inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 ${OUTCOME_TONE[verdict ?? 'pending']}`}
      aria-label={`${AGENT_NAME[variant]} ${outcomeWord(verdict)}`}
    >
      {variant === 'baseline' ? 'v1' : 'v2'}
      <Icon size={11} strokeWidth={2.5} aria-hidden="true" />
    </span>
  );
});

function Pills({ id, results, variants }: { id: string; results: RaceResults; variants: readonly Variant[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {variants.map((variant) => (
        <OutcomePill key={variant} variant={variant} verdict={results[variant].get(id)?.verdict} />
      ))}
    </span>
  );
}

interface ExplorerProps {
  groups: readonly { track: TrackMeta; items: readonly Item[] }[];
  focused: string | null;
  results: RaceResults;
  paired: boolean;
  variants: readonly Variant[];
  onSelect: (id: string) => void;
  loading: number;
}

/** lg: the 280px sidebar, four color-coded tracks with full titles. */
const Sidebar = memo(function Sidebar({ groups, focused, results, paired, variants, onSelect, loading }: ExplorerProps) {
  const nav = useRef<HTMLElement>(null);
  // Keep the focused scenario in view inside the sidebar's own scroll, never scrolling the page.
  useEffect(() => {
    const scroller = nav.current?.closest('aside');
    const el = focused ? nav.current?.querySelector<HTMLElement>(`[data-id="${focused}"]`) : null;
    if (!scroller || !el || scroller.scrollHeight <= scroller.clientHeight) return;
    const box = scroller.getBoundingClientRect();
    const item = el.getBoundingClientRect();
    if (item.top >= box.top + 8 && item.bottom <= box.bottom - 8) return;
    scroller.scrollTo({ top: scroller.scrollTop + item.top - box.top - box.height / 2 + item.height / 2, behavior: 'smooth' });
  }, [focused]);
  return (
    <nav ref={nav} aria-label="Scenarios" className="flex flex-col gap-4 p-3">
      {groups.length === 0 &&
        Array.from({ length: loading }, (_, i) => <div key={i} aria-hidden="true" className="skeleton h-12 w-full" />)}
      {groups.map(({ track, items }) => {
        const Icon = track.icon;
        const passed = (v: Variant) => items.filter((i) => results[v].get(i.id)?.verdict === 'reliable').length;
        return (
          <section key={track.band} aria-label={track.label} className="flex flex-col gap-1">
            <h3 className="flex items-center gap-2 px-1 pb-1">
              <span className={`grid size-7 shrink-0 place-items-center rounded-sm ${track.tint} ${track.ink}`}>
                <Icon size={15} aria-hidden="true" />
              </span>
              <span className={`type-band whitespace-nowrap ${track.ink}`}>{track.label}</span>
              <span className="type-micro text-ink-tertiary ml-auto" aria-label={paired ? `Passed: Naive v1 ${passed('baseline')}, Hardened v2 ${passed('hardened')} of ${items.length}` : undefined}>
                {paired ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <AgentMark variant="baseline" />
                    <span className="text-rose-ink">{passed('baseline')}</span>
                    <AgentMark variant="hardened" />
                    <span className="text-emerald-ink">{passed('hardened')}</span>
                    <span>/{items.length}</span>
                  </span>
                ) : (
                  items.length
                )}
              </span>
            </h3>
            <ul className="flex flex-col gap-1">
              {items.map((item) => {
                const active = item.id === focused;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-id={item.id}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelect(item.id)}
                      className={`hover-surface flex w-full flex-col gap-1.5 rounded-md border px-2.5 py-2 text-left ${
                        active ? `${track.tint} ${track.ring}` : 'border-transparent'
                      }`}
                    >
                      <span className="flex w-full items-center gap-2">
                        <span className={`type-data-strong ${active ? track.ink : 'text-ink-primary'}`}>{item.id}</span>
                        <span className="ml-auto">
                          <Pills id={item.id} results={results} variants={variants} />
                        </span>
                      </span>
                      <span className={`type-caption text-pretty ${active ? 'text-ink-primary' : 'text-ink-secondary'}`}>
                        {item.title}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </nav>
  );
});

/** Below lg: one horizontal strip of colorful pills, grouped by track, that scrolls sideways. */
const PillStrip = memo(function PillStrip({ groups, focused, results, paired, variants, onSelect, loading }: ExplorerProps) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focused) return;
    const box = strip.current;
    const el = box?.querySelector<HTMLElement>(`[data-id="${focused}"]`);
    if (!box || !el) return;
    // Horizontal only: scrollIntoView would also scroll the page to the strip.
    box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [focused]);
  return (
    <nav aria-label="Scenarios" className="relative">
      <div
        ref={strip}
        className="scrollbar-none relative flex snap-x items-center gap-2 overflow-x-auto px-1 py-1 [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-28px),transparent)]"
      >
        {groups.length === 0 &&
          Array.from({ length: loading }, (_, i) => <div key={i} aria-hidden="true" className="skeleton h-10 w-24 shrink-0 rounded-full" />)}
        {groups.map(({ track, items }) => {
          const Icon = track.icon;
          return (
            <div key={track.band} role="group" aria-label={track.label} className="flex shrink-0 items-center gap-1.5">
              <span className={`type-label inline-flex h-10 items-center gap-1.5 rounded-full px-3 ${track.tint} ${track.ink}`}>
                <Icon size={14} aria-hidden="true" />
                {track.label}
              </span>
              {items.map((item) => {
                const active = item.id === focused;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-id={item.id}
                    aria-current={active ? 'true' : undefined}
                    aria-label={`${item.id}: ${item.title}`}
                    onClick={() => onSelect(item.id)}
                    className={`bg-surface inline-flex h-10 shrink-0 snap-center items-center gap-1.5 rounded-full border pr-1.5 pl-3 ${
                      active ? `${track.ring} ${track.tint}` : 'border-line'
                    }`}
                  >
                    <span className={`size-2 rounded-full ${track.dot}`} aria-hidden="true" />
                    <span className="type-data-strong text-ink-primary">{item.id}</span>
                    <Pills id={item.id} results={results} variants={variants} />
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </nav>
  );
});

/**
 * The scenario explorer: the run's scenarios in four color-coded tracks with their full titles and
 * an outcome pill per agent. Selecting one moves the playhead to its first step.
 */
export function ScenarioExplorer({ layout }: { layout: 'sidebar' | 'strip' }) {
  const { state, actions } = useArena();
  const { scenarios, health } = useSuite();
  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;

  const groups = useMemo(() => {
    if (!suite) return [];
    const ids = state.scenarioIds.length > 0 ? new Set(state.scenarioIds) : null;
    const byId = new Map(suite.map((s) => [s.scenario_id, s]));
    const items: Item[] = (ids ? state.scenarioIds : suite.map((s) => s.scenario_id))
      .map((id) => byId.get(id))
      .filter((s): s is Scenario => s !== undefined)
      .map((s) => ({ id: s.scenario_id, title: s.title, band: s.band }));
    return TRACKS.map((track) => ({ track, items: items.filter((i) => i.band === track.band) })).filter((g) => g.items.length > 0);
  }, [suite, state.scenarioIds]);

  const results = useMemo(() => raceResults(state.streams, state.revealed), [state.streams, state.revealed]);
  const variants = useMemo(
    () => (['baseline', 'hardened'] as const).filter((v) => state.streams.some((s) => s.variant === v) || (state.paired && state.streams.every((s) => s.variant === null))),
    [state.streams, state.paired],
  );
  const loading = health.status === 'ready' ? Math.min(8, health.data.scenario_count) : 8;
  const props: ExplorerProps = {
    groups,
    focused: state.focusedScenarioId,
    results,
    paired: state.paired,
    variants,
    onSelect: actions.selectScenario,
    loading,
  };
  return layout === 'sidebar' ? <Sidebar {...props} /> : <PillStrip {...props} />;
}
