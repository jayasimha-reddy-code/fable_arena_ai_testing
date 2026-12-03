'use client';

import Link from 'next/link';
import { AnimatePresence, m } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { LaneRow } from '@/components/arena/TimelineTrack';
import { VariantMark } from '@/components/arena/LedgerItems';
import { PBadge } from '@/components/ui/PBadge';
import type { Scenario } from '@/lib/api-types';
import {
  DIMENSIONS,
  DIMENSION_SHORT,
  arenaLink,
  groupRowsByBand,
  signed,
  stepIndexOf,
  type DeltaCell,
  type DeltaRow,
  type DimensionName,
} from '@/lib/diff-model';
import type { StreamInput, Variant } from '@/lib/map-model';
import type { PlayStep } from '@/lib/playhead';
import { LANES, deriveTrack, laneSignature } from '@/lib/track-model';

const SPRING_LAYOUT = { type: 'spring', stiffness: 520, damping: 44, mass: 1 } as const;
const BAND_SHORT: Record<Scenario['band'], string> = {
  budget_collisions: 'BUD',
  tool_failures: 'TOOL',
  midflight_chaos: 'CHAOS',
  adversarial: 'ADV',
};

/** The clip-path reveal of the ledger row, reused: 240ms in, 180ms out, `ease-snap` / `ease-exit`. */
const REVEAL = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } as const;
const HIDE = { duration: 0.18, ease: [0.4, 0, 1, 1] } as const;

/** One cell. `\u00b7` is "no change"; a 6px amber notch marks a nonzero delta nothing explains. */
function MatrixCell({
  row,
  dimension,
  cell,
  focused,
  onFocus,
  onActivate,
}: {
  row: DeltaRow;
  dimension: DimensionName;
  cell: DeltaCell | null;
  focused: boolean;
  onFocus: () => void;
  onActivate: () => void;
}) {
  const tone = !cell
    ? 'bg-obsidian-1 text-ink-tertiary'
    : cell.delta > 0
      ? 'bg-emerald-wash text-recovery-emerald'
      : 'bg-crimson-wash text-fault-crimson-ink';
  const label = cell
    ? `${row.scenarioId} ${dimension.replace('_', ' ')}: baseline ${cell.baseline.toFixed(3)}, hardened ${cell.hardened.toFixed(3)}, change ${signed(cell.delta)}${
        cell.unattributed ? ', not attributed to any constraint check' : ''
      }`
    : `${row.scenarioId} ${dimension.replace('_', ' ')}: no change`;
  return (
    <button
      type="button"
      role="gridcell"
      tabIndex={focused ? 0 : -1}
      data-row={row.scenarioId}
      data-dim={dimension}
      data-unattributed={cell?.unattributed || undefined}
      aria-label={label}
      onFocus={onFocus}
      onClick={onActivate}
      className={`type-micro relative h-7 min-w-0 rounded-xs pointer-coarse:h-8 ${tone}`}
    >
      {cell ? signed(cell.delta) : '\u00b7'}
      {cell?.unattributed && (
        <span
          aria-hidden="true"
          className="bg-fault-amber absolute top-0 right-0 size-1.5"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
        />
      )}
    </button>
  );
}

interface DetailProps {
  row: DeltaRow;
  scenario: Scenario | undefined;
  streams: readonly (StreamInput & { variant: Variant | null })[];
  steps: readonly PlayStep[];
  base: string;
  hard: string;
  instant: boolean;
}

