import type { Variant } from '@/lib/map-model';
import { AGENT_NAME, AGENT_SHORT } from '@/lib/story-model';

const TONE: Readonly<Record<Variant, string>> = {
  baseline: 'bg-rose-tint text-rose-ink',
  hardened: 'bg-emerald-tint text-emerald-ink',
};

/** Baseline is a dashed ring, hardened a solid dot, so the shape says which agent even without color. */
export function AgentMark({ variant, size = 10 }: { variant: Variant; size?: number }) {
  const r = size / 2 - 1.5;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      {variant === 'baseline' ? (
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--rose)" strokeWidth="1.6" strokeDasharray="2.2 1.6" />
      ) : (
        <circle cx={size / 2} cy={size / 2} r={r + 0.5} fill="var(--emerald)" />
      )}
    </svg>
  );
}

interface AgentBadgeProps {
  variant: Variant;
  /** `tag` is the compact v1 / v2 pill; `short` adds "Naive v1"; `full` reads "Naive Agent v1". */
  size?: 'tag' | 'short' | 'full';
  className?: string;
}

/** The agent's color pill: coral for the Naive agent (v1), emerald for the Hardened agent (v2). */
export function AgentBadge({ variant, size = 'short', className = '' }: AgentBadgeProps) {
  const tag = variant === 'baseline' ? 'v1' : 'v2';
  const text = size === 'tag' ? tag : size === 'short' ? AGENT_SHORT[variant] : AGENT_NAME[variant];
  return (
    <span
      className={`type-label inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2 whitespace-nowrap ${TONE[variant]} ${className}`}
      aria-label={size === 'tag' ? AGENT_NAME[variant] : undefined}
    >
      <AgentMark variant={variant} />
      <span className={size === 'tag' ? 'font-mono' : undefined}>{text}</span>
    </span>
  );
}
