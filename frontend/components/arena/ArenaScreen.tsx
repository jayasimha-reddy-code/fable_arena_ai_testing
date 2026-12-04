'use client';

import { m } from 'motion/react';
import { BookOpenText, CircleX, PanelRightClose, PanelRightOpen, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Message } from '@/components/ui/Message';
import { useArenaUrl, type ArenaView, type PanelTab, type Solo } from '@/hooks/useArenaUrl';
import { useFableArena } from '@/hooks/useFableArena';
import { SPEEDS } from '@/lib/playhead';
import { ArenaProviders, useArena, useArenaUi, type ArenaUi, type LedgerRequest } from './ArenaContext';
import { StateFlowMap } from './flow/StateFlowMap';
import { ProofSheet } from './ProofSheet';
import { RaceBar, TransportPill } from './RaceBar';
import { ScenarioExplorer } from './ScenarioExplorer';
import { StoryReplay } from './StoryReplay';
import { TraceDrawer } from './TraceDrawer';

const URL_SYNC_MS = 400;
const MODE_SPRING = { type: 'spring', stiffness: 520, damping: 44 } as const;

function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.getAttribute('role') === 'textbox'
  );
}

/** Arena keyboard shortcuts, ignored while typing. Esc is left to the drawers unless the key list is open. */
function ArenaShortcuts() {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const latest = useRef({ state, actions, ui });
  useEffect(() => {
    latest.current = { state, actions, ui };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTextTarget(event.target)) return;
      const { state, actions, ui } = latest.current;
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
          if (event.target instanceof HTMLElement && (event.target.getAttribute('role') === 'radio' || event.target.getAttribute('type') === 'range')) return;
          if (event.shiftKey) {
            if (dir < 0) actions.previousScenario();
            else actions.nextScenario();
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
        case 'm':
        case 'M':
          ui.setView(ui.view === 'story' ? 'map' : 'story');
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
          if (!ui.shortcutsOpen) return;
          ui.toggleShortcuts();
          break;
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

/** The first focusable element in the arena: it opens the Event Log. */
function SkipToLog() {
  const ui = useArenaUi();
  return (
    <a
      href="#ledger"
      className="skip-link"
      onClick={(event) => {
        event.preventDefault();
        ui.setPanel('ledger');
      }}
    >
      Skip to the event log
    </a>
  );
}

const MODES: readonly { value: ArenaView; label: string; icon: typeof BookOpenText }[] = [
  { value: 'story', label: 'Story Replay', icon: BookOpenText },
  { value: 'map', label: 'State Flow Map', icon: Workflow },
];

/** Story Replay or the State Flow Map, on a shared sliding pill. */
function ModeSwitch() {
  const ui = useArenaUi();
  return (
    <div role="radiogroup" aria-label="Center stage" className="bg-surface-sunken border-line inline-flex h-11 items-center gap-0.5 rounded-full border p-1">
      {MODES.map(({ value, label, icon: Icon }) => {
        const selected = ui.view === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => ui.setView(value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                ui.setView(value === 'story' ? 'map' : 'story');
              }
            }}
            className={`type-label relative inline-flex h-9 items-center gap-2 rounded-full px-4 ${selected ? 'text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'}`}
          >
            {selected && (
              <m.span layoutId="stage-mode" transition={MODE_SPRING} aria-hidden="true" className="bg-surface shadow-control absolute inset-0 z-0 rounded-full" />
            )}
            <Icon size={15} aria-hidden="true" className="relative z-10" />
            <span className="relative z-10">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function StageToolbar() {
  const ui = useArenaUi();
  const open = ui.panel !== 'closed';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ModeSwitch />
      <button
        type="button"
        aria-expanded={open}
        aria-controls="trace-drawer"
        onClick={ui.togglePanel}
        className="btn btn-secondary pointer-coarse:!h-11"
      >
        {open ? <PanelRightClose size={16} aria-hidden="true" /> : <PanelRightOpen size={16} aria-hidden="true" />}
        Trace & Faults
      </button>
    </div>
  );
}

function Notices() {
  const { state } = useArena();
  if (state.notices.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {state.notices.map((notice) => (
        <li
          key={notice.id}
          role="alert"
          className={`type-body flex items-start gap-2 rounded-md px-4 py-3 ${notice.tone === 'fail' ? 'bg-rose-tint text-rose-ink' : 'bg-amber-tint text-amber-ink'}`}
        >
          <CircleX size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            <Message text={notice.message} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function UnknownRun({ runId }: { runId: string }) {
  return (
    <div className="card mx-auto mt-6 flex max-w-xl flex-col items-start gap-3 p-6">
      <h2 className="type-headline">This run is not in the trace ledger</h2>
      <p className="type-body-prose text-ink-secondary">
        Run <span className="font-mono">{runId}</span> was not found. It may have been recorded against a different DuckDB file.
      </p>
      <Link href="/" className="btn btn-primary">
        Back to launch
      </Link>
    </div>
  );
}

/** Measures the race bar so the sticky sidebar always starts under it, whatever it wraps to. */
function useBarHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry?.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height);
      setHeight((prev) => (prev === next ? prev : next));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, height };
}

function ArenaBody() {
  const { state } = useArena();
  const ui = useArenaUi();
  const bar = useBarHeight();

  if (state.lifecycle === 'unknown_run') {
    return (
      <div className="px-4 pb-[calc(80px+var(--dev-inset))]">
        <UnknownRun runId={state.runIds[0] ?? ''} />
      </div>
    );
  }

  return (
    <div
      style={{ '--arena-bar': `${bar.height}px` } as CSSProperties}
      className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 pb-[calc(112px+var(--dev-inset))] md:px-4 md:pb-[calc(80px+var(--dev-inset))] lg:px-6"
    >
      <div ref={bar.ref} className="md:bg-canvas z-30 md:sticky md:top-[calc(var(--nav-h)-12px)] md:pt-3">
        <RaceBar />
      </div>
      <Notices />
      <div className="lg:hidden">
        <ScenarioExplorer layout="strip" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <aside
          aria-label="Scenario explorer"
          className="card hidden lg:sticky lg:top-[calc(var(--nav-h)+var(--arena-bar)+4px)] lg:block lg:max-h-[calc(100svh-var(--nav-h)-var(--arena-bar)-24px)] lg:overflow-y-auto"
        >
          <ScenarioExplorer layout="sidebar" />
        </aside>
        <div id="arena-stage" className="flex min-w-0 flex-col gap-4">
          <StageToolbar />
          {ui.view === 'story' ? <StoryReplay /> : <StateFlowMap />}
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-[calc(8px+env(safe-area-inset-bottom)+var(--dev-inset))] z-40 flex justify-center px-2 md:hidden">
        <TransportPill compact className="shadow-raised" />
      </div>
      <TraceDrawer />
      <ProofSheet />
    </div>
  );
}

interface ArenaScreenProps {
  runId: string;
  pairId: string | null;
}

/**
 * `/` with a run loaded. Wires the URL (run, pair, s, step, speed, solo, panel, view) to the arena
 * engine and the view state, then lays out the race bar, the scenario explorer and the center
 * stage. Mount it with `key={runId + pairId}` so a new run starts from a clean playhead.
 */
export function ArenaScreen({ runId, pairId }: ArenaScreenProps) {
  const url = useArenaUrl();
  const arena = useFableArena({
    runId,
    pairId,
    initialStep: url.state.step,
    initialScenario: url.state.s,
    initialSpeed: url.state.speed,
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [proofOpen, setProofOpenState] = useState(false);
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

  const panel: PanelTab = url.state.panel ?? 'closed';
  const setPanel = useCallback(
    (tab: PanelTab) => {
      if (tab !== 'closed') setProofOpenState(false);
      update({ panel: tab === 'closed' ? null : tab }, 'replace');
    },
    [update],
  );
  const setSolo = useCallback((solo: Solo) => update({ solo: solo === 'both' ? null : solo }, 'replace'), [update]);
  const setView = useCallback((view: ArenaView) => update({ view: view === 'story' ? null : view }, 'replace'), [update]);
  const setProofOpen = useCallback(
    (open: boolean) => {
      setProofOpenState(open);
      if (open && panel !== 'closed') update({ panel: null }, 'replace');
    },
    [panel, update],
  );

  const ui: ArenaUi = useMemo(
    () => ({
      solo: arena.state.paired ? url.state.solo : 'both',
      setSolo,
      panel,
      setPanel,
      togglePanel: () => setPanel(panel === 'closed' ? 'ledger' : 'closed'),
      view: url.state.view,
      setView,
      proofOpen,
      setProofOpen,
      shortcutsOpen,
      toggleShortcuts: () => setShortcutsOpen((open) => !open),
      requestLedgerAt: (node) => {
        if (panel !== 'ledger') setPanel('ledger');
        setLedgerRequest((prev) => ({ node, nonce: (prev?.nonce ?? 0) + 1 }));
      },
      ledgerRequest,
      panelTrigger,
    }),
    [arena.state.paired, url.state.solo, url.state.view, setSolo, panel, setPanel, setView, proofOpen, setProofOpen, shortcutsOpen, ledgerRequest],
  );

  return (
    <ArenaProviders arena={arena} ui={ui}>
      <SkipToLog />
      <ArenaShortcuts />
      <ArenaBody />
    </ArenaProviders>
  );
}
