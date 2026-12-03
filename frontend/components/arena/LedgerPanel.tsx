'use client';

import Link from 'next/link';
import { Message } from '@/components/ui/Message';
import { Segmented } from '@/components/ui/Segmented';
import type { PanelTab } from '@/hooks/useArenaUrl';
import { useArena, useArenaUi } from './ArenaContext';
import { EventLedger } from './ledger/EventLedger';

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

/**
 * The ledger panel. One element, three placements by CSS: docked 360px (collapsible) at lg, a
 * non-modal overlay drawer at md (no scrim, map stays interactive, Esc closes and focus returns to
 * the trigger), and inline in the page flow at sm. The rows are the virtualized EventLedger.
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
      className="ledger-drawer bg-obsidian-1 border-hairline flex min-h-0 flex-col md:absolute md:top-[100px] md:right-0 md:bottom-36 md:z-30 md:w-[360px] md:rounded-l-md md:shadow-overlay lg:static lg:z-20 lg:w-[360px] lg:rounded-none lg:border-l lg:shadow-none lg:data-[open=false]:hidden"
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
          className="flex min-h-0 flex-1 flex-col"
        >
          <EventLedger />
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
