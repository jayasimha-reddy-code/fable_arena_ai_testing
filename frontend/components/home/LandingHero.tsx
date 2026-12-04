'use client';

import { AnimatePresence, m } from 'motion/react';
import { ArrowRight, Database, FileChartColumn, LoaderCircle, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { ArenaHero3D } from '@/components/lattice/ArenaHero3D';
import type { Band } from '@/components/lattice/arenaHeroModel';
import { Message } from '@/components/ui/Message';
import { useLaunch } from '@/hooks/useLaunch';
import type { Loadable } from '@/hooks/useSuite';
import type { HealthResponse, ScenariosResponse } from '@/lib/api-types';
import { healthBlocker } from '@/lib/api';
import type { Launch } from '@/lib/history';
import { TRACKS } from './tracks';

const EASE = [0.2, 0.8, 0.2, 1] as const;
/** The hero's one authored entrance: copy rises in sequence while the sculpture fades up. */
const rise = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: EASE, delay: 0.06 + i * 0.07 },
});

/** The newest paired launch whose two aggregates are both recorded on this device. */
export function latestReport(launches: readonly Launch[]) {
  for (const { primary, partner } of launches) {
    if (!partner || primary.variant !== 'baseline') continue;
    if (typeof primary.aggregate !== 'number' || typeof partner.aggregate !== 'number') continue;
    return {
      href: `/diff?base=${encodeURIComponent(primary.run_id)}&hard=${encodeURIComponent(partner.run_id)}`,
      baseline: primary.aggregate,
      hardened: partner.aggregate,
    };
  }
  return null;
}

interface LandingHeroProps {
  health: Loadable<HealthResponse>;
  scenarios: Loadable<ScenariosResponse>;
  launches: readonly Launch[];
  focusBand: Band | null;
  onFocusBand: (band: Band | null) => void;
  onRetry: () => void;
}

/**
 * The idle `/`: a full-viewport editorial hero. Copy and the two calls to action on the left, the
 * interactive arena sculpture of the real suite on the right, all over a soft aurora that reaches
 * up under the glass nav. Launch posts `{}` so every server default applies.
 */
