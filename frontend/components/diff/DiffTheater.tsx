'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { useDiffRun, type CompareState } from '@/hooks/useDiffRun';
import { useRunHistory } from '@/hooks/useRunHistory';
import { useSuite } from '@/hooks/useSuite';
import type { DiffReport } from '@/lib/api-types';
import {
  buildDeltaRows,
  checkAggregate,
  collectScores,
  dimensionMeans,
  fixed,
  signed,
  type AggregateCheck,
  type DimensionMean,
} from '@/lib/diff-model';
import { Message } from '@/components/ui/Message';
import { DeltaIcon } from '@/components/ui/StatusIcons';
import { ArrowRight, CircleAlert, CircleCheck } from 'lucide-react';
import { groupLaunches, HISTORY_LABEL, type Launch } from '@/lib/history';
import { buildSteps } from '@/lib/playhead';
import { CoverageHeatmap } from './CoverageHeatmap';
import { DeltaMatrix } from './DeltaMatrix';

const delta = (value: number): { word: string; tone: string } =>
  value > 0
    ? { word: 'up', tone: 'text-emerald-ink' }
    : value < 0
      ? { word: 'down', tone: 'text-rose-ink' }
      : { word: 'unchanged', tone: 'text-ink-tertiary' };

function VerdictStrip({ report }: { report: DiffReport }) {
  const d = delta(report.delta_aggregate);
  return (
    <section aria-labelledby="verdict" className="card aurora-verdict flex flex-col gap-4 p-5 md:p-6 lg:min-h-[132px] lg:flex-row lg:items-center lg:justify-between lg:gap-8">
      <h2 id="verdict" className="sr-only">Verdict</h2>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div className="flex flex-col gap-1">
          <span className="type-label text-ink-secondary inline-flex items-center gap-1.5">
            <span className="bg-rose-tint text-rose-ink rounded-full px-1.5 font-mono">v1</span> Baseline
          </span>
          <span className="type-metric text-ink-primary" data-testid="aggregate-baseline">{fixed(report.baseline_aggregate)}</span>
        </div>
        <ArrowRight aria-hidden="true" size={24} className="text-ink-tertiary mb-1.5 hidden md:block" />
        <div className="flex flex-col gap-1">
          <span className="type-label text-ink-secondary inline-flex items-center gap-1.5">
            <span className="bg-emerald-tint text-emerald-ink rounded-full px-1.5 font-mono">v2</span> Hardened
          </span>
          <span className="type-metric text-ink-primary" data-testid="aggregate-hardened">{fixed(report.hardened_aggregate)}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="type-label text-ink-secondary">Change</span>
          <span className={`type-metric inline-flex items-center gap-2 ${d.tone}`} data-testid="aggregate-delta">
            {signed(report.delta_aggregate)} <DeltaIcon value={report.delta_aggregate} size={24} />
            <span className="sr-only">{d.word}</span>
          </span>
        </div>
      </div>
      <p className="type-micro text-ink-secondary max-w-md">
        seed {report.seed} {'\u00b7'} {report.suite_version} {'\u00b7'} seed, suite, mode, chaos rate, scenarios, mutation and
        fault schedules match {'\u00b7'} {report.baseline_run_id} {'\u2192'} {report.hardened_run_id}
      </p>
    </section>
  );
}

const pct = (v: number): string => `${Math.min(100, Math.max(0, v * 100))}%`;

/** A 0-1 axis: the baseline mean is a hollow dashed ring, the hardened mean a solid dot. */
function Dumbbell({ mean, mismatch }: { mean: DimensionMean; mismatch: boolean }) {
  const lo = Math.min(mean.baselineMean, mean.hardenedMean);
  const hi = Math.max(mean.baselineMean, mean.hardenedMean);
  return (
    <li className="border-line flex flex-col gap-1 border-b py-2 last:border-b-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="type-data-strong text-ink-primary">{mean.dimension}</span>
        <span className="type-micro text-ink-tertiary">w {mean.weight.toFixed(2)}</span>
      </div>
      <div
        role="img"
        aria-label={`${mean.dimension}: baseline mean ${fixed(mean.baselineMean)}, hardened mean ${fixed(mean.hardenedMean)}, change ${signed(mean.delta)}`}
        className="relative h-4"
      >
        <span aria-hidden="true" className="bg-line-strong absolute inset-x-0 top-1/2 h-px" />
        <span aria-hidden="true" className="bg-control-edge absolute top-1/2 h-0.5 -translate-y-1/2" style={{ left: pct(lo), width: pct(hi - lo) }} />
        <span
          aria-hidden="true"
          data-mark="baseline"
          className="border-rose bg-surface absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-dashed"
          style={{ left: pct(mean.baselineMean) }}
        />
        <span
          aria-hidden="true"
          data-mark="hardened"
          className="bg-emerald absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: pct(mean.hardenedMean) }}
        />
      </div>
      <div className="type-micro text-ink-secondary flex flex-wrap items-baseline justify-between gap-x-3">
        <span>
          {fixed(mean.baselineMean)} {'\u2192'} {fixed(mean.hardenedMean)}
        </span>
        <span className="text-ink-tertiary">
          w{'\u00b7'}mean {fixed(mean.baselineContribution)} {'\u2192'} {fixed(mean.hardenedContribution)}
        </span>
      </div>
      {mismatch && (
        <p role="alert" className="type-caption bg-amber-tint text-amber-ink rounded-xs px-2 py-1">
          score mismatch
        </p>
      )}
    </li>
  );
}

