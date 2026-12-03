import type { Scenario } from '@/lib/api-types';
import type { ScenarioStrain } from '@/lib/strain';

type Band = Scenario['band'];

export const BANDS: readonly Band[] = [
  'budget_collisions',
  'tool_failures',
  'midflight_chaos',
  'adversarial',
];

const COLS = 5;
const X0 = 28;
const Y0 = 26;
const DX = 52;
const DY = 36;

interface LatticeNode {
  id: string;
  row: number;
  col: number;
  x: number;
  y: number;
}

/**
 * Rest pose: each node is displaced from its grid slot in proportion to its scheduled faults and
 * injections, so the suite's stress profile is visible before any run. A pose, not a loop.
 */
export function latticeNodes(scenarios: readonly Scenario[] | null): LatticeNode[] {
  return BANDS.flatMap((band, row) => {
    const inBand = (scenarios ?? []).filter((s) => s.band === band).slice(0, COLS);
    return Array.from({ length: COLS }, (_, col) => {
      const scenario = inBand[col];
      const stress = scenario ? scenario.faults.length + scenario.injections.length : 0;
      return {
        id: scenario?.scenario_id ?? `${band}-${col}`,
        row,
        col,
        x: X0 + col * DX + stress * 2,
        y: Y0 + row * DY + stress * 3,
      };
    });
  });
}

/** 4 rows x 5 columns: 16 horizontal + 15 vertical = 31 struts. */
export function latticeStruts(nodes: readonly LatticeNode[]): [LatticeNode, LatticeNode][] {
  const at = (row: number, col: number) => nodes[row * COLS + col]!;
  const out: [LatticeNode, LatticeNode][] = [];
  for (let row = 0; row < BANDS.length; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      if (col < COLS - 1) out.push([at(row, col), at(row, col + 1)]);
      if (row < BANDS.length - 1) out.push([at(row, col), at(row + 1, col)]);
    }
  }
  return out;
}

const NODE_FILL: Record<string, string> = {
  success: 'fill-recovery-emerald',
  failure: 'fill-fault-crimson',
  breach: 'fill-fault-crimson',
};

interface PosterProps {
  scenarios: readonly Scenario[] | null;
  strain?: readonly ScenarioStrain[];
  /** `hidden` keeps the labels as text for assistive tech even when the SVG is decorative. */
  className?: string;
}

/**
 * The poster fallback of the stress lattice: a static SVG of the same 4 x 5 model in the same data
 * state. It is what renders under prefers-reduced-motion, with WebGL unavailable, and until the
 * WebGL lattice (Prompt 5C) mounts in the same slot.
 */
export function LatticePoster({ scenarios, strain, className }: PosterProps) {
  const nodes = latticeNodes(scenarios);
  const struts = latticeStruts(nodes);
  const strainById = new Map((strain ?? []).map((s) => [s.scenarioId, s]));
  return (
    <svg
      viewBox="0 0 400 168"
      role="presentation"
      aria-hidden="true"
      className={className}
      preserveAspectRatio="xMidYMid meet"
    >
      {struts.map(([a, b]) => (
        <line
          key={`${a.id}-${b.id}`}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          className="stroke-hairline-strong"
          strokeWidth="1"
        />
      ))}
      {nodes.map((node) => {
        const s = strainById.get(node.id);
        const fill = s?.outcome ? NODE_FILL[s.outcome] : s && s.faults > 0 ? 'fill-fault-amber' : 'fill-ink-primary';
        return (
          <circle
            key={node.id}
            cx={node.x}
            cy={node.y}
            r="4.5"
            className={fill}
            opacity={s?.outcome || (s && s.faults > 0) ? 1 : 0.4}
          />
        );
      })}
      {BANDS.map((band, row) => (
        <text
          key={band}
          x={X0 + (COLS - 1) * DX + 32}
          y={Y0 + row * DY + 4}
          className="fill-ink-tertiary type-micro"
        >
          {band}
        </text>
      ))}
    </svg>
  );
}

/**
 * The slot Prompt 5C's WebGL Stress Lattice mounts into. It is a sized, named region that owns its
 * own aspect, so swapping the poster for a canvas moves nothing around it.
 */
export function StressLatticeSlot({ scenarios, strain, className = '' }: PosterProps) {
  return (
    <div
      data-slot="stress-lattice"
      className={`border-hairline bg-obsidian-0 relative flex min-h-[220px] items-center justify-center overflow-hidden border ${className}`}
    >
      <LatticePoster scenarios={scenarios} strain={strain} className="h-full w-full max-w-[640px] p-4" />
    </div>
  );
}
