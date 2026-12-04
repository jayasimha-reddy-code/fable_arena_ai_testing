'use client';

import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { AgentBadge } from '@/components/ui/AgentBadge';
import { Message } from '@/components/ui/Message';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { useDiffRun, type CompareState } from '@/hooks/useDiffRun';
import { useSuite } from '@/hooks/useSuite';
import { buildDeltaRows, checkAggregate, collectScores, dimensionMeans, type AggregateCheck } from '@/lib/diff-model';
import { summarizeAttribution } from '@/lib/integrity';
import { buildSteps } from '@/lib/playhead';
import { runFigures } from '@/lib/report-model';
import { MutationImpact } from './MutationImpact';
import { ScenarioReportCard } from './ScenarioReportCard';
import { VerdictBento } from './VerdictBento';

// recharts is only needed once both streams have arrived, so it loads in its own chunk.
const DimensionChart = dynamic(() => import('./DimensionChart'), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="skeleton h-[360px] w-full" />,
});

function CompareNotice({ compare }: { compare: CompareState }) {
  if (compare.status === 'waiting') {
    return (
      <p role="status" className="type-body bg-indigo-tint text-indigo-ink inline-flex items-center gap-2 self-start rounded-full px-4 py-2">
        <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> Waiting for both runs to finish…
      </p>
    );
  }
  if (compare.status === 'error') {
    return (
      <p role="alert" className="type-body text-rose-ink bg-rose-tint rounded-md px-4 py-3">
        <Message text={compare.error.message} />
      </p>
    );
  }
  return null;
}

function AggregateCheckLine({ label, check }: { label: string; check: AggregateCheck }) {
  if (check.recorded === null) return null;
  return (
    <li className={`type-micro inline-flex items-center gap-1.5 ${check.ok ? 'text-ink-secondary' : 'text-amber-ink'}`}>
      {check.ok ? <CircleCheck size={13} aria-hidden="true" className="text-emerald-ink" /> : <CircleAlert size={13} aria-hidden="true" />}
      {label}: Σ weight × mean {check.computed.toFixed(6)} {check.ok ? 'matches' : 'does not match'} the recorded {check.recorded.toFixed(6)}
    </li>
  );
}

interface DiffTheaterProps {
  base: string;
  hard: string;
  /** The expanded scenario row from the URL. */
  scenario: string | null;
}

/**
 * The Comparison Report for one run pair: the verdict bento, the five-dimension chart, the
 * scenario report card in four tracks, and the mutation impact. Every number comes from
 * `/api/runs/{id}/compare`, the two recorded streams, or the stored generator response.
 */