function AggregateLine({ label, check }: { label: string; check: AggregateCheck }) {
  if (check.recorded === null) return <li className="type-micro text-ink-tertiary">{label}: waiting for run.finished</li>;
  return (
    <li className={`type-micro ${check.ok ? 'text-ink-secondary' : 'text-amber-ink'}`}>
      {label}: {'\u03a3'} weight {'\u00d7'} mean = {check.computed.toFixed(9)}, recorded {check.recorded.toFixed(9)}{' '}
      <span className="inline-flex align-middle">
        {check.ok ? <CircleCheck size={13} aria-hidden="true" /> : <CircleAlert size={13} aria-hidden="true" />}
      </span>
      <span className="sr-only">{check.ok ? 'matches' : 'does not match'}</span>
    </li>
  );
}

interface BreakdownProps {
  baseline: ReturnType<typeof collectScores>;
  hardened: ReturnType<typeof collectScores>;
}

function ReliabilityBreakdown({ baseline, hardened }: BreakdownProps) {
  const means = useMemo(() => dimensionMeans(baseline, hardened), [baseline, hardened]);
  const base = checkAggregate(means, 'baseline', baseline.aggregate);
  const hard = checkAggregate(means, 'hardened', hardened.aggregate);
  const ready = baseline.scores.size > 0 && hardened.scores.size > 0;
  const mismatch = base.ok === false || hard.ok === false;
  return (
    <section aria-labelledby="breakdown" className="border-line bg-surface flex min-w-0 flex-col gap-2 border p-4">
      <h2 id="breakdown" className="type-headline">Reliability breakdown</h2>
      {!ready ? (
        <div aria-hidden="true" className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="skeleton h-14 w-full" />
          ))}
        </div>
      ) : (
        <>
          <ul>
            {means.map((mean) => (
              <Dumbbell key={mean.dimension} mean={mean} mismatch={mismatch} />
            ))}
          </ul>
          <ul className="flex flex-col gap-0.5" aria-label="Aggregate integrity check">
            <AggregateLine label="Baseline" check={base} />
            <AggregateLine label="Hardened" check={hard} />
          </ul>
        </>
      )}
    </section>
  );
}

