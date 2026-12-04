import { VerdictIcon } from './StatusIcons';

type Verdict = 'pass' | 'blocked' | 'violation';

const TONE: Record<Verdict, string> = {
  pass: 'bg-surface-sunken text-ink-tertiary',
  blocked: 'bg-amber-tint text-amber-ink',
  violation: 'bg-rose-tint text-rose-ink',
};

/**
 * A 16px P1-P4 badge. With a `verdict` it is a per-event result (`P3` plus a glyph, an outline
 * when the agent attempted it). Without one it is a scenario anchor in an outline, because an
 * anchor says what a scenario exercises, not what happened.
 */
export function PBadge({
  property,
  verdict,
  attempted = false,
}: {
  property: string;
  verdict?: Verdict;
  attempted?: boolean;
}) {
  if (!verdict) {
    return (
      <span
        className="type-micro border-line-strong text-ink-secondary inline-block h-4 rounded-full border px-1.5 leading-[14px]"
        aria-label={`${property} anchor`}
      >
        {property}
      </span>
    );
  }
  return (
    <span
      aria-label={`${property} ${verdict}${attempted ? ', attempted by the agent' : ''}`}
      className={`type-micro inline-flex h-4 items-center gap-0.5 rounded-full px-1.5 ${TONE[verdict]} ${
        attempted ? 'outline outline-1 -outline-offset-1' : ''
      }`}
    >
      {property}
      <VerdictIcon verdict={verdict} size={10} />
    </span>
  );
}
