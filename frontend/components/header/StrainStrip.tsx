import type { ScenarioStrain } from '@/lib/strain';

const TICKS = 20;
const TICK_W = 3;
const GAP = 1;
const HEIGHT = 20;

function fillFor(s: ScenarioStrain | undefined): string {
  if (!s) return 'fill-ink-tertiary';
  if (s.outcome === 'success') return 'fill-recovery-emerald';
  if (s.outcome === 'failure' || s.outcome === 'breach') return 'fill-fault-crimson';
  if (s.faults > 0 || s.blocked > 0 || s.violations > 0) return 'fill-fault-amber';
  return 'fill-ink-tertiary';
}

/**
 * The docked header's 20-tick strain strip, the SVG twin of the WebGL lattice: both read the same
 * selector of lattice state at the playhead. Height carries strain, a notch carries a baseline-only
 * failure, and the label spells out the counts so colour is never the only signal.
 */
export function StrainStrip({ strain }: { strain: readonly ScenarioStrain[] }) {
  const failed = strain.filter((s) => s.outcome === 'failure' || s.outcome === 'breach').length;
  const succeeded = strain.filter((s) => s.outcome === 'success').length;
  const struck = strain.filter((s) => s.faults + s.blocked + s.violations > 0).length;
  const label = `Strain per scenario at the playhead: ${struck} struck, ${succeeded} succeeded, ${failed} failed`;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${TICKS * (TICK_W + GAP)} ${HEIGHT}`}
      width={TICKS * (TICK_W + GAP)}
      height={HEIGHT}
      className="shrink-0"
    >
      <title>{label}</title>
      {Array.from({ length: TICKS }, (_, i) => {
        const s = strain[i];
        const level = s ? Math.min(3, s.faults + s.blocked + s.violations * 2) : 0;
        const h = 8 + level * 4;
        const x = i * (TICK_W + GAP);
        return (
          <g key={s?.scenarioId ?? i}>
            <rect
              x={x}
              y={HEIGHT - h}
              width={TICK_W}
              height={h}
              className={fillFor(s)}
              opacity={s?.outcome || level > 0 ? 1 : 0.5}
            />
            {s?.baselineOnlyFailed && (
              <rect x={x} y={HEIGHT - h} width={TICK_W} height="2" className="fill-fault-crimson" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
