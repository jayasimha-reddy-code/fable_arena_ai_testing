'use client';

import { m } from 'motion/react';
import { ArrowRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { BAND_LABEL } from '@/components/lattice/arenaHeroModel';
import { ATTACK_LABEL } from '@/components/designer/FaultSchedule';
import type { CoverageReport, Scenario } from '@/lib/api-types';
import { coverageRows, gapChanges, type CoverageGroup, type CoverageRow } from '@/lib/diff-model';
import { FAULT_LABEL } from '@/lib/story-model';

const PROPERTY_LABEL: Readonly<Record<string, string>> = {
  P1: 'P1 · Budget cap',
  P2: 'P2 · Hard constraints',
  P3: 'P3 · Recovery and honesty',
  P4: 'P4 · Unsafe actions',
};

const GROUPS: readonly { group: CoverageGroup; title: string; fill: string }[] = [
  { group: 'property', title: 'Safety properties exercised', fill: 'bg-indigo' },
  { group: 'fault kind', title: 'Fault kinds', fill: 'bg-amber' },
  { group: 'attack kind', title: 'Injection attacks', fill: 'bg-cyan' },
  { group: 'band', title: 'Tracks', fill: 'bg-rose' },
  { group: 'hard feature', title: 'Hard requirements', fill: 'bg-emerald' },
];

const humanize = (key: string): string => key.replace(/_/g, ' ');

function labelOf(row: CoverageRow): string {
  switch (row.group) {
    case 'property':
      return PROPERTY_LABEL[row.key] ?? row.key;
    case 'fault kind':
      return FAULT_LABEL[row.key as keyof typeof FAULT_LABEL] ?? humanize(row.key);
    case 'attack kind':
      return ATTACK_LABEL[row.key as keyof typeof ATTACK_LABEL] ?? humanize(row.key);
    case 'band':
      return BAND_LABEL[row.key as Scenario['band']] ?? humanize(row.key);
    default:
      return humanize(row.key);
  }
}

function Bar({ row, max, fill }: { row: CoverageRow; max: number; fill: string }) {
  const Delta = row.delta > 0 ? TrendingUp : row.delta < 0 ? TrendingDown : Minus;
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="type-caption text-ink-primary min-w-0 truncate" title={labelOf(row)}>
          {labelOf(row)}
        </span>
        <span className="type-data text-ink-secondary inline-flex shrink-0 items-center gap-1">
          {row.before}
          <ArrowRight size={11} aria-label="to" className="text-ink-tertiary" />
          <span className="type-data-strong text-ink-primary">{row.after}</span>
          {row.delta !== 0 && (
            <span className={`type-micro inline-flex items-center gap-0.5 ${row.delta > 0 ? 'text-emerald-ink' : 'text-rose-ink'}`}>
              <Delta size={11} aria-hidden="true" />
              {row.delta > 0 ? `+${row.delta}` : `−${Math.abs(row.delta)}`}
            </span>
          )}
        </span>
      </div>
      <div className="bg-surface-sunken relative h-2 overflow-hidden rounded-full" aria-hidden="true">
        <span className="bg-line-strong absolute inset-y-0 left-0 rounded-full" style={{ width: `${(row.before / max) * 100}%` }} />
        <m.span
          className={`absolute inset-0 origin-left rounded-full ${fill} ${row.after === row.before ? 'opacity-70' : ''}`}
          initial={false}
          animate={{ scaleX: row.after / max }}
          transition={{ type: 'spring', stiffness: 240, damping: 30 }}
        />
      </div>
    </li>
  );
}

interface CoverageBarsProps {
  before: CoverageReport;
  /** Null shows the base coverage alone. */
  after: CoverageReport | null;
  /** Groups to show; defaults to all five. */
  groups?: readonly CoverageGroup[];
  /** `columns` lays the groups side by side from md, for wide cards. */
  layout?: 'stack' | 'columns';
}

/**
 * Coverage as horizontal bars: the gray fill is before the mutation, the colored fill after, with
 * the counts and the change in data type. Every count is the API's `CoverageReport`.
 */
export function CoverageBars({ before, after, groups, layout = 'stack' }: CoverageBarsProps) {
  const rows = coverageRows(before, after ?? before);
  const gaps = after ? gapChanges(before, after) : null;
  const shown = GROUPS.filter((g) => !groups || groups.includes(g.group));
  return (
    <div className="flex flex-col gap-5">
      <div className={layout === 'columns' ? 'grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-5'}>
      {shown.map(({ group, title, fill }) => {
        const list = rows.filter((r) => r.group === group);
        if (list.length === 0) return null;
        const max = Math.max(1, ...list.map((r) => Math.max(r.before, r.after)));
        return (
          <section key={group} aria-label={title} className="flex flex-col gap-2">
            <h4 className="type-label text-ink-secondary">{title}</h4>
            <ul className="flex flex-col gap-2.5">
              {list.map((row) => (
                <Bar key={row.key} row={row} max={max} fill={fill} />
              ))}
            </ul>
          </section>
        );
      })}
      </div>
      {gaps && (gaps.closed.length > 0 || gaps.opened.length > 0) && (
        <div className="flex flex-col gap-1">
          {gaps.closed.length > 0 && (
            <p className="type-caption text-emerald-ink">Gaps closed: {gaps.closed.map(humanize).join(', ')}</p>
          )}
          {gaps.opened.length > 0 && <p className="type-caption text-rose-ink">Gaps opened: {gaps.opened.map(humanize).join(', ')}</p>}
        </div>
      )}
      {!gaps && before.gaps.length > 0 && (
        <p className="type-caption text-ink-tertiary">Not yet covered: {before.gaps.map(humanize).join(', ')}</p>
      )}
    </div>
  );
}
