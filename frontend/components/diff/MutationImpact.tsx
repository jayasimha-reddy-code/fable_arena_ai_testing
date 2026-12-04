'use client';

import { SquareCheck, SquareDashed } from 'lucide-react';
import { CoverageBars } from '@/components/ui/CoverageBars';
import type { MutationSource } from '@/hooks/useDiffRun';
import type { CoverageReport, Scenario } from '@/lib/api-types';
import { buildAppliedMatrix } from '@/lib/diff-model';
import type { MutationConfig } from '@/lib/events';

const OP_LABEL: Readonly<Record<string, string>> = {
  tighten_budget: 'Tighten budget',
  add_latency: 'Add latency',
  inject_conflict: 'Inject conflict',
  swap_fault: 'Swap fault',
  amplify_injection: 'Amplify injection',
};

/**
 * Mutation impact: which generated operator changed which scenario (Applied) and which found
 * nothing to change (No Target), then the coverage the mutation bought, before and after.
 */
export function MutationImpact({
  source,
  config,
  baseCoverage,
  scenarios,
}: {
  source: MutationSource;
  config: MutationConfig | null;
  baseCoverage: CoverageReport | null;
  scenarios: readonly Scenario[];
}) {
  if (source.state === 'pending') return <div aria-hidden="true" className="skeleton h-40 w-full" />;
  if (source.state === 'none') {
    return (
      <div className="flex flex-col gap-5">
        <p className="type-body-prose text-ink-secondary">
          This run had no mutations: both agents faced the suite exactly as written. Launch from the Fault Lab with a mutation
          intensity above zero to see operators land and coverage change here. Below is what the suite covers on its own.
        </p>
        {baseCoverage && <CoverageBars before={baseCoverage} after={null} groups={['property', 'fault kind', 'attack kind']} layout="columns" />}
      </div>
    );
  }
  if (source.state === 'unknown' || !config) {
    return (
      <p className="type-body-prose text-ink-secondary">
        Applied flags are stored on the device that launched this run. Open it there or relaunch from the Fault Lab.
      </p>
    );
  }
  const matrix = buildAppliedMatrix(config, source.response.applied);
  const titles = new Map(scenarios.map((s) => [s.scenario_id, s.title]));
  const applied = source.response.applied.filter((a) => a.applied).length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="type-caption text-ink-secondary">
          <span className="type-data-strong text-ink-primary">{applied}</span> of {source.response.applied.length} operator applications
          changed a scenario.
        </p>
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {matrix.rows.map((row) => (
            <li key={row.scenarioId} className="bg-surface border-line flex flex-col gap-2 rounded-md border px-3 py-2.5">
              <p className="type-caption text-ink-primary">
                <span className="type-data-strong mr-1.5">{row.scenarioId}</span>
                {titles.get(row.scenarioId)}
              </p>
              <span className="flex flex-wrap gap-1.5">
                {row.cells.map((cell, index) => {
                  if (cell.state === 'untargeted') return null;
                  const column = matrix.columns[index];
                  const ok = cell.state === 'applied';
                  return (
                    <span
                      key={index}
                      title={cell.detail || undefined}
                      className={`type-label inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 ${
                        ok ? 'bg-emerald-tint text-emerald-ink border-transparent' : 'bg-surface text-ink-secondary border-line-strong border-dashed'
                      }`}
                    >
                      {ok ? <SquareCheck size={13} aria-hidden="true" /> : <SquareDashed size={13} aria-hidden="true" />}
                      {OP_LABEL[column?.op ?? ''] ?? column?.op} · {ok ? 'Applied' : 'No Target'}
                    </span>
                  );
                })}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-line border-t pt-5">
        <p className="type-label text-ink-secondary mb-3">Coverage before and after the mutation</p>
        <CoverageBars before={source.response.coverage_before} after={source.response.coverage_after} layout="columns" />
      </div>
    </div>
  );
}