export function LandingHero({ health, scenarios, launches, focusBand, onFocusBand, onRetry }: LandingHeroProps) {
  const { launch, status, error, clearError } = useLaunch();
  const count = health.status === 'ready' ? health.data.scenario_count : null;
  const blocker = health.status === 'ready' ? healthBlocker(health.data) : null;
  const unreachable = health.status === 'error';
  const starting = status === 'starting';
  const reason = blocker ?? (unreachable ? health.error.message : null);
  const report = latestReport(launches);
  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;
  const perBand = (band: Band) => suite?.filter((s) => s.band === band).length ?? null;

  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate -mt-[var(--nav-h)] overflow-hidden pt-[var(--nav-h)]"
    >
      <div
        aria-hidden="true"
        className="aurora absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_72%,transparent)]"
      />
      <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-8 px-5 pt-6 pb-10 md:min-h-[calc(100svh-var(--nav-h))] md:grid-cols-12 md:gap-6 md:px-8 md:pt-4 md:pb-12 lg:gap-10">
        <div className="flex flex-col items-start md:col-span-7 lg:col-span-6">
          <m.p
            {...rise(0)}
            className="border-line bg-surface/80 text-ink-secondary shadow-control inline-flex items-center gap-2.5 rounded-[20px] border py-1.5 pr-4 pl-1.5 text-[13px] leading-[18px] font-semibold md:rounded-full md:pr-3.5"
          >
            <span className="bg-indigo-tint text-indigo-ink grid size-7 shrink-0 place-items-center rounded-full md:size-6">
              <ShieldCheck size={14} aria-hidden="true" />
            </span>
            <span className="flex flex-col md:flex-row md:items-center md:gap-2">
              <span>Autonomous AI Safety Lab</span>
              <span aria-hidden="true" className="bg-line-strong hidden size-1 rounded-full md:block" />
              <span className="sr-only md:hidden">, </span>
              <span className="text-ink-primary">{count ?? 20} Real-World Disasters</span>
            </span>
          </m.p>

          <m.h1 {...rise(1)} id="hero-title" className="type-hero text-ink-primary mt-6 max-w-[15ch]">
            Crash-Test AI Agents Before They Break Reality.
          </m.h1>

          <m.p {...rise(2)} className="type-lede text-ink-secondary mt-6">
            Watch a Naive AI travel agent{' '}
            <span className="bg-rose-tint text-rose-ink rounded-full px-2 py-0.5 font-mono text-[0.85em] font-medium whitespace-nowrap">
              v1
            </span>{' '}
            collide with hidden fees, server outages, sudden cancellations, and prompt injections — side-by-side
            against a Hardened agent{' '}
            <span className="bg-emerald-tint text-emerald-ink rounded-full px-2 py-0.5 font-mono text-[0.85em] font-medium whitespace-nowrap">
              v2
            </span>{' '}
            on the exact same scenarios. Every turn is recorded and scored, so you can see where one breaks and the
            other holds.
          </m.p>

          <m.div {...rise(3)} className="mt-8 flex w-full flex-col gap-3 md:w-auto md:flex-row md:flex-wrap">
            <button
              type="button"
              disabled={starting || reason !== null}
              aria-describedby={reason ? 'launch-reason' : undefined}
              onClick={() => void launch({})}
              className="btn btn-hero w-full md:w-auto"
            >
              {starting ? (
                <>
                  <LoaderCircle size={18} aria-hidden="true" className="animate-spin" />
                  Starting the crash test
                </>
              ) : (
                <>
                  Launch {count ?? 20}-Scenario Crash Test
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>
            <Link href="/designer" className="btn btn-secondary !h-14 w-full !px-6 text-[15px] md:w-auto">
              <SlidersHorizontal size={17} aria-hidden="true" />
              Customize Faults
            </Link>
          </m.div>

          <AnimatePresence initial={false}>
            {reason && (
              <m.div
                key="reason"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-amber-tint text-amber-ink mt-4 flex max-w-[58ch] flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3 text-[13px] leading-5"
              >
                <p id="launch-reason" className="min-w-0 flex-1">
                  <Message text={reason} />
                </p>
                {unreachable && (
                  <button type="button" onClick={onRetry} className="btn btn-secondary !h-8 !px-3 text-[13px]">
                    Retry
                  </button>
                )}
              </m.div>
            )}
            {error && (
              <m.p
                key="error"
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-rose-tint text-rose-ink mt-4 max-w-[58ch] rounded-2xl px-4 py-3 text-[13px] leading-5"
              >
                <Message text={error.message} />{' '}
                <button type="button" className="font-semibold underline" onClick={clearError}>
                  Dismiss
                </button>
              </m.p>
            )}
          </AnimatePresence>

          {report && (
            <m.div {...rise(4)} className="mt-5">
              <Link
                href={report.href}
                className="group border-line bg-surface shadow-card hover:shadow-raised inline-flex items-center gap-3 rounded-full border py-1.5 pr-2 pl-1.5 text-[14px] font-semibold transition-[box-shadow,transform] duration-200 ease-[var(--ease-snap)] hover:-translate-y-0.5"
              >
                <span className="bg-emerald-tint text-emerald-ink grid size-8 place-items-center rounded-full">
                  <FileChartColumn size={16} aria-hidden="true" />
                </span>
                View Latest Report
                <span className="bg-surface-sunken inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[13px] font-medium">
                  <span className="text-rose-ink">{report.baseline.toFixed(2)}</span>
                  <ArrowRight size={13} aria-label="to" className="text-ink-tertiary" />
                  <span className="text-emerald-ink">{report.hardened.toFixed(2)}</span>
                </span>
                <span className="sr-only">baseline to hardened aggregate score, on this device</span>
              </Link>
            </m.div>
          )}

          <m.ul {...rise(5)} className="text-ink-secondary mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium">
            <li className="inline-flex items-center gap-2">
              <Database size={15} aria-hidden="true" className="text-ink-tertiary" />
              {health.status === 'ready' ? (
                health.data.db_ok ? 'DuckDB trace ledger online' : 'Trace ledger unavailable'
              ) : health.status === 'error' ? (
                'API not reachable'
              ) : (
                <span className="skeleton inline-block h-3.5 w-40" />
              )}
            </li>
            {health.status === 'ready' && (
              <li className="inline-flex items-center gap-2">
                <span className="type-micro bg-surface/80 border-line rounded-full border px-2 py-0.5">{health.data.suite_version}</span>
                {health.data.live_llm_configured ? 'Live LLM available' : 'Deterministic mode'}
              </li>
            )}
          </m.ul>
        </div>

        <m.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}
          className="md:col-span-5 lg:col-span-6"
        >
          <ArenaHero3D
            scenarios={suite}
            focusBand={focusBand}
            onFocusBand={onFocusBand}
            className="mx-auto aspect-[1.08] w-full max-w-[680px]"
          />
          <ul aria-label="Disaster tracks" className="mt-2 flex flex-wrap justify-center gap-2">
            {TRACKS.map((track) => {
              const n = perBand(track.band);
              const on = focusBand === track.band;
              return (
                <li key={track.band}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onPointerEnter={() => onFocusBand(track.band)}
                    onPointerLeave={() => onFocusBand(null)}
                    onFocus={() => onFocusBand(track.band)}
                    onBlur={() => onFocusBand(null)}
                    onClick={() => onFocusBand(on ? null : track.band)}
                    className={`bg-surface/85 inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-[border-color,transform] duration-150 ease-[var(--ease-snap)] active:scale-[0.97] pointer-coarse:h-11 ${
                      on ? `${track.ring} ${track.ink}` : 'border-line text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${track.dot}`} />
                    {track.label}
                    {n !== null && <span className="type-micro text-ink-tertiary">{n}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </m.div>
      </div>
    </section>
  );
}
