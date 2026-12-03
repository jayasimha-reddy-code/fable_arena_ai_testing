import { useId } from 'react';
import {
  NODE_RADIUS,
  STRUTS,
  VIEW,
  addVec,
  projectAtRest,
  type LatticeGrid,
  type LatticeState,
  type LatticeTone,
} from './latticeModel';

/** Four decimals keep the server and client markup identical and the attributes short. */
const f = (n: number): number => Math.round(n * 1e4) / 1e4;

const R = NODE_RADIUS;
/** The quadrant mark's proportions: ring from 0.81R to R, quadrants out to 0.905R. */
const RING_R = f(R * 0.905);
const RING_W = f(R * 0.19);
const QUADS = `M0 0V${-RING_R}A${RING_R} ${RING_R} 0 0 0 ${-RING_R} 0ZM0 0H${RING_R}A${RING_R} ${RING_R} 0 0 1 0 ${RING_R}Z`;
/** The notch: the cap of the disc above 0.55R, in fault-crimson. */
const NOTCH_HALF = f(R * Math.sqrt(1 - 0.55 * 0.55));
const NOTCH = `M${-NOTCH_HALF} ${f(-R * 0.55)}A${f(R)} ${f(R)} 0 0 1 ${NOTCH_HALF} ${f(-R * 0.55)}Z`;

const TONE: Record<LatticeTone, { fill: string; stroke: string }> = {
  rest: { fill: 'fill-ink-primary', stroke: 'stroke-ink-primary' },
  amber: { fill: 'fill-fault-amber', stroke: 'stroke-fault-amber' },
  crimson: { fill: 'fill-fault-crimson', stroke: 'stroke-fault-crimson' },
  emerald: { fill: 'fill-recovery-emerald', stroke: 'stroke-recovery-emerald' },
};

interface PosterProps {
  grid: LatticeGrid;
  state: LatticeState;
  className?: string;
}

/**
 * The stress lattice as a static SVG: the same 4 x 5 nodes, 31 struts and data state as the WebGL
 * lattice, drawn with the canvas's own rest-camera projection and view box so the two are
 * interchangeable in place. It renders under reduced motion, in a hidden tab, without WebGL2, with
 * Save-Data, on coarse pointers at sm, and until the canvas has drawn its first frame.
 */
export function StressLatticePoster({ grid, state, className = '' }: PosterProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const points = grid.slots.map((slot, i) => {
    const [x, y] = projectAtRest(addVec(slot.base, state.nodes[i]?.offset ?? [0, 0, 0]));
    return [f(x), f(-y)] as const;
  });
  const kinked = (i: number) => state.nodes[i]?.kinked === true;

  return (
    <svg
      viewBox={`${VIEW.left} ${-VIEW.top} ${VIEW.width} ${VIEW.height}`}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      className={className}
    >
      <defs>
        {STRUTS.map(([a, b], k) => {
          if (!kinked(a) && !kinked(b)) return null;
          const [x1, y1] = points[a]!;
          const [x2, y2] = points[b]!;
          return (
            <linearGradient key={k} id={`${uid}-s${k}`} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
              <stop offset="0" style={{ stopColor: kinked(a) ? 'var(--fault-crimson)' : 'var(--hairline-strong)' }} />
              <stop offset="1" style={{ stopColor: kinked(b) ? 'var(--fault-crimson)' : 'var(--hairline-strong)' }} />
            </linearGradient>
          );
        })}
      </defs>
      <g fill="none" strokeWidth="1">
        {STRUTS.map(([a, b], k) => {
          const [x1, y1] = points[a]!;
          const [x2, y2] = points[b]!;
          const strained = kinked(a) || kinked(b);
          return (
            <line
              key={k}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              vectorEffect="non-scaling-stroke"
              stroke={strained ? `url(#${uid}-s${k})` : undefined}
              className={strained ? undefined : 'stroke-hairline-strong'}
            />
          );
        })}
      </g>
      {grid.slots.map((slot, i) => {
        const node = state.nodes[i];
        const tone = TONE[node?.tone ?? 'rest'];
        const [x, y] = points[i]!;
        return (
          <g key={slot.index} transform={`translate(${x} ${y})`}>
            <circle r={f(R)} className="fill-obsidian-0" />
            <g opacity={node?.tone === 'rest' || !node ? 0.4 : 1}>
              <circle r={RING_R} fill="none" strokeWidth={RING_W} className={tone.stroke} />
              <path d={QUADS} className={tone.fill} />
            </g>
            {node?.notch && <path d={NOTCH} className="fill-fault-crimson" />}
          </g>
        );
      })}
    </svg>
  );
}
