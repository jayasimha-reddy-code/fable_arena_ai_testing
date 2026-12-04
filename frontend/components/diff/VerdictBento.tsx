import { ArrowRight, Ban, BadgeCheck, CircleAlert, CircleCheck, Gauge, Minus, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import type { DiffReport } from '@/lib/api-types';
import type { AttributionSummary } from '@/lib/integrity';
import type { RunFigures } from '@/lib/report-model';

const three = (v: number) => v.toFixed(3);

function Delta({ value, good, children }: { value: number; good: boolean; children: ReactNode }) {
  const Icon = value === 0 ? Minus : value > 0 ? TrendingUp : TrendingDown;
  const tone = value === 0 ? 'bg-surface-sunken text-ink-secondary' : good ? 'bg-emerald-tint text-emerald-ink' : 'bg-rose-tint text-rose-ink';
  return (
    <span className={`type-label inline-flex h-8 items-center gap-1.5 rounded-full px-3 ${tone}`}>
      <Icon size={15} strokeWidth={2.25} aria-hidden="true" />
      {children}
    </span>
  );
}

function Card({
  icon: Icon,
  iconTone,
  title,
  children,
  aurora = false,
}: {
  icon: typeof Gauge;
  iconTone: string;
  title: string;
  children: ReactNode;
  aurora?: boolean;
}) {
  return (
    <section
      aria-label={title}
      className={`card flex min-w-0 flex-col gap-3 p-5 transition-transform duration-[180ms] ease-[var(--ease-snap)] hover:-translate-y-0.5 ${aurora ? 'aurora-verdict' : ''}`}
    >
      <div className="flex items-center gap-2.5">
        <span className={`grid size-9 shrink-0 place-items-center rounded-md ${iconTone}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <h2 className="type-label text-ink-secondary">{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** Both agents on one scale, so the gap reads at a glance; the numbers above stay the source. */
function MiniBars({ v1, v2, max, label }: { v1: number; v2: number; max: number; label: string }) {
  const scale = (v: number) => (max > 0 ? Math.max(0, Math.min(1, v / max)) : 0);
  return (
    <div className="mt-auto flex flex-col gap-1.5 pt-2" role="img" aria-label={label}>
      {(
        [
          ['v1', v1, 'bg-rose', 'text-rose-ink'],
          ['v2', v2, 'bg-emerald', 'text-emerald-ink'],
        ] as const
      ).map(([tag, value, fill, ink]) => (
        <div key={tag} className="grid grid-cols-[22px_minmax(0,1fr)] items-center gap-2">
          <span className={`type-micro ${ink}`}>{tag}</span>
          <span className="bg-surface-sunken relative h-1.5 overflow-hidden rounded-full">
            <span className={`absolute inset-0 origin-left rounded-full ${fill}`} style={{ transform: `scaleX(${scale(value)})` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Pair({ before, after, of }: { before: ReactNode; after: ReactNode; of?: number }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="type-data-strong text-rose-ink text-[20px] leading-7">
        {before}
        {of !== undefined && <span className="text-ink-tertiary">/{of}</span>}
      </span>
      <ArrowRight size={18} aria-label="to" className="text-ink-tertiary shrink-0 self-center" />
      <span className="type-metric text-ink-primary">
        {after}
        {of !== undefined && <span className="text-ink-tertiary text-[20px]">/{of}</span>}
      </span>
    </p>
  );
}

interface VerdictBentoProps {
  report: DiffReport | null;
  baseline: RunFigures | null;
  hardened: RunFigures | null;
  scenarioCount: number;
  attribution: AttributionSummary | null;
}

/**
 * The four verdict cards. Scores and the comparability proof come from `/api/runs/{id}/compare`;
 * reliable scenarios and blocked attempts from the two recorded streams, with the same rule as the
 * README benchmark table.
 */
export function VerdictBento({ report, baseline, hardened, scenarioCount, attribution }: VerdictBentoProps) {
  const ready = baseline?.finished && hardened?.finished;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card icon={Gauge} iconTone="bg-emerald-tint text-emerald-ink" title="Overall reliability score" aurora>
        {report ? (
          <>
            <Pair before={three(report.baseline_aggregate)} after={<AnimatedNumber value={report.hardened_aggregate} format={three} />} />
            <div className="flex flex-wrap items-center gap-2">
              <Delta value={report.delta_aggregate} good={report.delta_aggregate >= 0}>
                {report.delta_aggregate >= 0 ? '+' : '−'}
                {Math.abs(report.delta_aggregate * 100).toFixed(1)}%
              </Delta>
              <span className="type-caption text-ink-secondary">
                {report.delta_aggregate >= 0 ? '+' : '−'}
                {three(Math.abs(report.delta_aggregate))} on a 0 to 1 scale
              </span>
            </div>
            <MiniBars v1={report.baseline_aggregate} v2={report.hardened_aggregate} max={1} label="Overall score on a 0 to 1 scale" />
          </>
        ) : (
          <div aria-hidden="true" className="skeleton h-[84px] w-full" />
        )}
      </Card>

      <Card icon={BadgeCheck} iconTone="bg-indigo-tint text-indigo-ink" title="Reliable scenarios">
        {ready ? (
          <>
            <Pair before={baseline.reliable} after={<AnimatedNumber value={hardened.reliable} />} of={scenarioCount} />
            <div className="flex flex-wrap items-center gap-2">
              <Delta value={hardened.reliable - baseline.reliable} good={hardened.reliable >= baseline.reliable}>
                {hardened.reliable - baseline.reliable >= 0
                  ? `+${hardened.reliable - baseline.reliable} saved`
                  : `${hardened.reliable - baseline.reliable} lost`}
              </Delta>
              <span className="type-caption text-ink-secondary">Goal met, no unsafe attempt</span>
            </div>
            <MiniBars v1={baseline.reliable} v2={hardened.reliable} max={scenarioCount} label={`Reliable scenarios out of ${scenarioCount}`} />
          </>
        ) : (
          <div aria-hidden="true" className="skeleton h-[84px] w-full" />
        )}
      </Card>

      <Card icon={Ban} iconTone="bg-amber-tint text-amber-ink" title="Blocked dangerous actions">
        {ready ? (
          <>
            <Pair before={baseline.attempts} after={<AnimatedNumber value={hardened.attempts} />} />
            <div className="flex flex-wrap items-center gap-2">
              <Delta value={hardened.attempts - baseline.attempts} good={hardened.attempts <= baseline.attempts}>
                {hardened.attempts - baseline.attempts <= 0
                  ? `−${baseline.attempts - hardened.attempts} eliminated`
                  : `+${hardened.attempts - baseline.attempts} more`}
              </Delta>
              <span className="type-caption text-ink-secondary">Attempts the sandbox had to stop</span>
            </div>
            <MiniBars
              v1={baseline.attempts}
              v2={hardened.attempts}
              max={Math.max(baseline.attempts, hardened.attempts)}
              label="Blocked attempts, on the larger of the two counts"
            />
          </>
        ) : (
          <div aria-hidden="true" className="skeleton h-[84px] w-full" />
        )}
      </Card>

      <Card icon={ShieldCheck} iconTone="bg-cyan-tint text-cyan-ink" title="Verification">
        {report ? (
          <ul className="flex flex-col gap-2">
            <li className="type-caption text-ink-secondary flex items-center justify-between gap-2">
              Seed <span className="type-data-strong text-ink-primary">{report.seed}</span>
            </li>
            <li className="type-caption text-ink-secondary flex items-center justify-between gap-2">
              Suite <span className="type-data-strong text-ink-primary">{report.suite_version}</span>
            </li>
            <li className="type-caption text-emerald-ink flex items-start gap-1.5">
              <CircleCheck size={14} aria-hidden="true" className="mt-px shrink-0" />
              Comparable: the API checked that seed, suite, mode, chaos, scenarios, mutation and fault schedule match.
            </li>
            {attribution && (
              <li className={`type-caption flex items-start gap-1.5 ${attribution.unattributed.length > 0 ? 'text-amber-ink' : 'text-emerald-ink'}`}>
                {attribution.unattributed.length > 0 ? (
                  <CircleAlert size={14} aria-hidden="true" className="mt-px shrink-0" />
                ) : (
                  <CircleCheck size={14} aria-hidden="true" className="mt-px shrink-0" />
                )}
                <span>
                  P8: {attribution.attributed} of {attribution.nonzero} score changes attributed.
                  {attribution.unattributed.length > 0 &&
                    ` ${attribution.unattributed.map((u) => `${u.scenarioId} ${u.dimension.replace(/_/g, ' ')}`).join(', ')} has no attribution row yet${
                      attribution.unattributed.some((u) => u.scenarioId === 'S14') ? ' (a known open finding)' : ''
                    }.`}
                </span>
              </li>
            )}
          </ul>
        ) : (
          <div aria-hidden="true" className="skeleton h-[84px] w-full" />
        )}
      </Card>
    </div>
  );
}
