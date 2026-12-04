'use client';

import { m } from 'motion/react';
import { memo, useMemo, type ReactNode } from 'react';
import { SPRING_PRESS } from '@/components/ui/Fields';
import { Segmented } from '@/components/ui/Segmented';
import { Pause, Play, SkipBack, StepBack, StepForward } from 'lucide-react';
import { faultStepIndexes } from '@/lib/track-model';
import { SPEEDS, speedLabel, type PlayStep, type Speed } from '@/lib/playhead';
import type { StreamInput } from '@/lib/map-model';
import type { FableArena } from '@/hooks/useFableArena';

const KEY =
  'bg-surface text-ink-primary border-line-strong shadow-control hover-surface [--hover-bg:var(--surface-sunken)] grid size-9 shrink-0 place-items-center rounded-full border disabled:opacity-60 pointer-coarse:size-11';
const ICON = { size: 16, strokeWidth: 2, 'aria-hidden': true } as const;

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
interface TransportProps {
  playing: boolean;
  speed: Speed;
  atBufferEdge: boolean;
  /** No steps have arrived yet. */
  empty: boolean;
  actions: FableArena['actions'];
  children?: ReactNode;
}

export const Transport = memo(function Transport({ playing, speed, atBufferEdge, empty, actions, children }: TransportProps) {
  return (
    <div
      role="group"
      aria-label="Playhead transport"
      className="bg-surface flex h-11 shrink-0 items-center gap-1 px-3 py-1 md:h-11 pointer-coarse:h-12 pointer-coarse:px-2"
    >
      <m.button type="button" className={KEY} aria-label="Start" disabled={empty} onClick={actions.seekHome} {...PRESS}>
        <SkipBack {...ICON} />
      </m.button>
      <m.button type="button" className={KEY} aria-label="Step back" disabled={empty} onClick={() => actions.stepBy(-1)} {...PRESS}>
        <StepBack {...ICON} />
      </m.button>
      <m.button
        type="button"
        className={KEY}
        aria-label={playing ? 'Pause' : 'Play'}
        aria-pressed={playing}
        disabled={empty}
        onClick={actions.toggle}
        {...PRESS}
      >
        {playing ? <Pause {...ICON} /> : <Play {...ICON} />}
      </m.button>
      <m.button type="button" className={KEY} aria-label="Step forward" disabled={empty} onClick={() => actions.stepBy(1)} {...PRESS}>
        <StepForward {...ICON} />
      </m.button>
      <span className="ml-1 pointer-coarse:ml-0">
        <Segmented<Speed>
          label="Playhead speed"
          value={speed}
          options={SPEED_OPTIONS}
          onChange={actions.setSpeed}
        />
      </span>
      <m.button type="button" className={`${KEY} type-micro w-auto px-3`} disabled={empty} onClick={actions.seekEnd} {...PRESS}>
        End
      </m.button>
      {/* Its width is reserved either way, so the minimap beside it never moves when it appears. */}
      <span
        className={`type-micro text-ink-tertiary ml-2 hidden w-40 shrink-0 lg:inline ${atBufferEdge ? '' : 'invisible'}`}
        aria-hidden={!atBufferEdge}
      >
        Waiting at the buffer edge
      </span>
      {children}
    </div>
  );
});

/**
 * sm: a native range is the keyboard- and touch-friendly scrubber (arrow keys step, no drag
 * needed), with an amber diamond at every step where a fault struck, so the Operator can see where
 * the run was hit before playing it.
 */
interface ScrubberProps {
  steps: readonly PlayStep[];
  stepIndex: number;
  streams: readonly StreamInput[];
  seek: (step: number) => void;
}

export const Scrubber = memo(function Scrubber({ steps, stepIndex, streams, seek }: ScrubberProps) {
  const last = Math.max(0, steps.length - 1);
  const step = steps[stepIndex];
  const text = step ? `${step.scenarioId} \u00b7 t${step.turn}` : 'No steps yet';
  const faults = useMemo(() => faultStepIndexes(steps, streams), [steps, streams]);
  return (
    <div className="flex h-7 items-center gap-3 px-3 pointer-coarse:h-11">
      <div className="relative flex min-w-0 flex-1 items-center">
        {last > 0 &&
          faults.map((index) => (
            <span
              key={index}
              aria-hidden="true"
              data-fault-mark={index}
              className="bg-amber pointer-events-none absolute top-[calc(50%-10px)] size-1.5 -translate-x-1/2 rotate-45"
              style={{ left: `${(index / last) * 100}%` }}
            />
          ))}
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={stepIndex}
          disabled={steps.length === 0}
          aria-label="Playhead position"
          aria-valuetext={text}
          onChange={(event) => seek(Number(event.target.value))}
          className="accent-indigo h-6 min-w-0 flex-1 pointer-coarse:h-11"
        />
      </div>
      <span className="type-micro text-ink-secondary shrink-0">{text}</span>
    </div>
  );
});