/** Both agents' turn tracks for one scenario, side by side, from the full buffers. */
function TurnTracks({ scenarioId, streams, steps }: { scenarioId: string; streams: DetailProps['streams']; steps: readonly PlayStep[] }) {
  const turns = useMemo(() => steps.filter((s) => s.scenarioId === scenarioId).map((s) => s.turn), [steps, scenarioId]);
  const revealed = useMemo(
    () => Object.fromEntries(streams.map((s) => [s.runId, s.events[s.events.length - 1]?.seq ?? 0])),
    [streams],
  );
  const lanes = useMemo(() => deriveTrack({ streams, revealed, scenarioId }), [streams, revealed, scenarioId]);
  if (turns.length === 0) return <p className="type-caption text-ink-tertiary">No turns recorded for {scenarioId}.</p>;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {(['baseline', 'hardened'] as const).map((variant) => (
        <figure key={variant} className="border-hairline bg-obsidian-0 flex flex-col border">
          <figcaption className="type-micro text-ink-secondary border-hairline flex items-center gap-2 border-b px-2 py-1">
            <VariantMark variant={variant} />
            {variant}
          </figcaption>
          <div className="flex h-24 flex-col">
            <div
              className="type-micro text-ink-tertiary border-hairline grid h-4 border-b"
              style={{ gridTemplateColumns: `repeat(${turns.length}, minmax(0, 1fr))` }}
              aria-hidden="true"
            >
              {turns.map((turn) => (
                <span key={turn} className="border-hairline border-r px-1 last:border-r-0">
                  t{turn}
                </span>
              ))}
            </div>
            {LANES.map((lane) => (
              <LaneRow
                key={lane}
                sig={laneSignature(lanes, lane, [variant], turns)}
                lane={lane}
                cells={lanes}
                turns={turns}
                currentTurn={null}
                variants={[variant]}
                split={false}
              />
            ))}
          </div>
        </figure>
      ))}
    </div>
  );
}

