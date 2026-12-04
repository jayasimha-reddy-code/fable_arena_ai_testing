'use client';

import { ArrowRight, FlaskConical, GitCompareArrows, LoaderCircle, Rocket } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { DiffTheater } from '@/components/diff/DiffTheater';
import { RunPairSwitcher } from '@/components/diff/RunPairSwitcher';
import { Message } from '@/components/ui/Message';
import { useLaunch } from '@/hooks/useLaunch';
import { useRunHistory } from '@/hooks/useRunHistory';
import { latestPair } from '@/lib/report-model';
import { PageShell } from './PageShell';

const TITLE = 'Comparison Report';
const LEDE = 'The Naive agent (v1) against the Hardened agent (v2) on the same seed and the same disasters, scenario by scenario.';

function NoRuns() {
  const { launch, status, error } = useLaunch();
  return (
    <section className="card aurora-verdict flex max-w-3xl flex-col items-start gap-4 p-6 md:p-8">
      <span className="bg-indigo-tint text-indigo-ink grid size-12 place-items-center rounded-xl">
        <Rocket size={22} aria-hidden="true" />
      </span>
      <h2 className="type-headline">No comparison on this device yet</h2>
      <p className="type-body-prose text-ink-secondary">
        Launch a paired crash test and this report fills itself in as soon as both agents finish. Runs launched on another device
        can be opened with Switch Run Pair and their two run IDs.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-hero" disabled={status === 'starting'} onClick={() => void launch()}>
          {status === 'starting' ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Rocket size={18} aria-hidden="true" />}
          {status === 'starting' ? 'Starting the crash test' : 'Launch a crash test'}
        </button>
        <Link href="/designer" className="btn btn-secondary">
          <FlaskConical size={16} aria-hidden="true" />
          Design one in the Fault Lab
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {error && (
        <p role="alert" className="type-caption text-rose-ink">
          <Message text={error.message} />
        </p>
      )}
    </section>
  );
}

/**
 * `/diff?base=&hard=&s=`. Without both ids it opens the newest completed paired run stored on
 * this device and writes its ids into the URL, so the report is never an empty picker when runs
 * exist. The API cannot list runs, so this device's history is the only list there is.
 */
export function DiffRoute() {
  const params = useSearchParams();
  const router = useRouter();
  const history = useRunHistory();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const base = params.get('base');
  const hard = params.get('hard');
  const fallback = useMemo(() => (base && hard ? null : latestPair(history)), [base, hard, history]);
  const resolvedBase = base && hard ? base : (fallback?.base ?? null);
  const resolvedHard = base && hard ? hard : (fallback?.hard ?? null);

  useEffect(() => {
    if (base && hard) return;
    if (!fallback) return;
    const next = new URLSearchParams(params.toString());
    next.set('base', fallback.base);
    next.set('hard', fallback.hard);
    router.replace(`/diff?${next.toString()}`, { scroll: false });
  }, [base, hard, fallback, params, router]);

  return (
    <PageShell
      title={TITLE}
      lede={LEDE}
      icon={GitCompareArrows}
      actions={hydrated ? <RunPairSwitcher history={history} base={resolvedBase} hard={resolvedHard} /> : null}
    >
      {!hydrated ? (
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-[168px] w-full rounded-lg" />
          ))}
        </div>
      ) : resolvedBase && resolvedHard ? (
        <DiffTheater key={`${resolvedBase}:${resolvedHard}`} base={resolvedBase} hard={resolvedHard} scenario={params.get('s')} />
      ) : (
        <NoRuns />
      )}
    </PageShell>
  );
}

/** Static frame while the search params resolve: no shimmer. */
export function DiffFallback() {
  return (
    <PageShell title={TITLE} lede={LEDE} icon={GitCompareArrows}>
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-[168px] w-full rounded-lg" />
        ))}
      </div>
    </PageShell>
  );
}
