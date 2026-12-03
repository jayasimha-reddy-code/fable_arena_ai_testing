'use client';

import { Segmented } from '@/components/ui/Segmented';
import {
  IconPause,
  IconPlay,
  IconStart,
  IconStepBack,
  IconStepForward,
} from '@/components/ui/Icons';
import { SPEEDS, speedLabel, type Speed } from '@/lib/playhead';
import { useArena } from './ArenaContext';

const KEY =
  'bg-slate-2 text-ink-primary border-control-edge shadow-etched hover-surface [--hover-bg:var(--slate-3)] grid size-9 shrink-0 place-items-center rounded-sm border transition-transform duration-[90ms] ease-[var(--ease-snap)] active:scale-[0.97] disabled:opacity-60 pointer-coarse:size-11';

const SPEED_OPTIONS = SPEEDS.map((speed) => ({
  value: speed,
  label: speedLabel(speed),
  ariaLabel: `${speed} times speed`,
}));

/**
 * The playhead deck, styled like an instrument rather than a media player: start, step back,
 * play/pause, step forward, the speed selector (4x is the default on every launch), and End.
 * Step buttons and the keyboard are the non-drag alternatives to scrubbing (WCAG 2.5.7).
 */
export function Transport() {
  const { state, actions } = useArena();
  const empty = state.steps.length === 0;
  return (
    <div
      role="group"
      aria-label="Playhead transport"
      className="bg-obsidian-1 flex h-11 shrink-0 items-center gap-1 px-3 py-1 md:h-11 pointer-coarse:h-14"
    >
      <button type="button" className={KEY} aria-label="Start" disabled={empty} onClick={actions.seekHome}>
        <IconStart />
      </button>
      <button type="button" className={KEY} aria-label="Step back" disabled={empty} onClick={() => actions.stepBy(-1)}>
        <IconStepBack />
      </button>
      <button
        type="button"
        className={KEY}
        aria-label={state.playing ? 'Pause' : 'Play'}
        aria-pressed={state.playing}
        disabled={empty}
        onClick={actions.toggle}
      >
        {state.playing ? <IconPause /> : <IconPlay />}
      </button>
      <button type="button" className={KEY} aria-label="Step forward" disabled={empty} onClick={() => actions.stepBy(1)}>
        <IconStepForward />
      </button>
      <span className="ml-1">
        <Segmented<Speed>
          label="Playhead speed"
          value={state.speed}
          options={SPEED_OPTIONS}
          onChange={actions.setSpeed}
        />
      </span>
      <button type="button" className={`${KEY} type-micro w-auto px-3`} disabled={empty} onClick={actions.seekEnd}>
        End
      </button>
      {state.atBufferEdge && (
        <span className="type-micro text-ink-tertiary ml-2 hidden truncate lg:inline">
          Waiting at the buffer edge
        </span>
      )}
    </div>
  );
}

/** A native range is the keyboard- and touch-friendly scrubber: arrow keys step, no drag needed. */
export function Scrubber() {
  const { state, actions } = useArena();
  const last = Math.max(0, state.steps.length - 1);
  const step = state.steps[state.stepIndex];
  const text = step ? `${step.scenarioId} · t${step.turn}` : 'No steps yet';
  return (
    <div className="flex h-7 items-center gap-3 px-3">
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
      <span className="type-micro text-ink-secondary shrink-0">{text}</span>
    </div>
  );
}