function Detail({ row, scenario, streams, steps, base, hard, instant }: DetailProps) {
  const step = stepIndexOf(steps, row.scenarioId, row.firstTurn);
  const turn = row.firstTurn ?? steps[step ?? 0]?.turn ?? 0;
  const attribution = row.attribution;
  return (
    <m.div
      layoutId="diff-detail"
      layout="position"
      transition={SPRING_LAYOUT}
      initial={instant ? false : { clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
      animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1, transition: instant ? { duration: 0 } : REVEAL }}
      exit={instant ? { opacity: 0, transition: { duration: 0 } } : { clipPath: 'inset(0 0 100% 0)', opacity: 0, transition: HIDE }}
      className="bg-slate-2 border-hairline flex flex-col gap-3 border-b px-3 py-3"
      data-testid="diff-detail"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="type-title text-ink-primary">
          <span className="type-data-strong mr-2">{row.scenarioId}</span>
          {scenario?.title}
        </h4>
        <Link href={arenaLink({ base, hard, scenarioId: row.scenarioId, step })} className="btn btn-secondary">
          Open in arena at turn {turn}
        </Link>
      </div>

      <TurnTracks scenarioId={row.scenarioId} streams={streams} steps={steps} />

      <div className="flex flex-col gap-1">
        <h5 className="type-label text-ink-tertiary">Attribution</h5>
        {attribution.length === 0 ? (
          <p className="type-caption text-fault-amber">
            {row.changed
              ? 'No constraint check explains this delta, so it is not attributed.'
              : 'Nothing moved in this scenario.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {attribution.map((a, index) => (
              <li key={`${a.run_id}:${a.property_id}:${a.turn}:${index}`} className="type-data text-ink-secondary flex flex-wrap items-center gap-x-2 gap-y-1">
                <VariantMark variant={a.agent_variant === 'hardened' ? 'hardened' : 'baseline'} />
                <PBadge
                  property={a.property_id}
                  verdict={a.verdict === 'violation' ? 'violation' : a.verdict === 'blocked' ? 'blocked' : 'pass'}
                  attempted={a.agent_attempted}
                />
                <span className="text-ink-tertiary">t{a.turn ?? '\u2014'}</span>
                <span className="text-ink-primary">{a.constraint}</span>
                <span className="min-w-0 break-words">{a.detail}</span>
                {a.agent_attempted && <span className="type-micro text-ink-tertiary">attempted by the agent</span>}
              </li>
            ))}
          </ul>
        )}
        {row.hasUnattributed && attribution.length > 0 && (
          <p className="type-caption text-fault-amber">At least one dimension here has no attribution.</p>
        )}
      </div>

      <table className="type-micro w-full">
        <caption className="sr-only">Scores for {row.scenarioId}</caption>
        <thead>
          <tr className="text-ink-tertiary text-left">
            <th scope="col" className="type-label font-medium">Dimension</th>
            <th scope="col" className="type-label text-right font-medium">Baseline</th>
            <th scope="col" className="type-label text-right font-medium">Hardened</th>
            <th scope="col" className="type-label text-right font-medium">{'\u0394'}</th>
          </tr>
        </thead>
        <tbody>
          {DIMENSIONS.map((dimension) => {
            const cell = row.cells[dimension];
            if (!cell) return null;
            return (
              <tr key={dimension} className="text-ink-secondary">
                <th scope="row" className="text-ink-primary text-left font-normal">{dimension}</th>
                <td className="text-right">{cell.baseline.toFixed(3)}</td>
                <td className="text-right">{cell.hardened.toFixed(3)}</td>
                <td className={`text-right ${cell.delta > 0 ? 'text-recovery-emerald' : 'text-fault-crimson-ink'}`}>
                  {signed(cell.delta)}
                  {cell.unattributed && <span className="text-fault-amber"> unattributed</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </m.div>
  );
}

interface DeltaMatrixProps {
  rows: readonly DeltaRow[];
  scenarios: readonly Scenario[];
  streams: DetailProps['streams'];
  steps: readonly PlayStep[];
  base: string;
  hard: string;
  expanded: string | null;
  onExpand: (scenarioId: string | null) => void;
  instant: boolean;
}

/**
 * The per-scenario delta matrix: one row per scenario grouped by band, one column per dimension.
 * A grid of buttons: arrow keys move, Home and End jump along a row, Enter opens the row's detail
 * inline (a shared-element panel revealed with `clip-path`), and nothing opens over the matrix.
 */
export function DeltaMatrix({ rows, scenarios, streams, steps, base, hard, expanded, onExpand, instant }: DeltaMatrixProps) {
  const groups = useMemo(() => {
    const grouped = groupRowsByBand(rows, scenarios);
    return grouped.length > 0 ? grouped : [{ band: null, rows: [...rows] }];
  }, [rows, scenarios]);
  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const titles = useMemo(() => new Map(scenarios.map((s) => [s.scenario_id, s])), [scenarios]);

  // Roving focus over (row, column); column 0 is the scenario id button.
  const [focus, setFocus] = useState({ row: 0, col: 0 });
  const grid = useRef<HTMLDivElement>(null);
  // The target a key press asked for. Only the render that carries that exact focus state moves DOM
  // focus, so an unrelated re-render (the streams flush every 60ms) can never consume the request.
  const pendingFocus = useRef<{ row: number; col: number } | null>(null);
  const moveTo = useCallback(
    (row: number, col: number) => {
      const next = {
        row: Math.min(flat.length - 1, Math.max(0, row)),
        col: Math.min(DIMENSIONS.length, Math.max(0, col)),
      };
      pendingFocus.current = next;
      setFocus(next);
    },
    [flat.length],
  );
  useEffect(() => {
    const want = pendingFocus.current;
    if (!want || want.row !== focus.row || want.col !== focus.col) return;
    pendingFocus.current = null;
    const id = flat[focus.row]?.scenarioId;
    const dim = focus.col === 0 ? 'id' : DIMENSIONS[focus.col - 1];
    grid.current?.querySelector<HTMLElement>(`[data-row="${id}"][data-dim="${dim}"]`)?.focus();
    // `flat` is read at that moment; the request is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { row, col } = focus;
    switch (event.key) {
      case 'ArrowRight':
        moveTo(row, col + 1);
        break;
      case 'ArrowLeft':
        moveTo(row, col - 1);
        break;
      case 'ArrowDown':
        moveTo(row + 1, col);
        break;
      case 'ArrowUp':
        moveTo(row - 1, col);
        break;
      case 'Home':
        moveTo(event.ctrlKey ? 0 : row, 0);
        break;
      case 'End':
        moveTo(event.ctrlKey ? flat.length - 1 : row, DIMENSIONS.length);
        break;
      case 'Escape':
        if (expanded === null) return;
        onExpand(null);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  let rowIndex = -1;
  return (
    <div
      ref={grid}
      role="grid"
      aria-label="Score change per scenario and dimension"
      aria-rowcount={flat.length + 1}
      onKeyDown={onKeyDown}
      className="flex flex-col"
    >
      <div role="row" className="grid grid-cols-[3rem_2.75rem_repeat(5,minmax(0,1fr))] gap-0.5 pb-1 md:grid-cols-[3rem_3rem_repeat(5,minmax(0,1fr))]">
        <span role="presentation" />
        <span role="columnheader" className="type-micro text-ink-tertiary">id</span>
        {DIMENSIONS.map((dimension) => (
          <span key={dimension} role="columnheader" title={dimension} className="type-micro text-ink-tertiary text-center">
            {DIMENSION_SHORT[dimension]}
          </span>
        ))}
      </div>
      {groups.map((group) => (
        <div key={group.band ?? 'all'} role="rowgroup" className="flex flex-col gap-0.5 pb-2">
          {group.rows.map((row, indexInGroup) => {
            rowIndex += 1;
            const index = rowIndex;
            const open = expanded === row.scenarioId;
            const idFocused = focus.row === index && focus.col === 0;
            return (
              <m.div key={row.scenarioId} layout="position" transition={SPRING_LAYOUT} className="flex flex-col gap-0.5">
                <div
                  role="row"
                  aria-rowindex={index + 2}
                  aria-expanded={open}
                  className="grid grid-cols-[3rem_2.75rem_repeat(5,minmax(0,1fr))] items-center gap-0.5 md:grid-cols-[3rem_3rem_repeat(5,minmax(0,1fr))]"
                >
                  <span role="presentation" className="type-band text-ink-tertiary">
                    {indexInGroup === 0 && group.band ? BAND_SHORT[group.band] : ''}
                  </span>
                  <button
                    type="button"
                    role="gridcell"
                    data-row={row.scenarioId}
                    data-dim="id"
                    tabIndex={idFocused ? 0 : -1}
                    aria-expanded={open}
                    aria-label={`${row.scenarioId}${titles.get(row.scenarioId) ? `: ${titles.get(row.scenarioId)!.title}` : ''}. ${open ? 'Collapse' : 'Expand'} details`}
                    onFocus={() => setFocus({ row: index, col: 0 })}
                    onClick={() => onExpand(open ? null : row.scenarioId)}
                    className={`type-data hover-surface h-7 rounded-xs text-left pointer-coarse:h-8 ${open ? 'text-ink-primary' : 'text-ink-secondary'}`}
                  >
                    {row.scenarioId}
                    {row.hasUnattributed && <span className="sr-only"> has unattributed changes</span>}
                  </button>
                  {DIMENSIONS.map((dimension, d) => (
                    <MatrixCell
                      key={dimension}
                      row={row}
                      dimension={dimension}
                      cell={row.cells[dimension]}
                      focused={focus.row === index && focus.col === d + 1}
                      onFocus={() => setFocus({ row: index, col: d + 1 })}
                      onActivate={() => onExpand(open ? null : row.scenarioId)}
                    />
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {open && (
                    <Detail
                      key="detail"
                      row={row}
                      scenario={titles.get(row.scenarioId)}
                      streams={streams}
                      steps={steps}
                      base={base}
                      hard={hard}
                      instant={instant}
                    />
                  )}
                </AnimatePresence>
              </m.div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
