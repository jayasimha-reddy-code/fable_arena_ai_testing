'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Message } from '@/components/ui/Message';
import { Segmented } from '@/components/ui/Segmented';
import type { PanelTab } from '@/hooks/useArenaUrl';
import type { TraceEvent } from '@/lib/events';
import { summarizeEvent, VERDICT_GLYPH } from '@/lib/ledger';
import { useArena, useArenaUi } from './ArenaContext';

const TABS = [
  { value: 'ledger', label: 'Ledger' },
  { value: 'faults', label: 'Fault injector' },
] as const;

const SHORTCUTS: readonly [string, string][] = [
  ['Space', 'play or pause'],
  ['← →', 'step back or forward'],
  ['Shift + ← →', 'previous or next scenario'],
  ['Home / End', 'first step / last buffered step'],
  ['1 2 3', 'speed 1× 4× 16×'],
  ['A B H', 'show Both / Baseline / Hardened'],
  ['L', 'toggle the ledger'],
  ['F', 'open the fault injector'],
  ['Esc', 'collapse, close the drawer, unpin'],
];

interface Row {
  event: TraceEvent;
  variant: 'baseline' | 'hardened' | null;
}

function useLedgerRows(): Row[] {
  const { state } = useArena();
  const ui = useArenaUi();
  return useMemo(() => {
    const focus = state.focusedScenarioId;
    if (!focus) return [];
    const rows: Row[] = [];
    for (const stream of state.streams) {
      if (ui.solo !== 'both' && stream.variant !== ui.solo) continue;
      const upTo = state.revealed[stream.runId] ?? 0;
      for (const event of stream.events) {
        if (event.seq > upTo) break;
        if (event.scenario_id === focus) rows.push({ event, variant: stream.variant });
      }
    }
    // Rows align by (scenario, turn): baseline first, then hardened, each in seq order.
    const rank = (v: Row['variant']) => (v === 'hardened' ? 1 : 0);
    return rows.sort(
      (a, b) =>
        (a.event.turn ?? -1) - (b.event.turn ?? -1) ||
        rank(a.variant) - rank(b.variant) ||
        a.event.seq - b.event.seq,
    );
  }, [state.focusedScenarioId, state.streams, state.revealed, ui.solo]);
}

function VerdictBadge({ event }: { event: TraceEvent }) {
  if (event.type !== 'constraint.check') return null;
  const { property_id, verdict, agent_attempted } = event.result;
  const tone =
    verdict === 'pass'
      ? 'bg-slate-2 text-ink-tertiary'
      : verdict === 'blocked'
        ? 'bg-amber-wash text-fault-amber'
        : 'bg-crimson-wash text-fault-crimson-ink';
  return (
    <span
      aria-label={`${property_id} ${verdict}${agent_attempted ? ', attempted by the agent' : ''}`}
      className={`type-micro inline-block h-4 rounded-xs px-1 ${tone} ${
        agent_attempted ? 'outline outline-1 -outline-offset-1' : ''
      }`}
    >
      {property_id} {VERDICT_GLYPH[verdict]}
    </span>
  );
}

function Ledger() {
  const { state } = useArena();
  const rows = useLedgerRows();
  const visible = rows.length > 400 ? rows.slice(-400) : rows;
  if (state.steps.length === 0) {
    return (
      <p className="type-body-prose text-ink-secondary p-3">
        Launch a run to stream events here. Each row is one persisted trace event, numbered by seq.
      </p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="type-body-prose text-ink-secondary p-3">
        No events for {state.focusedScenarioId} at this point in the replay.
      </p>
    );
  }
  return (
    <ol className="flex flex-col">
      {visible.map(({ event, variant }) => (
        <li
          key={`${event.run_id}:${event.seq}`}
          className="type-data text-ink-secondary hover:bg-slate-2 hover:text-ink-primary border-hairline grid min-h-8 grid-cols-[2.5rem_1.75rem_auto_minmax(0,1fr)_auto] items-center gap-2 border-b px-3 pointer-coarse:min-h-11"
        >
          <span className="type-micro text-ink-tertiary text-right">{event.seq}</span>
          <span className="type-micro">t{event.turn ?? '·'}</span>
          <span className="text-ink-primary">
            {variant && (
              <span aria-label={variant} className="type-micro text-ink-tertiary mr-1">
                {variant === 'baseline' ? '◌' : '●'}
              </span>
            )}
            {event.type}
          </span>
          <span className="truncate">{summarizeEvent(event)}</span>
          <VerdictBadge event={event} />
        </li>
      ))}
    </ol>
  );
}

