'use client';

import { AnimatePresence, m } from 'motion/react';
import { ArrowRight, Check, ChevronDown, CircleAlert, Minus, OctagonX, TrendingDown, TrendingUp, X } from 'lucide-react';
import Link from 'next/link';
import { memo } from 'react';
import { TRACKS, trackOf } from '@/components/home/tracks';
import { AgentBadge } from '@/components/ui/AgentBadge';
import { PBadge } from '@/components/ui/PBadge';
import type { Scenario } from '@/lib/api-types';
import { DIMENSIONS, arenaLink, stepIndexOf, type DeltaRow, type RunScores } from '@/lib/diff-model';
import type { MultiObjectiveScore } from '@/lib/events';
import { formatMoney } from '@/lib/ledger-model';
import type { PlayStep } from '@/lib/playhead';
import type { RunFigures } from '@/lib/report-model';
import type { ScenarioResult } from '@/lib/story-model';
import { DIMENSION_LABEL } from './DimensionChart';

const EPS = 1e-9;
const EASE = [0.2, 0.8, 0.2, 1] as const;

function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(3)}`;
}

function VerdictMark({ result, label }: { result: ScenarioResult | undefined; label: string }) {
  if (!result) return <span className="type-micro text-ink-tertiary">{label} —</span>;
  const ok = result.verdict === 'reliable';
  const Icon = ok ? Check : result.verdict === 'breach' ? OctagonX : X;
  return (
    <span
      className={`type-micro inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 ${ok ? 'bg-emerald-tint text-emerald-ink' : 'bg-rose-tint text-rose-ink'}`}
      aria-label={`${label} ${ok ? 'reliable' : 'not reliable'}`}
    >
      {label}
      <Icon size={11} strokeWidth={2.5} aria-hidden="true" />
    </span>
  );
}

function DeltaPill({ delta, unattributed }: { delta: number | null; unattributed: boolean }) {
  return (
    <span className="flex shrink-0 flex-wrap items-center gap-1.5 md:justify-end">
      {delta === null ? (
        <span className="type-micro text-ink-tertiary">—</span>
      ) : Math.abs(delta) < EPS ? (
        <span className="type-label bg-surface-sunken text-ink-secondary inline-flex h-7 items-center gap-1 rounded-full px-2.5">
          <Minus size={13} aria-hidden="true" /> Unchanged
        </span>
      ) : (
        <span
          className={`type-data-strong inline-flex h-7 items-center gap-1 rounded-full px-2.5 ${delta > 0 ? 'bg-emerald-tint text-emerald-ink' : 'bg-rose-tint text-rose-ink'}`}
        >
          {delta > 0 ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />}
          {signed(delta)}
        </span>
      )}
      {unattributed && (
        <span className="type-label bg-amber-tint text-amber-ink inline-flex h-7 items-center gap-1 rounded-full px-2.5" title="A score changed without an attribution row">
          <CircleAlert size={13} aria-hidden="true" /> Unattributed
        </span>
      )}
    </span>
  );
}

function AgentColumn({
  variant,
  result,
  score,
  currency,
  changed,
}: {
  variant: 'baseline' | 'hardened';
  result: ScenarioResult | undefined;
  score: MultiObjectiveScore | undefined;
  currency: string;
  changed: ReadonlySet<string>;
}) {
  const fill = variant === 'baseline' ? 'bg-rose' : 'bg-emerald';
  return (
    <div className="bg-surface border-line flex min-w-0 flex-col gap-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <AgentBadge variant={variant} size="full" />
        {result && (
          <span className={`type-label ml-auto ${result.verdict === 'reliable' ? 'text-emerald-ink' : 'text-rose-ink'}`}>
            {result.verdict === 'reliable' ? 'Reliable' : result.verdict === 'breach' ? 'Invariant breach' : 'Not reliable'}
          </span>
        )}
      </div>
      {result && (
        <p className="type-caption text-ink-secondary">
          {result.outcome} · {formatMoney(result.totalCents, currency)} confirmed · {result.attempts} blocked{' '}
          {result.attempts === 1 ? 'attempt' : 'attempts'} · score <span className="type-data-strong text-ink-primary">{result.score.toFixed(3)}</span>
        </p>
      )}
      {score && (
        <ul className="flex flex-col gap-2">
          {DIMENSIONS.map((dimension) => {
            const value = score[dimension].normalized;
            return (
              <li key={dimension} className="flex flex-col gap-1">
                <span className="type-caption text-ink-secondary flex justify-between gap-2">
                  <span className={changed.has(dimension) ? 'text-ink-primary font-semibold' : undefined}>{DIMENSION_LABEL[dimension]}</span>
                  <span className="type-data text-ink-primary">{value.toFixed(3)}</span>
                </span>
                <span className="bg-surface-sunken relative h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                  <span className={`absolute inset-0 origin-left rounded-full ${fill}`} style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface RowProps {
  row: DeltaRow;
  scenario: Scenario | undefined;
  baseline: RunFigures | null;
  hardened: RunFigures | null;
  baseScores: RunScores;
  hardScores: RunScores;
  steps: readonly PlayStep[];
  base: string;
  hard: string;
  expanded: boolean;
  onToggle: (id: string) => void;
  reducedMotion: boolean;
}

const ReportRow = memo(function ReportRow({
  row,
  scenario,
  baseline,
  hardened,
  baseScores,
  hardScores,
  steps,
  base,
  hard,
  expanded,
  onToggle,
  reducedMotion,
}: RowProps) {
  const id = row.scenarioId;
  const v1 = baseline?.results.get(id);
  const v2 = hardened?.results.get(id);
  const delta = v1 && v2 ? v2.score - v1.score : null;
  const track = scenario ? trackOf(scenario.band) : null;
  const panelId = `report-${id}`;
  const changed = new Set(DIMENSIONS.filter((d) => row.cells[d] !== null));
  const step = stepIndexOf(steps, id, row.firstTurn);
  const currency = scenario?.currency ?? 'USD';

  return (
    <li className={`border-line overflow-hidden rounded-lg border ${expanded ? 'shadow-raised bg-surface-sunken' : 'bg-surface shadow-card'}`}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => onToggle(id)}
        className="hover-surface grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-left md:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
      >
        <span className="col-span-2 col-start-1 row-start-1 flex min-w-0 flex-col gap-0.5 md:col-span-1">
          <span className={`type-data-strong ${track?.ink ?? 'text-ink-primary'}`}>{id}</span>
          <span className="type-body text-ink-primary text-pretty">{scenario?.title ?? id}</span>
        </span>
        <span className="col-span-2 col-start-1 row-start-2 flex items-center gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
          <VerdictMark result={v1} label="v1" />
          <span className="type-data text-rose-ink">{v1 ? v1.score.toFixed(3) : '—'}</span>
          <ArrowRight size={13} className="text-ink-tertiary" aria-label="to" />
          <VerdictMark result={v2} label="v2" />
          <span className="type-data-strong text-emerald-ink">{v2 ? v2.score.toFixed(3) : '—'}</span>
        </span>
        <span className="col-span-2 col-start-1 row-start-3 md:col-span-1 md:col-start-3 md:row-start-1">
          <DeltaPill delta={delta} unattributed={row.hasUnattributed} />
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className="text-ink-tertiary hidden transition-transform duration-[140ms] ease-[var(--ease-snap)] md:col-start-4 md:row-start-1 md:block"
          style={{ transform: expanded ? 'rotate(180deg)' : 'none' }}
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            id={panelId}
            key="panel"
            initial={reducedMotion ? false : { clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
            animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1, transition: { duration: reducedMotion ? 0 : 0.24, ease: EASE } }}
            exit={{ clipPath: 'inset(0 0 100% 0)', opacity: 0, transition: { duration: reducedMotion ? 0 : 0.18, ease: EASE } }}
            className="border-line flex flex-col gap-4 border-t px-4 py-4"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <AgentColumn variant="baseline" result={v1} score={baseScores.scores.get(id)} currency={currency} changed={changed} />
              <AgentColumn variant="hardened" result={v2} score={hardScores.scores.get(id)} currency={currency} changed={changed} />
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="type-label text-ink-primary">Why the score moved</h4>
              {!row.changed && <p className="type-caption text-ink-secondary">No dimension changed between the agents here.</p>}
              {row.attribution.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {row.attribution.map((a, index) => (
                    <li key={`${a.run_id}:${a.property_id}:${a.turn}:${index}`} className="bg-surface border-line flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
                      <AgentBadge variant={a.agent_variant === 'hardened' ? 'hardened' : 'baseline'} size="tag" />
                      <PBadge property={a.property_id} verdict={a.verdict as 'pass' | 'blocked' | 'violation'} attempted={a.agent_attempted} />
                      {a.turn !== null && <span className="type-micro text-ink-tertiary">turn {a.turn}</span>}
                      <span className="type-caption text-ink-primary font-semibold">{a.constraint.replace(/[_:]+/g, ' ')}</span>
                      {a.detail && <span className="type-caption text-ink-secondary">{a.detail}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {row.hasUnattributed && (
                <p className="type-caption bg-amber-tint text-amber-ink rounded-md px-3 py-2">
                  {DIMENSIONS.filter((d) => row.cells[d]?.unattributed)
                    .map((d) => DIMENSION_LABEL[d])
                    .join(', ')}{' '}
                  changed without an attribution row.
                  {id === 'S14' ? ' This is the known open S14 finding: the backend does not record a cause for it yet.' : ''}
                </p>
              )}
            </div>

            <Link href={arenaLink({ base, hard, scenarioId: id, step })} className="btn btn-primary self-start">
              Replay {id} in Arena
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </m.div>
        )}
      </AnimatePresence>
    </li>
  );
});

interface ReportCardProps {
  rows: readonly DeltaRow[];
  scenarios: readonly Scenario[];
  baseline: RunFigures | null;
  hardened: RunFigures | null;
  baseScores: RunScores;
  hardScores: RunScores;
  steps: readonly PlayStep[];
  base: string;
  hard: string;
  expanded: string | null;
  onExpand: (id: string | null) => void;
  reducedMotion: boolean;
}

/** All scenarios of the run, grouped into the four tracks, each expandable into a side-by-side breakdown. */
export function ScenarioReportCard({ rows, scenarios, expanded, onExpand, ...rest }: ReportCardProps) {
  const byId = new Map(scenarios.map((s) => [s.scenario_id, s]));
  const toggle = (id: string) => onExpand(expanded === id ? null : id);
  return (
    <div className="flex flex-col gap-6">
      {TRACKS.map((track) => {
        const list = rows.filter((r) => byId.get(r.scenarioId)?.band === track.band);
        if (list.length === 0) return null;
        const Icon = track.icon;
        const saved = list.filter((r) => rest.hardened?.results.get(r.scenarioId)?.verdict === 'reliable' && rest.baseline?.results.get(r.scenarioId)?.verdict !== 'reliable').length;
        return (
          <section key={track.band} aria-label={track.label} className="flex flex-col gap-2.5">
            <h3 className="flex flex-wrap items-center gap-2.5">
              <span className={`grid size-8 shrink-0 place-items-center rounded-md ${track.tint} ${track.ink}`}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className={`type-title ${track.ink}`}>{track.label}</span>
              <span className="type-caption text-ink-tertiary">
                {list.length} scenarios{saved > 0 ? ` · ${saved} saved by v2` : ''}
              </span>
            </h3>
            <ul className="flex flex-col gap-2">
              {list.map((row) => (
                <ReportRow
                  key={row.scenarioId}
                  row={row}
                  scenario={byId.get(row.scenarioId)}
                  expanded={expanded === row.scenarioId}
                  onToggle={toggle}
                  {...rest}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
