'use client';

import { m } from 'motion/react';
import type { ReactNode } from 'react';
import { SPRING_PRESS } from '@/components/ui/Fields';
import { Segmented } from '@/components/ui/Segmented';
import {
  IconPause,
  IconPlay,
  IconStart,
  IconStepBack,
  IconStepForward,
} from '@/components/ui/Icons';
import { faultStepIndexes } from '@/lib/track-model';
import { SPEEDS, speedLabel, type Speed } from '@/lib/playhead';
import { useMemo } from 'react';
import { useArena } from './ArenaContext';

const KEY =
  'bg-slate-2 text-ink-primary border-control-edge shadow-etched hover-surface [--hover-bg:var(--slate-3)] grid size-9 shrink-0 place-items-center rounded-sm border disabled:opacity-60 pointer-coarse:size-11';

/** Press feedback: `scale(0.97)` on `spring-press`, interruptible. Reduced motion applies it instantly. */
const PRESS = { whileTap: { scale: 0.97 }, transition: SPRING_PRESS } as const;

const SPEED_OPTIONS = SPEEDS.map((speed) => ({
  value: speed,
  label: speedLabel(speed),
  ariaLabel: `${speed} times speed`,
}));

/**
 * The playhead deck, styled like an instrument rather than a media player: start, step back,
 * play/pause, step forward, the speed selector (4x is the default on every launch), and End.
 * Step buttons and the keyboard are the non-drag alternatives to scrubbing (WCAG 2.5.7). `children`
 * sits at the right edge: the run minimap at md and lg.
 */
export function Transport({ children }: { children?: ReactNode }) {
  const { state, actions } = useArena();
  const empty = state.steps.length === 0;
  return (
    <div
      role="group"
      aria-label="Playhead transport"
      className="bg-obsidian-1 flex h-11 shrink-0 items-center gap-1 px-3 py-1 md:h-11 pointer-coarse:h-14"
    >
      <m.button type="button" className={KEY} aria-label="Start" disabled={empty} onClick={actions.seekHome} {...PRESS}>
        <IconStart />
      </m.button>
      <m.button type="button" className={KEY} aria-label="Step back" disabled={empty} onClick={() => actions.stepBy(-1)} {...PRESS}>
        <IconStepBack />
      </m.button>
      <m.button
        type="button"
        className={KEY}
        aria-label={state.playing ? 'Pause' : 'Play'}
        aria-pressed={state.playing}
        disabled={empty}
        onClick={actions.toggle}
        {...PRESS}
      >
        {state.playing ? <IconPause /> : <IconPlay />}
      </m.button>
      <m.button type="button" className={KEY} aria-label="Step forward" disabled={empty} onClick={() => actions.stepBy(1)} {...PRESS}>
        <IconStepForward />
      </m.button>
      <span className="ml-1">
        <Segmented<Speed>
          label="Playhead speed"
          value={state.speed}
          options={SPEED_OPTIONS}
          onChange={actions.setSpeed}
        />
      </span>
      <m.button type="button" className={`${KEY} type-micro w-auto px-3`} disabled={empty} onClick={actions.seekEnd} {...PRESS}>
        End
      </m.button>
      {/* Its width is reserved either way, so the minimap beside it never moves when it appears. */}
      <span
        className={`type-micro text-ink-tertiary ml-2 hidden w-40 shrink-0 lg:inline ${state.atBufferEdge ? '' : 'invisible'}`}
        aria-hidden={!state.atBufferEdge}
      >
        Waiting at the buffer edge
      </span>
      {children}
    </div>
  );
}

/**
 * sm: a native range is the keyboard- and touch-friendly scrubber (arrow keys step, no drag
 * needed), with an amber diamond at every step where a fault struck, so the Operator can see where
 * the run was hit before playing it.
 */
export function Scrubber() {
  const { state, actions } = useArena();
  const last = Math.max(0, state.steps.length - 1);
  const step = state.steps[state.stepIndex];
  const text = step ? `${step.scenarioId} \u00b7 t${step.turn}` : 'No steps yet';
  const faults = useMemo(() => faultStepIndexes(state.steps, state.streams), [state.steps, state.streams]);
  return (
    <div className="flex h-7 items-center gap-3 px-3">
      <div className="relative flex min-w-0 flex-1 items-center">
        {last > 0 &&
          faults.map((index) => (
            <span
              key={index}
              aria-hidden="true"
              data-fault-mark={index}
              className="bg-fault-amber pointer-events-none absolute top-0.5 size-1.5 -translate-x-1/2 rotate-45"
              style={{ left: `${(index / last) * 100}%` }}
            />
          ))}
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={state.stepIndex}
          disabled={state.steps.length === 0}
          aria-label="Playhead position"
          aria-valuetext={text}
          onChange={(event) => actions.seek(Number(event.target.value))}
          className="accent-ink-primary h-6 min-w-0 flex-1 pointer-coarse:h-11"
        />
      </div>
      <span className="type-micro text-ink-secondary shrink-0">{text}</span>
    </div>
  );
}