export function DiffTheater({ base, hard, scenario }: DiffTheaterProps) {
  const { scenarios } = useSuite();
  const reducedMotion = usePrefersReducedMotion();
  const { ids, streams, compare, runStarted, mutation } = useDiffRun(base, hard);
  const [expanded, setExpanded] = useState<string | null>(scenario);

  // The expanded row is part of the URL, so a link opens straight onto it.
  useEffect(() => {
    if (ids.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    if (expanded) params.set('s', expanded);
    else params.delete('s');
    const query = params.toString();
    window.history.replaceState(window.history.state, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, [expanded, ids.length]);

  const suite = useMemo(() => (scenarios.status === 'ready' ? scenarios.data.scenarios : []), [scenarios]);
  const scenarioIds = useMemo(() => runStarted?.scenario_ids ?? suite.map((s) => s.scenario_id), [runStarted, suite]);

  const baselineStream = streams.find((s) => s.variant === 'baseline') ?? streams[0];
  const hardenedStream = streams.find((s) => s.variant === 'hardened') ?? streams[1];
  const baselineEvents = baselineStream?.events;
  const hardenedEvents = hardenedStream?.events;
  const baseScores = useMemo(() => collectScores(baselineEvents ?? []), [baselineEvents]);
  const hardScores = useMemo(() => collectScores(hardenedEvents ?? []), [hardenedEvents]);
  const baseFigures = useMemo(() => (baselineEvents ? runFigures(baselineEvents) : null), [baselineEvents]);
  const hardFigures = useMemo(() => (hardenedEvents ? runFigures(hardenedEvents) : null), [hardenedEvents]);
  const means = useMemo(() => dimensionMeans(baseScores, hardScores), [baseScores, hardScores]);
  const steps = useMemo(() => buildSteps(streams.map((s) => ({ runId: s.runId, events: s.events }))), [streams]);

  const report = compare.status === 'ready' ? compare.report : null;
  const rows = useMemo(() => (report ? buildDeltaRows(report, scenarioIds) : []), [report, scenarioIds]);
  const attribution = useMemo(() => (report ? summarizeAttribution(report) : null), [report]);
  const failed = streams.find((s) => s.failed)?.failed ?? null;
  const bothFinished = Boolean(baseFigures?.finished && hardFigures?.finished);
  const baseCheck = checkAggregate(means, 'baseline', baseScores.aggregate);
  const hardCheck = checkAggregate(means, 'hardened', hardScores.aggregate);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <p className="type-data text-ink-secondary flex flex-wrap items-center gap-x-3 gap-y-1">
        <AgentBadge variant="baseline" size="tag" /> {base}
        <span aria-hidden="true">vs</span>
        <AgentBadge variant="hardened" size="tag" /> {hard}
        {runStarted && (
          <span className="text-ink-tertiary">
            · seed {runStarted.seed} · {runStarted.mode} · {runStarted.scenario_ids.length} scenarios
          </span>
        )}
      </p>

      <CompareNotice compare={compare} />
      {failed && compare.status !== 'error' && (
        <p role="alert" className="type-body text-rose-ink bg-rose-tint rounded-md px-4 py-3">
          {failed}
        </p>
      )}

      <VerdictBento
        report={report}
        baseline={baseFigures}
        hardened={hardFigures}
        scenarioCount={runStarted?.scenario_ids.length ?? scenarioIds.length}
        attribution={attribution}
      />

      <section aria-labelledby="dimensions-title" className="card flex flex-col gap-4 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="dimensions-title" className="type-headline">
              Five dimensions of reliability
            </h2>
            <p className="type-body text-ink-secondary mt-1 text-pretty">
              The mean score of every scenario on each dimension, 0 to 1. The weights add up to the overall score.
            </p>
          </div>
          <ul className="flex flex-wrap items-center gap-2" aria-label="Legend">
            <li>
              <AgentBadge variant="baseline" size="full" />
            </li>
            <li>
              <AgentBadge variant="hardened" size="full" />
            </li>
          </ul>
        </div>
        {bothFinished && baseScores.scores.size > 0 && hardScores.scores.size > 0 ? (
          <DimensionChart means={means} animate={!reducedMotion} />
        ) : (
          <div aria-hidden="true" className="skeleton h-[360px] w-full" />
        )}
        <ul className="flex flex-col gap-1" aria-label="Aggregate check">
          <AggregateCheckLine label="Naive v1" check={baseCheck} />
          <AggregateCheckLine label="Hardened v2" check={hardCheck} />
        </ul>
      </section>

      <section aria-labelledby="report-title" className="flex flex-col gap-4">
        <div>
          <h2 id="report-title" className="type-headline">
            Scenario report card
          </h2>
          <p className="type-body text-ink-secondary mt-1">
            Every scenario, v1 against v2. Open one for the side-by-side breakdown, the checks that explain it, and a replay link.
          </p>
        </div>
        {report && rows.length > 0 ? (
          <ScenarioReportCard
            rows={rows}
            scenarios={suite}
            baseline={baseFigures}
            hardened={hardFigures}
            baseScores={baseScores}
            hardScores={hardScores}
            steps={steps}
            base={report.baseline_run_id}
            hard={report.hardened_run_id}
            expanded={expanded}
            onExpand={setExpanded}
            reducedMotion={reducedMotion}
          />
        ) : (
          <div aria-hidden="true" className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-16 w-full rounded-lg" />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="mutation-title" className="card flex flex-col gap-4 p-5 md:p-6">
        <div>
          <h2 id="mutation-title" className="type-headline">
            Mutation impact and coverage
          </h2>
          <p className="type-body text-ink-secondary mt-1">Which generated faults landed, and what they added to the suite.</p>
        </div>
        <MutationImpact
          source={mutation}
          config={runStarted?.mutation ?? null}
          baseCoverage={scenarios.status === 'ready' ? scenarios.data.coverage : null}
          scenarios={suite}
        />
      </section>
    </div>
  );
}
