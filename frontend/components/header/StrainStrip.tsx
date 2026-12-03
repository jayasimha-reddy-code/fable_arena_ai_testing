import { COLS, type LatticeState, type LatticeTone } from '@/components/lattice/latticeModel';

const TICK_W = 3;
const GAP = 1;
/** A wider gap between bands, so the strip reads as the lattice's four rows of five. */
const BAND_GAP = 4;
const HEIGHT = 20;
const BAND_W = COLS * (TICK_W + GAP) - GAP;
const WIDTH = 4 * BAND_W + 3 * BAND_GAP;

const FILL: Record<LatticeTone, string> = {
  rest: 'fill-ink-primary',
  amber: 'fill-fault-amber',
  crimson: 'fill-fault-crimson',
  emerald: 'fill-recovery-emerald',
};

/**
 * The docked header's 20-tick strain strip: the SVG twin of the WebGL lattice, reading the same
 * selector at the playhead, in the same band-by-band order. Height carries strain, a crimson cap
 * carries a baseline-only failure, and the label spells out the counts so color is never the only
 * signal.
 */
export function StrainStrip({ state }: { state: LatticeState }) {
  const label = `Strain per scenario at the playhead: ${state.struck} struck, ${state.succeeded} succeeded, ${state.failed} failed`;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} className="shrink-0">
      <title>{label}</title>
      {state.nodes.map((node) => {
        const row = Math.floor(node.index / COLS);
        const col = node.index % COLS;
        const h = 8 + node.level * 4;
        const x = row * (BAND_W + BAND_GAP) + col * (TICK_W + GAP);
        return (
          <g key={node.index}>
            <rect
              x={x}
              y={HEIGHT - h}
              width={TICK_W}
              height={h}
              className={FILL[node.tone]}
              opacity={node.tone === 'rest' ? 0.4 : 1}
            />
            {node.notch && <rect x={x} y={HEIGHT - h} width={TICK_W} height="2" className="fill-fault-crimson" />}
          </g>
        );
      })}
    </svg>
  );
}
