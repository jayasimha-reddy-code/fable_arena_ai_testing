'use client';

import { m } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useSuite } from '@/hooks/useSuite';
import type { Scenario } from '@/lib/api-types';
import type { Outcome } from '@/lib/strain';
import { useArena } from './ArenaContext';

type Band = Scenario['band'];

const SPRING_LAYOUT = { type: 'spring', stiffness: 520, damping: 44, mass: 1 } as const;

const BANDS: readonly { band: Band; short: string; ink: string }[] = [
  { band: 'budget_collisions', short: 'Budget', ink: 'text-rose-ink' },
  { band: 'tool_failures', short: 'Tools', ink: 'text-amber-ink' },
  { band: 'midflight_chaos', short: 'Chaos', ink: 'text-indigo-ink' },
  { band: 'adversarial', short: 'Injection', ink: 'text-cyan-ink' },
];

const OUTCOME_WORD: Record<Outcome | 'pending', string> = {
  success: 'succeeded',
  failure: 'failed',
  breach: 'hit a sandbox invariant breach',
  pending: 'pending',
};

/**
 * One mark per agent: baseline is a dashed ring, hardened a solid dot. The outcome adds a stroke
 * of its own (a slash through a failure), so a red/green pair is never the only signal.
 */
function VariantMark({ variant, outcome }: { variant: 'baseline' | 'hardened'; outcome: Outcome | null }) {
  const state = outcome ?? 'pending';
  const color =
    state === 'success'
      ? 'text-emerald-ink'
      : state === 'pending'
        ? 'text-line-strong'
        : 'text-rose-ink';
  const label = `${variant} ${OUTCOME_WORD[state]}`;
  return (
    <svg viewBox="0 0 10 10" width="10" height="10" role="img" aria-label={label} className={`shrink-0 ${color}`}>
      <title>{label}</title>
      {variant === 'baseline' ? (
        <circle cx="5" cy="5" r="3.75" fill="none" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2.2 1.6" />
      ) : (
        <circle cx="5" cy="5" r="3.75" fill="currentColor" />
      )}
      {(state === 'failure' || state === 'breach') && (
        <path d="M1.5 8.5 8.5 1.5" stroke="currentColor" strokeWidth="1.25" className="stroke-canvas" />
      )}
    </svg>
  );
}

function SkeletonCells({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} aria-hidden="true" className="skeleton h-[26px] w-14 shrink-0 md:h-9 md:w-11 lg:h-[26px] lg:w-14" />
      ))}
    </>
  );
}

/**
 * The scenario rail: S01-S20 in four bands. It is a 72px vertical rail at lg, a 44px band strip at
 * md, and a 44px sticky scroll-snap chip bar at sm. Selecting a cell moves the playhead to that
 * scenario's first step.
 */
export function ScenarioRail() {
  const { state, actions } = useArena();
  const { scenarios, health } = useSuite();
  const current = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [state.focusedScenarioId]);

  const skeletonCount = health.status === 'ready' ? health.data.scenario_count : 20;
  const strainById = new Map(state.strain.map((s) => [s.scenarioId, s]));

  return (
    <nav
      aria-label="Scenarios"
      className="bg-surface border-line scrollbar-none sticky top-12 z-20 flex h-11 snap-x snap-mandatory items-center gap-1 overflow-x-auto border-b px-2 md:static md:z-auto md:px-3 lg:h-full lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-x-hidden lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-2 lg:py-1.5"
    >
      {scenarios.status !== 'ready' ? (
        <SkeletonCells count={skeletonCount} />
      ) : (
        BANDS.map(({ band, short, ink }) => (
          <div
            key={band}
            role="group"
            aria-label={band.replace('_', ' ')}
            className="flex items-center gap-1 pr-2 last:pr-0 md:pr-3 md:last:pr-0 lg:flex-col lg:items-stretch lg:gap-0.5 lg:pr-0 lg:pb-2 lg:last:pb-0"
          >
            <span className={`type-caption hidden font-semibold lg:block ${ink}`}>
              {short}
            </span>
            {scenarios.data.scenarios
              .filter((s) => s.band === band)
              .map((scenario) => {
                const strain = strainById.get(scenario.scenario_id);
                const selected = scenario.scenario_id === state.focusedScenarioId;
                return (
                  <button
                    key={scenario.scenario_id}
                    ref={selected ? current : undefined}
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    aria-label={`${scenario.scenario_id}: ${scenario.title}`}
                    title={scenario.title}
                    onClick={() => actions.selectScenario(scenario.scenario_id)}
                    className={`type-data relative flex h-11 shrink-0 snap-start items-center gap-1.5 rounded-sm px-3 hover-surface [--hover-bg:var(--surface-strong)] md:h-9 md:w-11 md:justify-center md:gap-1 md:rounded-xs md:px-0 md:max-lg:pointer-coarse:h-11 lg:h-[26px] lg:w-14 lg:justify-start lg:px-1.5 ${
                      selected
                        ? 'bg-surface-strong text-ink-primary'
                        : 'bg-surface-sunken text-ink-secondary md:bg-surface lg:bg-surface'
                    }`}
                  >
                    {selected && (
                      <m.span
                        layoutId="rail-selected"
                        transition={{ type: 'spring', stiffness: 520, damping: 44, mass: 1 }}
                        aria-hidden="true"
                        className="bg-ink-primary absolute inset-y-0 left-0 w-0.5"
                      />
                    )}
                    {selected ? (
                      <m.span layoutId="scenario-id" transition={SPRING_LAYOUT} className="type-micro lg:text-[12px]">
                        {scenario.scenario_id}
                      </m.span>
                    ) : (
                      <span className="type-micro lg:text-[12px]">{scenario.scenario_id}</span>
                    )}
                    <span className="flex items-center gap-0.5 md:hidden lg:flex">
                      <VariantMark variant="baseline" outcome={strain?.baseline ?? null} />
                      <VariantMark variant="hardened" outcome={strain?.hardened ?? null} />
                    </span>
                  </button>
                );
              })}
          </div>
        ))
      )}
    </nav>
  );
}
