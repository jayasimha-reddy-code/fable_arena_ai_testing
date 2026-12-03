'use client';

import { m } from 'motion/react';
import { useId, useRef, type KeyboardEvent } from 'react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  /** Accessible name when the visible label is a glyph or abbreviation. */
  ariaLabel?: string;
  disabled?: boolean;
}

interface SegmentedProps<T extends string | number> {
  /** Accessible name of the group. */
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
}

/** `spring-layout` from design.json: the shared indicator settles in about 180ms. */
const SPRING_LAYOUT = { type: 'spring', stiffness: 520, damping: 44, mass: 1 } as const;

/**
 * A radio group styled as a 32px segmented control. Arrow keys move the selection; the selected
 * option's indicator slides under it through a shared `layoutId`. On coarse pointers the options
 * are 44px squares or wider, and the track edge becomes an inset outline so the group stays 44px.
 */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<T>) {
  const id = useId();
  const refs = useRef(new Map<T, HTMLButtonElement>());

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const enabled = options.filter((o) => !o.disabled);
    const index = enabled.findIndex((o) => o.value === value);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    if (!next) return;
    onChange(next.value);
    refs.current.get(next.value)?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="bg-obsidian-0 border-control-edge inline-flex h-8 shrink-0 items-center gap-0.5 rounded-sm border p-0.5 pointer-coarse:h-11 pointer-coarse:gap-0 pointer-coarse:border-0 pointer-coarse:p-0 pointer-coarse:outline pointer-coarse:outline-1 pointer-coarse:-outline-offset-1 pointer-coarse:outline-control-edge"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              if (node) refs.current.set(option.value, node);
              else refs.current.delete(option.value);
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.ariaLabel}
            tabIndex={selected ? 0 : -1}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={`type-caption relative h-7 rounded-xs px-2.5 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:min-w-11 ${
              selected ? 'text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            {selected && (
              <m.span
                layoutId={`segmented-${id}`}
                transition={SPRING_LAYOUT}
                className="bg-slate-3 absolute inset-0 rounded-xs"
                aria-hidden="true"
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
