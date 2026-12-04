'use client';

import { createContext, use, type ReactNode, type RefObject } from 'react';
import type { FableArena } from '@/hooks/useFableArena';
import type { ArenaView, PanelTab, Solo } from '@/hooks/useArenaUrl';
import type { State } from '@/lib/events';

/**
 * The arena engine is provided once and read by every slot (map, rail, track, ledger, header).
 * Components depend on this `{ state, actions, meta }` interface, never on the hook that
 * implements it, so a slot can be driven by a test double or a different source.
 */
export const ArenaContext = createContext<FableArena | null>(null);

export function useArena(): FableArena {
  const arena = use(ArenaContext);
  if (!arena) throw new Error('useArena must be used inside <ArenaContext>');
  return arena;
}

/** A request to show the latest ledger event at a state. 
once makes a repeat request distinct. */
export interface LedgerRequest {
  node: State;
  nonce: number;
}

/** View state that lives in the URL: which agent is shown, the center stage mode, the drawer. */
export interface ArenaUi {
  solo: Solo;
  setSolo: (solo: Solo) => void;
  /** The Engineering Trace & Faults drawer tab, or `closed`. Closed by default at every size. */
  panel: PanelTab;
  setPanel: (panel: PanelTab) => void;
  togglePanel: () => void;
  /** Story Replay (default) or the State Flow Map. */
  view: ArenaView;
  setView: (view: ArenaView) => void;
  /** The P5-P8 proof sheet. */
  proofOpen: boolean;
  setProofOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  toggleShortcuts: () => void;
  /** Map node Enter: open the event log and expand the latest event at that state. */
  requestLedgerAt: (node: State) => void;
  ledgerRequest: LedgerRequest | null;
  /** The control that opened a drawer, so Esc can return focus to it. */
  panelTrigger: RefObject<HTMLElement | null>;
}

export const ArenaUiContext = createContext<ArenaUi | null>(null);

export function useArenaUi(): ArenaUi {
  const ui = use(ArenaUiContext);
  if (!ui) throw new Error('useArenaUi must be used inside <ArenaUiContext>');
  return ui;
}

export function ArenaProviders({
  arena,
  ui,
  children,
}: {
  arena: FableArena;
  ui: ArenaUi;
  children: ReactNode;
}) {
  return (
    <ArenaContext value={arena}>
      <ArenaUiContext value={ui}>{children}</ArenaUiContext>
    </ArenaContext>
  );
}
