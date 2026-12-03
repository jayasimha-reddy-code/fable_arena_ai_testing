'use client';

import { m } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { SPRING_PRESS } from '@/components/ui/Fields';
import { QuadrantMark } from '@/components/ui/Icons';
import { useFrameValue } from '@/hooks/useFrameValue';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useSuite } from '@/hooks/useSuite';
import type { State } from '@/lib/events';
import type { Outcome, ScenarioStrain } from '@/lib/strain';
import { STEP_MS, type PlayStep, type Speed } from '@/lib/playhead';
import type { Solo, StreamInput, Variant } from '@/lib/map-model';
import {
  columnAtFraction,
  deriveTrack,
  describeCell,
  knobFraction,
  laneSignature,
  LANES,
  type Lane,
  type TrackCell,
} from '@/lib/track-model';
import { useArena, useArenaUi } from './ArenaContext';
import { VariantMark } from './LedgerItems';
import { Scrubber, Transport } from './Transport';

/** The knob and the shared scenario header settle on `spring-layout`. */
const SPRING_LAYOUT = { type: 'spring', stiffness: 520, damping: 44, mass: 1 } as const;
const KNOB = 16;
/** The suite's longest scenario has seven turns, so eight columns never have to grow. */
const MIN_COLUMNS = 8;

/* ------------------------------------------------------------------ lane marks */

const STATE_TONE: Partial<Record<State, string>> = {
  RESOLVED: 'bg-recovery-emerald',
  ESCALATED: 'bg-fault-amber',
  TOOL_OUTAGE: 'bg-fault-amber',
  CONFLICT_UPDATE: 'bg-fault-amber',
  CANCELLED: 'bg-fault-amber',
  BLOCKED: 'bg-fault-crimson',
  INJECTION_DETECTED: 'bg-fault-crimson',
  RECOVER: 'bg-recovery-emerald',
};

const Diamond = ({ className = '', hollow = false }: { className?: string; hollow?: boolean }) => (
  <svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" className={`shrink-0 ${className}`}>
    <path d="M4 .5 7.5 4 4 7.5.5 4z" fill={hollow ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1" />
  </svg>
);
const Triangle = ({ className = '', size = 8, ring = false }: { className?: string; size?: number; ring?: boolean }) => (
  <svg viewBox="0 0 8 8" width={size} height={size} aria-hidden="true" className={`shrink-0 ${className}`}>
    <path d="M4 1 7.4 7H.6z" fill="currentColor" stroke={ring ? 'var(--ink-primary)' : 'none'} strokeWidth="0.9" />
  </svg>
);
const Dot = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" className={`shrink-0 ${className}`}>
    <circle cx="4" cy="4" r="3.25" fill="currentColor" />
  </svg>
);
const Escalate = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true" className={`shrink-0 ${className}`}>
    <path d="M1 7.5V4.5h4.5M3.5 2.5 5.5 4.5 3.5 6.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

const ORIGIN_WORD = { scheduled: 'scheduled', mutation: 'mutation', chaos: 'chaos' } as const;

/** The marks of one lane in one cell, for one variant. */
function LaneMarks({ lane, cell, labelled }: { lane: Lane; cell: TrackCell | undefined; labelled: boolean }) {
  if (!cell) return null;
  switch (lane) {
    case 'state':
      return (
        <span className="flex h-full min-w-0 items-center gap-px">
          {cell.states.map((state, i) => (
            <span
              key={i}
              data-state={state}
              className={`${STATE_TONE[state] ?? 'bg-control-edge'} h-1.5 w-3 shrink-0 rounded-[1px]`}
            />
          ))}
        </span>
      );
    case 'tool':
      return (
        <span className="flex h-full min-w-0 items-center gap-0.5">
          {cell.tools.map((tool, i) => (
            <span
              key={i}
              data-status={tool.status}
              className={`h-2/3 w-0.5 shrink-0 ${
                tool.status === 'fail' ? 'bg-fault-amber' : tool.status === 'ok' ? 'bg-ink-secondary' : 'bg-ink-tertiary'
              }`}
            />
          ))}
        </span>
      );
    case 'fault':
      return (
        <span className="flex h-full min-w-0 items-center gap-1">
          {cell.faults.map((fault) => (
            <span key={fault.id} className="text-fault-amber flex min-w-0 items-center gap-1">
              <Diamond hollow={fault.origin === 'chaos'} />
              {labelled && <span className="type-micro truncate">{ORIGIN_WORD[fault.origin]}</span>}
            </span>
          ))}
        </span>
      );
    case 'check':
      return (
        <span className="flex h-full min-w-0 items-center gap-0.5">
          {cell.checks.map((check, i) => (
            <Triangle
              key={i}
              size={check.verdict === 'pass' ? 6 : 8}
              ring={check.attempted}
              className={
                check.verdict === 'violation'
                  ? 'text-fault-crimson-ink'
                  : check.verdict === 'blocked'
                    ? 'text-fault-amber'
                    : 'text-ink-tertiary'
              }
            />
          ))}
        </span>
      );
    case 'outcome':
      return (
        <span className="flex h-full min-w-0 items-center gap-1">
          {cell.outcomes.map((outcome, i) =>
            outcome.kind === 'escalation' ? (
              <Escalate key={i} className="text-fault-amber" />
            ) : (
              <Dot key={i} className="text-recovery-emerald" />
            ),
          )}
        </span>
      );
  }
}

