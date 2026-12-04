'use client';

import { useMemo, useState } from 'react';
import { CoverageTable } from '@/components/ui/CoverageTable';
import { AppliedIcon } from '@/components/ui/StatusIcons';
import { useIsMd } from '@/hooks/useMediaQuery';
import type { MutationSource } from '@/hooks/useDiffRun';
import type { CoverageReport } from '@/lib/api-types';
import {
  buildAppliedMatrix,
  familyCell,
  groupColumnsByFamily,
  type AppliedCell,
} from '@/lib/diff-model';

const SM_FAMILY_THRESHOLD = 8;

const WORD: Record<AppliedCell, string> = {
  applied: 'applied',
  unmatched: 'no matching target',
  untargeted: 'not targeted',
};

function CellButton({
  state,
  label,
  text,
  selected,
  onSelect,
}: {
  state: AppliedCell;
  label: string;
  text?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  // Applied is an amber tint with a checked square; unmatched is a 1px amber outline with a dashed
  // square; not targeted is blank. The icon and the outline carry it without colour.
  const tone =
    state === 'applied'
      ? 'bg-amber-tint text-amber-ink'
      : state === 'unmatched'
        ? 'text-amber-ink border border-amber'
        : 'bg-surface text-ink-tertiary';
  return (
    <button
      type="button"
      role="gridcell"
      aria-label={label}
      aria-selected={selected}
      disabled={state === 'untargeted'}
      onClick={onSelect}
      className={`type-micro inline-flex h-7 min-w-0 items-center justify-center rounded-xs pointer-coarse:h-8 ${tone} ${selected ? 'outline outline-2 outline-offset-1 outline-indigo' : ''}`}
    >
      {state !== 'untargeted' && <AppliedIcon state={state} />}
      {text && <span className="ml-0.5">{text}</span>}
    </button>
  );
}

function AppliedMatrixView({ source }: { source: Extract<MutationSource, { state: 'applied' }> }) {
  const isMd = useIsMd();
  const { response } = source;
  const matrix = useMemo(() => buildAppliedMatrix(response.config, response.applied), [response]);
  const grouped = !isMd && matrix.columns.length > SM_FAMILY_THRESHOLD;
  const families = useMemo(() => groupColumnsByFamily(matrix.columns), [matrix.columns]);
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);

  const columns = grouped ? families.map((f) => f.family) : matrix.columns.map((c) => `${c.index + 1} ${c.op}`);
  const template = `3rem repeat(${columns.length}, minmax(0, 1fr))`;

  const detail = (() => {
    if (!selected) return null;
    const row = matrix.rows[selected.row];
    if (!row) return null;
    if (grouped) {
      const family = families[selected.col];
      if (!family) return null;
      return family.members
        .map((i) => ({ column: matrix.columns[i]!, cell: row.cells[i]! }))
        .filter((m) => m.cell.state !== 'untargeted')
        .map((m) => `${row.scenarioId} \u00b7 ${m.column.op} \u00b7 ${WORD[m.cell.state]}${m.cell.detail ? `: ${m.cell.detail}` : ''}`);
    }
    const column = matrix.columns[selected.col];
    const cell = row.cells[selected.col];
    if (!column || !cell) return null;
    return [`${row.scenarioId} \u00b7 ${column.op} \u00b7 ${WORD[cell.state]}${cell.detail ? `: ${cell.detail}` : ''}`];
  })();

  return (
    <div className="flex flex-col gap-2">
      <div role="grid" aria-label="Mutation operators applied per scenario" className="flex flex-col gap-0.5">
        <div role="row" className="grid gap-0.5" style={{ gridTemplateColumns: template }}>
          <span role="presentation" />
          {columns.map((name, i) => (
            <span key={name + i} role="columnheader" title={name} className="type-micro text-ink-tertiary truncate text-center">
              {grouped ? name : name.split(' ')[1]}
            </span>
          ))}
        </div>
        {matrix.rows.map((row, r) => (
          <div key={row.scenarioId} role="row" className="grid items-center gap-0.5" style={{ gridTemplateColumns: template }}>
            <span role="rowheader" className="type-data text-ink-secondary">{row.scenarioId}</span>
            {grouped
              ? families.map((family, c) => {
                  const cell = familyCell(row, family.members);
                  return (
                    <CellButton
                      key={family.family}
                      state={cell.state}
                      label={`${row.scenarioId}, ${family.family}: ${cell.applied} of ${cell.targeted} applied`}
                      text={cell.targeted > 0 ? `${cell.applied}/${cell.targeted}` : undefined}
                      selected={selected?.row === r && selected.col === c}
                      onSelect={() => setSelected({ row: r, col: c })}
                    />
                  );
                })
              : row.cells.map((cell, c) => (
                  <CellButton
                    key={c}
                    state={cell.state}
                    label={`${row.scenarioId}, ${matrix.columns[c]!.op} ${c + 1}: ${WORD[cell.state]}`}
                    selected={selected?.row === r && selected.col === c}
                    onSelect={() => setSelected({ row: r, col: c })}
                  />
                ))}
          </div>
        ))}
      </div>
      <p className="type-caption text-ink-tertiary flex flex-wrap items-center gap-x-4 gap-y-1" aria-live="polite">
        <span className="inline-flex items-center gap-1">
          <AppliedIcon state="applied" className="text-amber-ink" /> applied
        </span>
        <span className="inline-flex items-center gap-1">
          <AppliedIcon state="unmatched" className="text-amber-ink" /> no matching target
        </span>
        <span>blank: not targeted</span>
      </p>
      <div className="type-data text-ink-secondary min-h-5" aria-live="polite">
        {detail ? detail.map((line) => <p key={line}>{line}</p>) : <span className="text-ink-tertiary">Select a cell to read its detail.</span>}
      </div>
    </div>
  );
}

interface CoverageHeatmapProps {
  source: MutationSource;
  /** `GET /api/scenarios` coverage, which still renders when the run had no mutation. */
  baseCoverage: CoverageReport | null;
}

/**
 * Mutation coverage for the run: the applied matrix (one row per targeted scenario, one column per
 * operator in the run's config) beside the before-and-after coverage table. The applied flags are
 * the generator's own, stored on the device that launched the run or re-derived exactly.
 */
export function CoverageHeatmap({ source, baseCoverage }: CoverageHeatmapProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="type-headline">Applied</h3>
        {source.state === 'pending' && <div aria-hidden="true" className="skeleton h-24 w-full" />}
        {source.state === 'none' && <p className="type-body-prose text-ink-secondary">This run had no mutations.</p>}
        {source.state === 'unknown' && (
          <p className="type-body-prose text-ink-secondary">
            Applied flags are stored on the device that launched this run. Open it there or relaunch from the Designer.
          </p>
        )}
        {source.state === 'applied' && <AppliedMatrixView source={source} />}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="type-headline">Coverage before and after</h3>
        {source.state === 'applied' ? (
          <CoverageTable before={source.response.coverage_before} after={source.response.coverage_after} caption="Coverage before and after the run's mutation" />
        ) : baseCoverage ? (
          <CoverageTable before={baseCoverage} after={null} caption="Base coverage of the suite" />
        ) : (
          <div aria-hidden="true" className="skeleton h-32 w-full" />
        )}
      </div>
    </div>
  );
}
