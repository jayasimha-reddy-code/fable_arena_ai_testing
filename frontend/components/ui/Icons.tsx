import type { SVGProps } from 'react';

type MarkProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

/**
 * The FABLE emblem: an ink tile holding the agent core inside an orbit, with one dot per disaster
 * track (rose budget, amber outages, indigo mid-flight chaos, cyan injection). It is the same
 * composition as the landing sculpture, drawn at 24px. Every other icon comes from lucide-react.
 */
export function FableEmblem({ size = 24, ...props }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" {...props}>
      <rect width="24" height="24" rx="7" className="fill-ink-primary" />
      <circle cx="12" cy="12" r="6.25" fill="none" className="stroke-surface" strokeOpacity="0.35" strokeWidth="1.25" />
      <circle cx="12" cy="12" r="2.4" className="fill-surface" />
      <circle cx="12" cy="5.75" r="1.7" className="fill-rose" />
      <circle cx="18.25" cy="12" r="1.7" className="fill-amber" />
      <circle cx="12" cy="18.25" r="1.7" className="fill-indigo" />
      <circle cx="5.75" cy="12" r="1.7" className="fill-cyan" />
    </svg>
  );
}

/** The playhead knob on the turn track: a white disc on an indigo ring, readable on any lane. */
export function PlayheadKnob({ size = 16, ...props }: MarkProps) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" focusable="false" {...props}>
      <circle cx="8" cy="8" r="7" className="fill-surface stroke-indigo" strokeWidth="2" />
      <circle cx="8" cy="8" r="2.5" className="fill-indigo" />
    </svg>
  );
}