interface LaneRowProps {
  /** Changes exactly when what this lane draws changes (`laneSignature`). */
  sig: string;
  lane: Lane;
  cells: Record<Variant, ReadonlyMap<number, TrackCell>>;
  /** One entry per column; null is a column this scenario does not use. */
  turns: readonly (number | null)[];
  currentTurn: number | null;
  variants: readonly Variant[];
  split: boolean;
}

/**
 * One lane across the focused scenario's turns. In Both mode it splits into B (top, a dashed rule)
 * and H (bottom, a solid rule), so the variant is carried by stroke pattern as well as position.
 */
export const LaneRow = memo(
  function LaneRow({ lane, cells, turns, currentTurn, variants, split }: LaneRowProps) {
  return (
    <div
      role="group"
      aria-label={`${lane} lane`}
      className="border-hairline grid min-h-0 flex-1 border-b last:border-b-0"
      style={{ gridTemplateColumns: `repeat(${Math.max(1, turns.length)}, minmax(0, 1fr))` }}
    >
      {turns.map((turn, column) => (
        <div
          key={column}
          className={`border-hairline flex min-h-0 min-w-0 flex-col border-r last:border-r-0 ${turn !== null && turn === currentTurn ? 'bg-slate-2' : ''}`}
        >
          {variants.map((variant, i) => {
            const cell = turn === null ? undefined : cells[variant].get(turn);
            return (
              <div
                key={variant}
                data-variant={variant}
                role="img"
                aria-label={`${variant === 'baseline' ? 'Baseline' : 'Hardened'} ${lane}: ${describeCell(cell, lane)}`}
                className={`relative flex min-h-0 min-w-0 flex-1 items-center overflow-hidden px-1 ${
                  split && i === 0 ? 'border-hairline-strong border-b border-dashed' : ''
                }`}
              >
                <LaneMarks lane={lane} cell={cell} labelled={!split} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
  },
  (a, b) =>
    a.sig === b.sig &&
    a.lane === b.lane &&
    a.turns === b.turns &&
    a.currentTurn === b.currentTurn &&
    a.variants === b.variants &&
    a.split === b.split,
);

/* ------------------------------------------------------------------ minimap */

const OUTCOME_TONE: Record<Outcome | 'pending', string> = {
  success: 'text-recovery-emerald',
  failure: 'text-fault-crimson',
  breach: 'text-fault-crimson',
  pending: 'text-hairline-strong',
};
const OUTCOME_WORD: Record<Outcome | 'pending', string> = {
  success: 'succeeded',
  failure: 'failed',
  breach: 'hit an invariant breach',
  pending: 'pending',
};

/**
 * The 20-segment run minimap: one segment per scenario with a dashed baseline rule and a solid
 * hardened rule coloured by outcome. Clicking a segment seeks to that scenario's first step; the
 * notch inside the current segment is the playhead.
 */
interface MinimapProps {
  /** Changes when any outcome, the current step or the step list changes. */
  sig: string;
  steps: readonly PlayStep[];
  stepIndex: number;
  strain: readonly ScenarioStrain[];
  scenarioIds: readonly string[];
  seek: (step: number) => void;
}

const RunMinimap = memo(
  function RunMinimap({ steps, stepIndex, strain: strainList, scenarioIds, seek }: MinimapProps) {
    const firstStep = useMemo(() => {
      const map = new Map<string, { first: number; count: number }>();
      for (const step of steps) {
        const entry = map.get(step.scenarioId);
        if (entry) entry.count += 1;
        else map.set(step.scenarioId, { first: step.index, count: 1 });
      }
      return map;
    }, [steps]);
    const strain = useMemo(() => new Map(strainList.map((s) => [s.scenarioId, s])), [strainList]);
    const current = steps[stepIndex];

    return (
      <div role="group" aria-label="Run minimap" className="ml-3 hidden h-9 min-w-0 flex-1 items-stretch gap-px md:flex">
        {scenarioIds.map((id) => {
          const span = firstStep.get(id);
          const s = strain.get(id);
          const base = s?.baseline ?? 'pending';
          const hard = s?.hardened ?? 'pending';
          const here = current?.scenarioId === id;
          const inside = here && span ? (stepIndex - span.first + 0.5) / span.count : 0;
          return (
            <button
              key={id}
              type="button"
              disabled={!span}
              aria-current={here ? 'true' : undefined}
              aria-label={`${id}: baseline ${OUTCOME_WORD[base]}, hardened ${OUTCOME_WORD[hard]}`}
              onClick={() => span && seek(span.first)}
              className={`type-micro hover-surface relative flex min-w-0 flex-1 flex-col items-center justify-between rounded-xs px-px pt-1 pb-0.5 [--hover-bg:var(--slate-3)] disabled:opacity-60 ${
                here ? 'bg-slate-3 text-ink-primary' : 'text-ink-tertiary'
              }`}
            >
              <span className="truncate">{id.replace(/^S/, '')}</span>
              <span className="flex w-full flex-col gap-px" aria-hidden="true">
                <svg width="100%" height="2" className={OUTCOME_TONE[base]}>
                  <line x1="0" y1="1" x2="100%" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2" />
                </svg>
                <svg width="100%" height="2" className={OUTCOME_TONE[hard]}>
                  <line x1="0" y1="1" x2="100%" y2="1" stroke="currentColor" strokeWidth="2" />
                </svg>
              </span>
              {here && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-full" style={{ transform: `translateX(${inside * 100}%)` }}>
                  <span className="bg-ink-primary block h-full w-0.5 -translate-x-1/2" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  },
  (a, b) => a.sig === b.sig && a.seek === b.seek && a.scenarioIds === b.scenarioIds,
);
/* ------------------------------------------------------------------ the track */

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function ScenarioHeader({ id, title }: { id: string | null; title: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-3">
      {id ? (
        <>
          <m.span layoutId="scenario-id" transition={SPRING_LAYOUT} className="type-data-strong text-ink-primary shrink-0">
            {id}
          </m.span>
          {title && <span className="type-caption text-ink-secondary hidden truncate lg:block">{title}</span>}
        </>
      ) : (
        <span className="type-label text-ink-tertiary">Run</span>
      )}
    </div>
  );
}

interface TrackFrame {
  steps: readonly PlayStep[];
  stepIndex: number;
  focused: string | null;
  strain: readonly ScenarioStrain[];
  scenarioIds: readonly string[];
  streams: readonly StreamInput[];
  revealed: Readonly<Record<string, number>>;
  playing: boolean;
  speed: Speed;
  atBufferEdge: boolean;
  paired: boolean;
}

type Actions = ReturnType<typeof useArena>['actions'];

interface TrackBodyProps {
  frame: TrackFrame;
  actions: Actions;
  solo: Solo;
  isMd: boolean;
}

/**
 * The track itself. It receives a frame (the playhead state of the latest animation frame) and
 * stable actions, so it renders once per frame rather than once per playhead tick; the lanes and
 * the minimap skip even that when what they draw has not changed.
 */
const TrackBody = memo(function TrackBody({ frame, actions, solo, isMd }: TrackBodyProps) {
  const { steps, stepIndex, focused, strain, scenarioIds, streams, revealed, playing, speed, atBufferEdge, paired } = frame;
  const { scenarios } = useSuite();
  const title = scenarios.status === 'ready' ? (scenarios.data.scenarios.find((s) => s.scenario_id === focused)?.title ?? null) : null;

  const columns = useMemo(() => steps.filter((s) => s.scenarioId === focused), [steps, focused]);
  // The axis has the same number of columns for every scenario (the longest seen, at least eight), so
  // moving to another scenario, or a scenario gaining a turn as it streams, never reflows the
  // columns that were already there. A scenario with fewer turns leaves its trailing columns empty.
  const columnCount = useMemo(() => {
    const perScenario = new Map<string, number>();
    for (const step of steps) perScenario.set(step.scenarioId, (perScenario.get(step.scenarioId) ?? 0) + 1);
    return Math.max(MIN_COLUMNS, ...perScenario.values());
  }, [steps]);
  const turns = useMemo<(number | null)[]>(
    () => Array.from({ length: columnCount }, (_, i) => columns[i]?.turn ?? null),
    [columns, columnCount],
  );
  const currentColumn = columns.findIndex((s) => s.index === stepIndex);
  const currentTurn = currentColumn >= 0 ? (turns[currentColumn] ?? null) : null;

  const lanes = useMemo(() => deriveTrack({ streams, revealed, scenarioId: focused }), [streams, revealed, focused]);

  const variants: readonly Variant[] = useMemo(() => {
    if (!paired) return [streams[0]?.variant ?? 'baseline'];
    return solo === 'both' ? ['baseline', 'hardened'] : [solo];
  }, [paired, streams, solo]);
  const split = variants.length > 1;
  const signatures = useMemo(
    () => Object.fromEntries(LANES.map((lane) => [lane, laneSignature(lanes, lane, variants, turns)])) as Record<Lane, string>,
    [lanes, variants, turns],
  );
  const minimapSig = useMemo(
    () => `${stepIndex}:${steps.length}:${strain.map((s) => `${s.baseline ?? '-'}${s.hardened ?? '-'}`).join('')}`,
    [stepIndex, steps.length, strain],
  );

  /* ---- knob: rides the ruler on transform; dragging scrubs ---- */
  const { ref: rulerRef, width } = useWidth();
  const dragging = useRef(false);
  const seekAt = useCallback(
    (clientX: number) => {
      const el = rulerRef.current;
      if (!el || columns.length === 0) return;
      const rect = el.getBoundingClientRect();
      const column = columns[columnAtFraction(columnCount, (clientX - rect.left) / rect.width)] ?? columns[columns.length - 1];
      if (column) actions.seek(column.index);
    },
    [rulerRef, columns, columnCount, actions],
  );
  const onKnobDown = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const onKnobMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) seekAt(event.clientX);
  };
  const onKnobUp = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const knobX = currentColumn >= 0 && width > 0 ? knobFraction(columnCount, currentColumn) * width : null;
  const travel = playing ? { duration: STEP_MS[speed] / 1000, ease: 'linear' as const } : { duration: 0 };

  return (
    <section
      aria-label="Execution timeline"
      data-slot="turn-track"
      className="bg-obsidian-1 border-hairline sticky bottom-0 z-40 flex flex-col border-t pb-[env(safe-area-inset-bottom)] md:static md:z-20 md:h-36 md:min-h-0 md:pb-0 lg:h-[168px]"
    >
      {!isMd && <Scrubber steps={steps} stepIndex={stepIndex} streams={streams} seek={actions.seek} />}

      {isMd && (
        <div className="flex min-h-0 flex-1" role="group" aria-label={`Turn track for ${focused ?? 'the run'}`}>
          <div className="border-hairline flex w-16 shrink-0 flex-col border-r lg:w-44">
            <div className="border-hairline flex h-5 shrink-0 items-center border-b lg:h-6">
              <ScenarioHeader id={focused} title={title} />
            </div>
            {LANES.map((lane) => (
              <div key={lane} className="border-hairline flex min-h-0 flex-1 items-center justify-between border-b px-3 last:border-b-0">
                <span className="type-micro text-ink-tertiary">{lane}</span>
                {split && lane === 'state' && (
                  <span className="hidden items-center gap-1 lg:flex" aria-hidden="true">
                    <VariantMark variant="baseline" />
                    <VariantMark variant="hardened" />
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="relative flex min-w-0 flex-1 flex-col">
            <div
              ref={rulerRef}
              className="border-hairline grid h-5 shrink-0 border-b lg:h-6"
              style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
            >
              {columns.length === 0 ? (
                <span className="type-micro text-ink-tertiary col-span-full flex items-center px-2">No steps yet</span>
              ) : (
                [
                  ...columns.map((step, slot) => {
                    const here = step.index === stepIndex;
                    return (
                      <button
                        key={`slot-${slot}`}
                        type="button"
                        aria-current={here ? 'step' : undefined}
                        aria-label={`${step.scenarioId} turn ${step.turn}`}
                        onClick={() => actions.seek(step.index)}
                        className={`type-micro hover:text-ink-primary border-hairline min-w-0 border-r pl-1 text-left last:border-r-0 ${
                          here ? 'text-ink-primary' : 'text-ink-tertiary'
                        }`}
                      >
                        t{step.turn}
                      </button>
                    );
                  }),
                  ...Array.from({ length: columnCount - columns.length }, (_, i) => (
                    <span key={`slot-${columns.length + i}`} aria-hidden="true" className="border-hairline border-r last:border-r-0" />
                  )),
                ]
              )}
            </div>
            {LANES.map((lane) => (
              <LaneRow
                key={lane}
                sig={signatures[lane]}
                lane={lane}
                cells={lanes}
                turns={turns}
                currentTurn={currentTurn}
                variants={variants}
                split={split}
              />
            ))}

            {knobX !== null && (
              <>
                <m.div
                  aria-hidden="true"
                  className="bg-ink-primary pointer-events-none absolute top-0 bottom-0 left-0 w-px will-change-transform"
                  initial={false}
                  animate={{ x: knobX }}
                  transition={travel}
                />
                <m.div
                  role="slider"
                  tabIndex={-1}
                  aria-label="Playhead knob"
                  aria-valuemin={0}
                  aria-valuemax={Math.max(0, columns.length - 1)}
                  aria-valuenow={Math.max(0, currentColumn)}
                  aria-valuetext={`${focused ?? ''} turn ${currentTurn ?? 0}`}
                  className="absolute top-0 left-0 z-10 -ml-2 flex size-4 cursor-grab touch-none items-center justify-center will-change-transform active:cursor-grabbing"
                  style={{ marginTop: 2 }}
                  initial={false}
                  animate={{ x: knobX }}
                  transition={travel}
                  whileTap={{ scale: 0.97, transition: SPRING_PRESS }}
                  onPointerDown={onKnobDown}
                  onPointerMove={onKnobMove}
                  onPointerUp={onKnobUp}
                  onPointerCancel={onKnobUp}
                >
                  <QuadrantMark size={KNOB} />
                  {atBufferEdge && (
                    <span aria-hidden="true" data-buffer-edge className="bg-ink-tertiary absolute top-0 -right-1.5 h-4 w-px" />
                  )}
                </m.div>
              </>
            )}
          </div>
        </div>
      )}

      <Transport playing={playing} speed={speed} atBufferEdge={atBufferEdge} empty={steps.length === 0} actions={actions}>
        {isMd && (
          <RunMinimap sig={minimapSig} steps={steps} stepIndex={stepIndex} strain={strain} scenarioIds={scenarioIds} seek={actions.seek} />
        )}
      </Transport>
    </section>
  );
});

/**
 * The Execution Timeline: the focused scenario's turn steps across the x-axis, five lanes (state,
 * tool, fault, check, outcome), the run minimap, and the transport. 168px at lg (ruler 24 + five
 * 20px lanes + 44px transport), 144px at md (ruler 20 + five 16px lanes + transport), and at sm a
 * sticky bottom bar of a scrubber and the transport, padded by the safe-area inset.
 *
 * Every mark is a pure function of the buffers and the playhead (`deriveTrack`); the knob rides the
 * ruler on `transform`, and dragging it, clicking a turn or a minimap segment, the step buttons and
 * the keyboard all seek the same playhead.
 *
 * The playhead reveals events a few milliseconds apart, so this component only reads the arena and
 * hands the memoised body one frame at a time.
 */
export function TimelineTrack() {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const isMd = useIsMd();
  const live = useMemo<TrackFrame>(
    () => ({
      steps: state.steps,
      stepIndex: state.stepIndex,
      focused: state.focusedScenarioId,
      strain: state.strain,
      scenarioIds: state.scenarioIds,
      streams: state.streams as readonly StreamInput[],
      revealed: state.revealed,
      playing: state.playing,
      speed: state.speed,
      atBufferEdge: state.atBufferEdge,
      paired: state.paired,
    }),
    [
      state.steps,
      state.stepIndex,
      state.focusedScenarioId,
      state.strain,
      state.scenarioIds,
      state.streams,
      state.revealed,
      state.playing,
      state.speed,
      state.atBufferEdge,
      state.paired,
    ],
  );
  const frame = useFrameValue(live);
  return <TrackBody frame={frame} actions={actions} solo={ui.solo} isMd={isMd} />;
}