'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useArenaUrl, type PanelTab, type Solo } from '@/hooks/useArenaUrl';
import { useFableArena } from '@/hooks/useFableArena';
import { useIsLg, useIsMd } from '@/hooks/useMediaQuery';
import { useSuite } from '@/hooks/useSuite';
import { ArenaHeader } from '@/components/header/ArenaHeader';
import { StressLatticeSlot } from '@/components/header/StressLattice';
import { SPEEDS } from '@/lib/playhead';
import { ArenaFrame } from './ArenaFrame';
import { ArenaProviders, useArena, useArenaUi, type ArenaUi, type LedgerRequest } from './ArenaContext';
import { FailureMapSlot } from './FailureMapSlot';
import { LedgerPanel } from './LedgerPanel';
import { ScenarioRail } from './ScenarioRail';
import { TrackSlot } from './TrackSlot';

const URL_SYNC_MS = 400;

function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.getAttribute('role') === 'textbox'
  );
}

/** Arena keyboard shortcuts (frontend/DESIGN.md "Keyboard"), ignored while typing. */
function ArenaShortcuts() {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const isMd = useIsMd();
  const isLg = useIsLg();
  const latest = useRef({ state, actions, ui, isMd, isLg });
  useEffect(() => {
    latest.current = { state, actions, ui, isMd, isLg };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The ledger handles Esc first (collapsing an open row) and marks the event handled.
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTextTarget(event.target)) return;
      const { state, actions, ui, isMd, isLg } = latest.current;
      const onControl =
        event.target instanceof HTMLElement && ['BUTTON', 'A', 'SUMMARY'].includes(event.target.tagName);

      switch (event.key) {
        case ' ':
          if (onControl) return;
          actions.toggle();
          break;
        case 'ArrowLeft':
        case 'ArrowRight': {
          const dir = event.key === 'ArrowLeft' ? -1 : 1;
          if (event.shiftKey) {
            if (dir < 0) actions.previousScenario();
            else actions.nextScenario();
          } else if (event.target instanceof HTMLElement && event.target.getAttribute('role') === 'radio') {
            return;
          } else {
            actions.stepBy(dir);
          }
          break;
        }
        case 'Home':
          actions.seekHome();
          break;
        case 'End':
          actions.seekEnd();
          break;
        case '1':
        case '2':
        case '3':
          actions.setSpeed(SPEEDS[Number(event.key) - 1]!);
          break;
        case 'a':
        case 'A':
          if (state.paired) ui.setSolo('both');
          break;
        case 'b':
        case 'B':
          if (state.paired) ui.setSolo('baseline');
          break;
        case 'h':
        case 'H':
          if (state.paired) ui.setSolo('hardened');
          break;
        case 'l':
        case 'L':
          ui.togglePanel();
          break;
        case 'f':
        case 'F':
          ui.setPanel('faults');
          break;
        case '?':
          ui.toggleShortcuts();
          break;
        case 'Escape':
          if (ui.shortcutsOpen) ui.toggleShortcuts();
          else if (isMd && !isLg && ui.panel !== 'closed') {
            ui.setPanel('closed');
            ui.panelTrigger.current?.focus();
          }
          return;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return null;
}

/** The first focusable element in the arena. It opens the panel if it is collapsed. */
function SkipToLedger() {
  const ui = useArenaUi();
  return (
    <a
      href="#ledger"
      className="skip-link"
      onClick={(event) => {
        event.preventDefault();
        if (ui.panel === 'closed') ui.setPanel('ledger');
        requestAnimationFrame(() => document.getElementById('ledger')?.focus());
      }}
    >
      Skip to ledger
    </a>
  );
}

function LatticeBand() {
  const { state } = useArena();
  const ui = useArenaUi();
  const { scenarios } = useSuite();
  if (!ui.latticeOpen) return null;
  return (
    <div className="border-hairline hidden h-60 border-t md:block">
      <StressLatticeSlot
        scenarios={scenarios.status === 'ready' ? scenarios.data.scenarios : null}
        strain={state.strain}
        className="h-full !border-0"
      />
    </div>
  );
}

function ArenaEmpty({ runId }: { runId: string }) {
  return (
    <div className="grid min-h-svh place-items-center p-6">
      <p className="type-body-prose text-ink-secondary">
        Run <span className="font-mono">{runId}</span> is not available.{' '}
        <Link href="/" className="text-ink-primary underline">
          Back to launch
        </Link>
      </p>
    </div>
  );
}

function ArenaBody() {
  const { state } = useArena();
  const header = (
    <div className="sticky top-0 z-20 md:static">
      <ArenaHeader />
      <LatticeBand />
    </div>
  );
  if (state.lifecycle === 'unknown_run') {
    return (
      <>
        {header}
        <ArenaEmpty runId={state.runIds[0] ?? ''} />
      </>
    );
  }
  return <ArenaFrame header={header} rail={<ScenarioRail />} map={<FailureMapSlot />} panel={<LedgerPanel />} track={<TrackSlot />} />;
}

interface ArenaScreenProps {
  runId: string;
  pairId: string | null;
}

/**
 * `/` with a run loaded. Wires the URL (run, pair, s, step, speed, solo, panel, lattice) to the
 * arena engine and the UI state, then lays out the slots. Mount it with `key={runId + pairId}` so
 * a new run starts from a clean playhead.
 */
export function ArenaScreen({ runId, pairId }: ArenaScreenProps) {
  const url = useArenaUrl();
  const isLg = useIsLg();
  const arena = useFableArena({
    runId,
    pairId,
    initialStep: url.state.step,
    initialScenario: url.state.s,
    initialSpeed: url.state.speed,
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [ledgerRequest, setLedgerRequest] = useState<LedgerRequest | null>(null);
  const panelTrigger = useRef<HTMLElement | null>(null);
  const { update } = url;

  // step and speed ride the URL with router.replace, throttled so playback never floods the router.
  const { stepIndex, speed, focusedScenarioId } = arena.state;
  const hasSteps = arena.state.steps.length > 0;
  useEffect(() => {
    if (!hasSteps) return;
    const timer = setTimeout(
      () => update({ step: stepIndex, speed: speed === 4 ? null : speed, s: focusedScenarioId }, 'replace'),
      URL_SYNC_MS,
    );
    return () => clearTimeout(timer);
  }, [stepIndex, speed, focusedScenarioId, hasSteps, update]);

  const panel: PanelTab = url.state.panel ?? (isLg ? 'ledger' : 'closed');
  const setPanel = useCallback((tab: PanelTab) => update({ panel: tab }, 'replace'), [update]);
  const setSolo = useCallback((solo: Solo) => update({ solo: solo === 'both' ? null : solo }, 'replace'), [update]);

  const ui: ArenaUi = useMemo(
    () => ({
      solo: arena.state.paired ? url.state.solo : 'both',
      setSolo,
      panel,
      setPanel,
      togglePanel: () => setPanel(panel === 'closed' ? 'ledger' : 'closed'),
      latticeOpen: url.state.lattice,
      toggleLattice: () => update({ lattice: !url.state.lattice }, 'replace'),
      shortcutsOpen,
      toggleShortcuts: () => setShortcutsOpen((open) => !open),
      requestLedgerAt: (node) => {
        if (panel !== 'ledger') setPanel('ledger');
        setLedgerRequest((prev) => ({ node, nonce: (prev?.nonce ?? 0) + 1 }));
      },
      ledgerRequest,
      panelTrigger,
    }),
    [arena.state.paired, url.state.solo, url.state.lattice, setSolo, panel, setPanel, update, shortcutsOpen, ledgerRequest],
  );

  return (
    <ArenaProviders arena={arena} ui={ui}>
      <SkipToLedger />
      <ArenaShortcuts />
      <ArenaBody />
    </ArenaProviders>
  );
}