function Picker({ launches }: { launches: Launch[] }) {
  const router = useRouter();
  const [base, setBase] = useState('');
  const [hard, setHard] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (base && hard) router.push(`/diff?base=${encodeURIComponent(base.trim())}&hard=${encodeURIComponent(hard.trim())}`);
  };
  const paired = launches.filter((l) => l.partner !== null);
  return (
    <section aria-labelledby="diff-picker" className="border-line bg-surface flex max-w-2xl flex-col gap-4 border p-4">
      <h2 id="diff-picker" className="type-headline">Pick runs to compare</h2>
      {paired.length === 0 ? (
        <p className="type-body-prose text-ink-secondary">Pick a paired baseline and hardened run, or launch one from the arena.</p>
      ) : (
        <div className="flex flex-col gap-1">
          <h3 className="type-label text-ink-tertiary">Paired runs {HISTORY_LABEL}</h3>
          <ul className="flex flex-col">
            {paired.map(({ primary, partner }) => (
              <li key={primary.run_id}>
                <Link
                  href={`/diff?base=${encodeURIComponent(primary.run_id)}&hard=${encodeURIComponent(partner?.run_id ?? '')}`}
                  className="type-data text-ink-secondary hover-surface flex min-h-8 items-center rounded-sm px-1 pointer-coarse:min-h-11"
                >
                  seed {primary.seed} {'\u00b7'} {primary.mode} {'\u00b7'} {primary.run_id} {'\u2192'} {partner?.run_id}
                  {primary.aggregate !== undefined && partner?.aggregate !== undefined
                    ? ` \u00b7 ${fixed(primary.aggregate)} \u2192 ${fixed(partner.aggregate)}`
                    : ''}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="flex flex-col gap-1">
          <span className="type-body">Baseline run id</span>
          <input className="input" value={base} onChange={(e) => setBase(e.target.value)} placeholder="run-0001" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="type-body">Hardened run id</span>
          <input className="input" value={hard} onChange={(e) => setHard(e.target.value)} placeholder="run-0002" />
        </label>
        <button type="submit" className="btn btn-secondary" disabled={!base.trim() || !hard.trim()}>
          Compare
        </button>
      </form>
    </section>
  );
}

function CompareNotice({ compare }: { compare: CompareState }) {
  if (compare.status === 'waiting') {
    return (
      <p role="status" className="type-body-prose text-ink-secondary">
        Waiting for both runs to finish{'\u2026'}
      </p>
    );
  }
  if (compare.status === 'error') {
    return (
      <p role="alert" className="type-body text-rose-ink bg-rose-tint rounded-sm px-3 py-2">
        <Message text={compare.error.message} />
      </p>
    );
  }
  return null;
}

interface DiffTheaterProps {
  base: string | null;
  hard: string | null;
  /** The expanded scenario row from the URL. */
  scenario: string | null;
}

/**
 * `/diff?base=&hard=&s=`. Baseline against Hardened on the same seed: the verdict strip, the
 * reliability breakdown, a per-scenario delta matrix with attribution, and mutation coverage.
 * Without both run ids it offers the paired runs stored on this device and two id inputs.
 */
export function DiffTheater({ base, hard, scenario }: DiffTheaterProps) {
  const history = useRunHistory();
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

  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : [];
  const scenarioIds = useMemo(() => {
    if (runStarted) return runStarted.scenario_ids;
    return suite.map((s) => s.scenario_id);
  }, [runStarted, suite]);

  const byVariant = useMemo(
    () => ({
      baseline: streams.find((s) => s.variant === 'baseline') ?? streams[0],
      hardened: streams.find((s) => s.variant === 'hardened') ?? streams[1],
    }),
    [streams],
  );
  const baselineScores = useMemo(() => collectScores(byVariant.baseline?.events ?? []), [byVariant.baseline?.events]);
  const hardenedScores = useMemo(() => collectScores(byVariant.hardened?.events ?? []), [byVariant.hardened?.events]);
  const steps = useMemo(() => buildSteps(streams.map((s) => ({ runId: s.runId, events: s.events }))), [streams]);

  if (!base || !hard) return <Picker launches={groupLaunches(history)} />;

  const report = compare.status === 'ready' ? compare.report : null;
  const rows = report ? buildDeltaRows(report, scenarioIds) : [];
  const failed = streams.find((s) => s.failed)?.failed ?? null;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <p className="type-data text-ink-secondary">
        baseline <span className="text-ink-primary">{base}</span> {'\u2192'} hardened <span className="text-ink-primary">{hard}</span>
        {' \u00b7 '}
        <Link href="/diff" className="text-ink-secondary hover:text-ink-primary underline">
          Pick other runs
        </Link>
      </p>

      <CompareNotice compare={compare} />
      {failed && compare.status !== 'error' && (
        <p role="alert" className="type-body text-rose-ink bg-rose-tint rounded-sm px-3 py-2">
          {failed}
        </p>
      )}

      {report ? (
        <VerdictStrip report={report} />
      ) : (
        <div aria-hidden="true" className="skeleton h-[120px] w-full" />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-5">
          <ReliabilityBreakdown baseline={baselineScores} hardened={hardenedScores} />
        </div>
        <section aria-labelledby="delta-matrix" className="border-line bg-surface flex min-w-0 flex-col gap-2 border p-4 lg:col-span-7">
          <h2 id="delta-matrix" className="type-headline">Score changes by scenario</h2>
          {report ? (
            <>
              {report.dimensions.length === 0 && (
                <p className="type-body-prose text-ink-secondary">No dimension moved between baseline and hardened on this seed.</p>
              )}
              <DeltaMatrix
                rows={rows}
                scenarios={suite}
                streams={streams}
                steps={steps}
                base={report.baseline_run_id}
                hard={report.hardened_run_id}
                expanded={expanded}
                onExpand={setExpanded}
                instant={reducedMotion}
              />
            </>
          ) : (
            <div aria-hidden="true" className="skeleton h-64 w-full" />
          )}
        </section>
      </div>

      <section aria-labelledby="coverage" className="border-line bg-surface flex flex-col gap-3 border p-4">
        <h2 id="coverage" className="type-headline">Mutation coverage</h2>
        <CoverageHeatmap source={mutation} baseCoverage={scenarios.status === 'ready' ? scenarios.data.coverage : null} />
      </section>
    </div>
  );
}
