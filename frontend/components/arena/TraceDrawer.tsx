'use client';

import { Terminal } from 'lucide-react';
import { Message } from '@/components/ui/Message';
import { Segmented } from '@/components/ui/Segmented';
import { SlideOver } from '@/components/ui/SlideOver';
import type { PanelTab } from '@/hooks/useArenaUrl';
import { useArena, useArenaUi } from './ArenaContext';
import { EventLedger } from './EventLedger';
import { FaultInjectorTab } from './FaultInjectorTab';

const TABS = [
  { value: 'ledger', label: 'Event Log' },
  { value: 'faults', label: 'Quick Fault Injector' },
] as const;

const SHORTCUTS: readonly [string, string][] = [
  ['Space', 'play or pause'],
  ['Left / Right', 'step back or forward'],
  ['Shift + Left / Right', 'previous or next scenario'],
  ['Home / End', 'first step / last buffered step'],
  ['1 2 3', 'speed 1× 4× 16×'],
  ['A B H', 'paths for Both / Naive v1 / Hardened v2'],
  ['M', 'switch Story Replay and State Flow Map'],
  ['L', 'open or close this drawer'],
  ['F', 'open the fault injector'],
  ['Esc', 'collapse a row, then close the drawer'],
];

/**
 * The Engineering Trace & Faults drawer. It opens on demand from the right and never crowds the
 * stage: the Event Log (the virtualized ledger, the accessible twin of the story and the map) and
 * the Quick Fault Injector, which configures the next run.
 */
export function TraceDrawer() {
  const { state } = useArena();
  const ui = useArenaUi();
  const open = ui.panel !== 'closed';
  const tab: Exclude<PanelTab, 'closed'> = ui.panel === 'faults' ? 'faults' : 'ledger';
  return (
    <SlideOver
      id="trace-drawer"
      open={open}
      onClose={() => ui.setPanel('closed')}
      title="Engineering Trace & Faults"
      description={`Every persisted event of ${state.paired ? 'both runs' : 'the run'}, numbered by seq.`}
      icon={Terminal}
      iconTone="bg-surface-sunken text-ink-primary"
    >
      <div className="border-line flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <Segmented<Exclude<PanelTab, 'closed'>> label="Drawer tab" value={tab} options={TABS} onChange={ui.setPanel} />
        <button type="button" className="btn btn-ghost !px-2" aria-pressed={ui.shortcutsOpen} onClick={ui.toggleShortcuts}>
          Keys
        </button>
      </div>
      {state.notices.length > 0 && (
        <ul className="flex flex-col">
          {state.notices.map((notice) => (
            <li
              key={notice.id}
              role="alert"
              className={`type-caption border-line border-b px-4 py-2 ${notice.tone === 'fail' ? 'bg-rose-tint text-rose-ink' : 'bg-amber-tint text-amber-ink'}`}
            >
              <Message text={notice.message} />
            </li>
          ))}
        </ul>
      )}
      {ui.shortcutsOpen && (
        <dl className="type-caption border-line grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b px-4 py-3">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="contents">
              <dt className="text-ink-primary font-mono">{keys}</dt>
              <dd className="text-ink-secondary">{action}</dd>
            </div>
          ))}
        </dl>
      )}
      {tab === 'ledger' ? (
        <section id="ledger" tabIndex={-1} aria-label={`Event log for ${state.focusedScenarioId ?? 'the run'}`} className="flex min-h-0 flex-1 flex-col">
          <EventLedger />
        </section>
      ) : (
        <FaultInjectorTab />
      )}
    </SlideOver>
  );
}