/**
 * The ledger panel. One element, three placements by CSS: docked 360px (collapsible) at lg, a
 * non-modal overlay drawer at md (no scrim, map stays interactive, Esc closes and focus returns to
 * the trigger), and inline in the page flow at sm. Task 3.5 replaces the plain rows with the
 * virtualized ledger and the inline inspector.
 */
export function LedgerPanel() {
  const { state } = useArena();
  const ui = useArenaUi();
  const open = ui.panel !== 'closed';
  const tab: Exclude<PanelTab, 'closed'> = ui.panel === 'faults' ? 'faults' : 'ledger';

  return (
    <aside
      id="ledger-panel"
      data-open={open}
      aria-label="Event ledger"
      className="ledger-drawer bg-obsidian-1 border-hairline flex min-h-0 flex-col md:absolute md:top-[100px] md:right-0 md:bottom-36 md:z-30 md:w-[360px] md:rounded-l-md md:shadow-overlay lg:static lg:z-20 lg:w-[360px] lg:rounded-none lg:border-l lg:shadow-none"
    >
      <div className="border-hairline flex items-center justify-between gap-2 border-b p-2">
        <Segmented<Exclude<PanelTab, 'closed'>>
          label="Panel"
          value={tab}
          options={TABS}
          onChange={(value) => ui.setPanel(value)}
        />
        <button
          type="button"
          className="btn btn-ghost hidden md:inline-flex"
          aria-label="Close the ledger panel"
          onClick={() => ui.setPanel('closed')}
        >
          Close
        </button>
      </div>

      {state.notices.length > 0 && (
        <ul className="flex flex-col">
          {state.notices.map((notice) => (
            <li
              key={notice.id}
              role="alert"
              className={`type-caption border-hairline border-b px-3 py-2 ${
                notice.tone === 'fail' ? 'bg-crimson-wash text-fault-crimson-ink' : 'bg-amber-wash text-fault-amber'
              }`}
            >
              <Message text={notice.message} />
            </li>
          ))}
        </ul>
      )}

      {ui.shortcutsOpen && (
        <dl className="type-micro border-hairline grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-b p-3">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="contents">
              <dt className="text-ink-primary">{keys}</dt>
              <dd className="text-ink-secondary">{action}</dd>
            </div>
          ))}
        </dl>
      )}

      {tab === 'ledger' ? (
        <section
          id="ledger"
          tabIndex={-1}
          aria-label={`Ledger for ${state.focusedScenarioId ?? 'the run'}`}
          className="min-h-0 flex-1 overflow-y-auto md:overflow-y-auto"
        >
          <h2 className="type-title border-hairline sticky top-0 border-b bg-obsidian-1 px-3 py-2">
            {state.focusedScenarioId ?? 'Ledger'}
          </h2>
          <Ledger />
        </section>
      ) : (
        <section id="ledger" tabIndex={-1} className="flex flex-col gap-3 p-3">
          <p className="type-body-prose text-ink-secondary">
            The fault injector configures the next run; the API cannot change a run that has
            already started. Faults are set through mutation operators and the chaos rate.
          </p>
          <Link href="/designer" className="btn btn-secondary self-start">
            Open the Designer
          </Link>
        </section>
      )}
    </aside>
  );
}
