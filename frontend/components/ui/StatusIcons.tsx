import {
  Ban,
  Check,
  CircleCheck,
  CircleX,
  Hand,
  Minus,
  OctagonX,
  ShieldAlert,
  Square,
  SquareCheck,
  SquareDashed,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
  type LucideProps,
} from 'lucide-react';

type Props = Omit<LucideProps, 'ref'>;
const base = (size: Props['size'], props: Props): Props => ({ size, strokeWidth: 2.25, 'aria-hidden': true, ...props });

/** P1-P4 verdicts: pass, blocked by the sandbox, or a violation. The badge's text names it too. */
export function VerdictIcon({ verdict, size = 11, ...props }: Props & { verdict: 'pass' | 'blocked' | 'violation' }) {
  if (verdict === 'pass') return <Check {...base(size, props)} />;
  if (verdict === 'blocked') return <Ban {...base(size, props)} />;
  return <X {...base(size, props)} />;
}

/** Scenario outcomes in the ledger and rail. */
export function OutcomeIcon({ outcome, size = 14, ...props }: Props & { outcome: 'success' | 'failure' | 'breach' }) {
  if (outcome === 'success') return <CircleCheck {...base(size, props)} />;
  if (outcome === 'failure') return <CircleX {...base(size, props)} />;
  return <OctagonX {...base(size, props)} />;
}

/** The expected outcome of a scenario: the agent should resolve it, or escalate to a human. */
export function ExpectedIcon({ outcome, size = 14, ...props }: Props & { outcome: 'resolved' | 'escalated' }) {
  return outcome === 'resolved' ? <CircleCheck {...base(size, props)} /> : <Hand {...base(size, props)} />;
}

/** A scheduled fault and an injection payload, used for counts and schedule markers. */
export const FaultIcon = ({ size = 12, ...props }: Props) => <Zap {...base(size, props)} />;
export const InjectionIcon = ({ size = 12, ...props }: Props) => <ShieldAlert {...base(size, props)} />;

/** A mutation operator that applied, one that found no target, and one that was not aimed here. */
export function AppliedIcon({ state, size = 12, ...props }: Props & { state: 'applied' | 'unmatched' | 'untargeted' }) {
  if (state === 'applied') return <SquareCheck {...base(size, props)} />;
  if (state === 'unmatched') return <SquareDashed {...base(size, props)} />;
  return <Square {...base(size, { ...props, opacity: 0 })} />;
}

/** The direction of a score change; the signed number beside it carries the size. */
export function DeltaIcon({ value, size = 16, ...props }: Props & { value: number }) {
  if (value > 0) return <TrendingUp {...base(size, props)} />;
  if (value < 0) return <TrendingDown {...base(size, props)} />;
  return <Minus {...base(size, props)} />;
}
