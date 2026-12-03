'use client';

import { m } from 'motion/react';
import { QuadrantMark } from '@/components/ui/Icons';
import { useArena } from './ArenaContext';
import { Scrubber, Transport } from './Transport';

const LANES = ['state', 'tool', 'fault', 'check', 'outcome'] as const;

/**
 * The track region: 168px at lg (ruler 24 + five 20px lanes + 44px transport), 144px at md (ruler 20
 * + five 16px lanes + transport), and at sm a sticky bottom bar of a 28px scrubber plus the
 * transport, padded by the safe-area inset. The lane bodies are the slot Task 3.5 fills.
 */
export function TrackSlot() {
  const { state, actions } = useArena();
  const focused = state.focusedScenarioId;
  const scenarioSteps = state.steps.filter((s) => s.scenarioId === focused);

  return (
    <section
      aria-label="Execution timeline"
      data-slot="turn-track"
      className="bg-obsidian-1 border-hairline sticky bottom-0 z-40 flex flex-col border-t pb-[env(safe-area-inset-bottom)] md:static md:z-20 md:h-36 md:min-h-0 md:pb-0 lg:h-[168px]"
    >
      <div className="md:hidden">
        <Scrubber />
      </div>

      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        <div className="border-hairline flex h-5 shrink-0 items-stretch border-b lg:h-6">
          <span className="type-label text-ink-tertiary flex w-16 shrink-0 items-center pl-3">
            {focused ?? 'Run'}
          </span>
          <ol className="flex min-w-0 flex-1">
            {scenarioSteps.length === 0 ? (
              <li className="type-micro text-ink-tertiary flex items-center">No steps yet</li>
            ) : (
              scenarioSteps.map((step) => {
                const here = step.index === state.stepIndex;
                return (
                  <li key={step.index} className="relative flex min-w-8 flex-1">
                    <button
                      type="button"
                      aria-current={here ? 'step' : undefined}
                      aria-label={`${step.scenarioId} turn ${step.turn}`}
                      onClick={() => actions.seek(step.index)}
                      className={`type-micro hover:text-ink-primary flex flex-1 items-center gap-1 px-1 ${
                        here ? 'text-ink-primary' : 'text-ink-tertiary'
                      }`}
                    >
                      {here && (
                        <m.span layoutId="playhead-knob" transition={{ type: 'spring', stiffness: 520, damping: 44 }}>
                          <QuadrantMark size={12} />
                        </m.span>
                      )}
                      t{step.turn}
                    </button>
                  </li>
                );
              })
            )}
          </ol>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {LANES.map((lane) => (
            <div key={lane} className="border-hairline flex min-h-0 flex-1 items-center border-b last:border-b-0">
              <span className="type-micro text-ink-tertiary w-16 shrink-0 pl-3">{lane}</span>
              <span className="bg-hairline-strong/30 h-px flex-1" aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>

      <Transport />
    </section>
  );
}
