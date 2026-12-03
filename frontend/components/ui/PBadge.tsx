import { VERDICT_GLYPH } from '@/lib/ledger';

type Verdict = keyof typeof VERDICT_GLYPH;

const TONE: Record<Verdict, string> = {
  pass: 'bg-slate-2 text-ink-tertiary',
  blocked: 'bg-amber-wash text-fault-amber',
  violation: 'bg-crimson-wash text-fault-crimson-ink',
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
        className="type-micro border-hairline-strong text-ink-secondary inline-block h-4 rounded-xs border px-1 leading-[14px]"
        aria-label={`${property} anchor`}
      >
        {property}
      </span>
    );
  }
  return (
    <span
      aria-label={`${property} ${verdict}${attempted ? ', attempted by the agent' : ''}`}
      className={`type-micro inline-block h-4 rounded-xs px-1 ${TONE[verdict]} ${
        attempted ? 'outline outline-1 -outline-offset-1' : ''
      }`}
    >
      {property}
      {VERDICT_GLYPH[verdict]}
    </span>
  );
}
