'use client';

import Link from 'next/link';
import { ViewTransition, useMemo, useRef, useState } from 'react';
import { selectLattice } from '@/components/lattice/latticeModel';
import { StressLattice, useLatticeGrid } from '@/components/lattice/StressLattice';
import { Message } from '@/components/ui/Message';
import { IconMenu, QuadrantMark } from '@/components/ui/Icons';
import { useLaunch } from '@/hooks/useLaunch';
import { useRunHistory } from '@/hooks/useRunHistory';
import { useSuite, type Loadable } from '@/hooks/useSuite';
import type { HealthResponse } from '@/lib/api-types';
import { healthBlocker } from '@/lib/api';
import { arenaHref, groupLaunches, HISTORY_LABEL, type Launch } from '@/lib/history';
import { RouteNav } from './DockedHeader';

const fixed = (value: number | undefined): string => (value === undefined ? '…' : value.toFixed(3));

function HealthLine({ health, onRetry }: { health: Loadable<HealthResponse>; onRetry: () => void }) {
  if (health.status === 'loading') {
    return <div className="skeleton h-5 w-72 max-w-full" aria-label="Checking the API" role="status" />;
  }
  if (health.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="type-body-prose text-fault-crimson-ink !text-sm !leading-5">
          <Message text={health.error.message} />
        </p>
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  const { suite_version, scenario_count, db_ok, live_llm_configured } = health.data;
  return (
    <p className="type-micro text-ink-secondary">
      {suite_version} · {scenario_count} scenarios · ledger {db_ok ? 'ok' : 'down'} · live LLM{' '}
      {live_llm_configured ? 'on' : 'off'}
    </p>
  );
}

function RecentRuns({ launches }: { launches: Launch[] }) {
  if (launches.length === 0) return null;
  return (
    <section aria-labelledby="recent-runs" className="flex flex-col gap-1">
      <h2 id="recent-runs" className="type-label text-ink-tertiary">
        Recent runs {HISTORY_LABEL}
      </h2>
      <ul className="flex flex-col">
        {launches.slice(0, 3).map((launch) => {
          const { primary, partner } = launch;
          const scores = partner
            ? `${fixed(primary.aggregate)} → ${fixed(partner.aggregate)}`
            : fixed(primary.aggregate);
          return (
            <li key={primary.run_id}>
              <Link
                href={arenaHref(launch)}
                transitionTypes={['launch']}
                className="type-micro text-ink-secondary hover-surface flex min-h-8 items-center truncate rounded-sm px-1 pointer-coarse:min-h-11"
              >
                seed {primary.seed} · {partner ? 'paired' : primary.variant} · {primary.mode} · {scores}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The expanded Command Header (idle `/`): it fills the viewport (at least 560px at lg, 440px at
 * md), so the idle page has no dead band under it, and stacks at sm. Launch posts `{}` so every
 * server default applies. The lattice slot and the docked header mark share `name="fable-mark"`,
 * so a successful launch collapses one into the other.
 */
export function CommandHeader() {
  const { health, scenarios, retry } = useSuite();
  const history = useRunHistory();
  const { launch, status, error, clearError } = useLaunch();
  const [menu, setMenu] = useState(false);
  const section = useRef<HTMLElement>(null);
  const grid = useLatticeGrid(scenarios.status === 'ready' ? scenarios.data.scenarios : null);
  const rest = useMemo(() => selectLattice(grid, null), [grid]);

  const count = health.status === 'ready' ? health.data.scenario_count : null;
  const blocker = health.status === 'ready' ? healthBlocker(health.data) : null;
  const unreachable = health.status === 'error';
  const disabled = status === 'starting' || blocker !== null || unreachable;
  const reason = blocker ?? (unreachable ? health.error.message : null);
  const label = count === null ? 'Launch crash test' : `Launch ${count}-scenario crash test`;

  return (
    <section
      ref={section}
      aria-label="Command header"
      className="border-hairline bg-obsidian-1 flex min-h-svh flex-col border-b md:min-h-[max(100svh,440px)] lg:min-h-[max(100svh,560px)]"
    >
      <div className="flex h-12 items-center gap-3 px-4 md:h-14 lg:px-8">
        <span className="flex items-center gap-2">
          <QuadrantMark size={16} />
          <span className="type-title">FABLE</span>
        </span>
        <RouteNav className="hidden lg:block" />
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={menu}
          aria-controls="idle-menu"
          onClick={() => setMenu((open) => !open)}
          className="btn btn-ghost ml-auto size-8 !p-0 pointer-coarse:size-11 lg:hidden"
        >
          <IconMenu />
        </button>
      </div>
      {menu && (
        <div id="idle-menu" className="border-hairline border-t px-4 py-2 lg:hidden">
          <RouteNav onNavigate={() => setMenu(false)} />
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 content-start items-stretch gap-6 px-4 pb-6 md:grid-cols-8 md:content-stretch md:gap-4 md:px-6 lg:grid-cols-12 lg:gap-6 lg:px-8 lg:pb-8">
        <ViewTransition
          enter={{ launch: 'fable-fade', default: 'none' }}
          exit={{ launch: 'fable-fade', default: 'none' }}
          default="none"
        >
          <div className="order-2 flex flex-col justify-center gap-5 md:order-1 md:col-span-5 lg:col-span-5">
            <h1 className="flex flex-col">
              <span className="type-placard">FABLE</span>
              <span className="type-placard text-ink-secondary">Crash-test arena</span>
            </h1>
            <p className="type-body-prose text-ink-secondary">
              Two agent brains, one deterministic rig,{' '}
              <span className="font-mono">{count ?? 20}</span> scenarios of outages, price spikes,
              injections, and cancellations.
            </p>

            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-3 md:flex-row">
                <button
                  type="button"
                  disabled={disabled}
                  aria-describedby={reason ? 'launch-reason' : undefined}
                  onClick={() => void launch({})}
                  className="btn btn-primary btn-lg min-w-[19rem] justify-center"
                >
                  {status === 'starting' ? 'Starting…' : label}
                </button>
                <Link href="/designer" className="btn btn-secondary btn-lg justify-center">
                  Design a run
                </Link>
              </div>
              {reason && (
                <p id="launch-reason" className="type-caption text-ink-tertiary">
                  <Message text={reason} />
                </p>
              )}
              {error && (
                <p role="alert" className="type-caption text-fault-crimson-ink">
                  <Message text={error.message} />{' '}
                  <button type="button" className="underline" onClick={clearError}>
                    Dismiss
                  </button>
                </p>
              )}
            </div>

            <HealthLine health={health} onRetry={retry} />
            <RecentRuns launches={groupLaunches(history)} />
          </div>
        </ViewTransition>

        <div className="order-1 md:order-2 md:col-span-3 md:self-center lg:col-span-7">
          <ViewTransition name="fable-mark" share="fable-mark-morph" default="none">
            <StressLattice
              grid={grid}
              state={rest}
              interactive
              pointerRegion={section}
              className="h-[220px] md:h-[360px] lg:h-[472px]"
            />
          </ViewTransition>
        </div>
      </div>
    </section>
  );
}
