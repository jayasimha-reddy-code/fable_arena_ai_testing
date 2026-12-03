'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRunHistory } from '@/hooks/useRunHistory';
import { groupLaunches, HISTORY_LABEL } from '@/lib/history';
import { PageShell, Slot } from './PageShell';

const fixed = (value: number | undefined): string => (value === undefined ? '…' : value.toFixed(3));

/**
 * `/diff?base=&hard=&s=`. The verdict strip, reliability breakdown, delta matrix and mutation
 * coverage mount into the named slots. Without params it offers the paired launches stored on this
 * device, which is the only list of runs there is: the API cannot enumerate them.
 */
export function DiffRoute() {
  const params = useSearchParams();
  const history = useRunHistory();
  const base = params.get('base');
  const hard = params.get('hard');
  const launches = groupLaunches(history).filter((l) => l.partner !== null);

  return (
    <PageShell title="Diff theater">
      {base && hard ? (
        <p className="type-data text-ink-secondary">
          baseline <span className="text-ink-primary">{base}</span> → hardened{' '}
          <span className="text-ink-primary">{hard}</span>
        </p>
      ) : (
        <section aria-labelledby="diff-picker" className="flex max-w-2xl flex-col gap-2">
          <h2 id="diff-picker" className="type-label text-ink-tertiary">
            Paired runs {HISTORY_LABEL}
          </h2>
          {launches.length === 0 ? (
            <p className="type-body-prose text-ink-secondary">
              Pick a paired baseline and hardened run, or launch one from the arena.
            </p>
          ) : (
            <ul className="flex flex-col">
              {launches.map(({ primary, partner }) => (
                <li key={primary.run_id}>
                  <Link
                    href={`/diff?base=${encodeURIComponent(primary.run_id)}&hard=${encodeURIComponent(partner?.run_id ?? '')}`}
                    className="type-data text-ink-secondary hover:bg-slate-2 hover:text-ink-primary flex min-h-8 items-center rounded-sm px-1 pointer-coarse:min-h-11"
                  >
                    seed {primary.seed} · {primary.mode} · {fixed(primary.aggregate)} →{' '}
                    {fixed(partner?.aggregate)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <Slot name="verdict-strip" label="Verdict" className="lg:col-span-12 lg:min-h-[120px]" />
        <Slot name="reliability-breakdown" label="Reliability breakdown" className="lg:col-span-5" />
        <Slot name="delta-matrix" label="Δ matrix" className="lg:col-span-7" />
        <Slot name="mutation-coverage" label="Mutation coverage" className="lg:col-span-12" />
      </div>
    </PageShell>
  );
}
