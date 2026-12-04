import type { Scenario } from '@/lib/api-types';

export type Band = Scenario['band'];

/** Track order around the orbit, clockwise from the top. Matches the catalog's S01-S20 order. */
export const HERO_BANDS: readonly Band[] = ['budget_collisions', 'tool_failures', 'midflight_chaos', 'adversarial'];

/** The color family that owns each track. Values are token names; colors resolve from CSS. */
export const BAND_FAMILY: Readonly<Record<Band, 'rose' | 'amber' | 'indigo' | 'cyan'>> = {
  budget_collisions: 'rose',
  tool_failures: 'amber',
  midflight_chaos: 'indigo',
  adversarial: 'cyan',
};

export const BAND_LABEL: Readonly<Record<Band, string>> = {
  budget_collisions: 'Budget Collisions',
  tool_failures: 'Tool Outages',
  midflight_chaos: 'Mid-Flight Chaos',
  adversarial: 'Prompt Injection',
};

export type Vec3 = readonly [number, number, number];

export interface HeroNode {
  index: number;
  band: Band;
  /** Position of the node in its band, 0-based. */
  slot: number;
  scenario: Scenario;
  /** Rest position in the orbit's local frame. */
  position: Vec3;
  /** Sphere radius: larger when the scenario schedules more faults and injections. */
  radius: number;
  /** Phase offset for the float, so neighbours never bob in step. */
  phase: number;
}

export const ORBIT_RADIUS = 2.35;
/** Each band spans this many degrees between its first and last node; the rest is the gap. */
const BAND_SPAN_DEG = 64;
/** The orbit plane tips toward the camera so the ring reads as an ellipse around the core. */
export const ORBIT_TILT = 0.44;

const DEG = Math.PI / 180;

/** Angle of a slot on the orbit. Band b is centred on b * 90 degrees, starting at the top. */
export function slotAngle(bandIndex: number, slot: number, slots: number): number {
  const centre = -90 + bandIndex * 90;
  const t = slots <= 1 ? 0.5 : slot / (slots - 1);
  return (centre + (t - 0.5) * BAND_SPAN_DEG) * DEG;
}

/** A point on the orbit at `angle`, with a gentle vertical wave so the ring feels hand-placed. */
export function orbitPoint(angle: number, radius = ORBIT_RADIUS): Vec3 {
  return [radius * Math.cos(angle), 0.2 * Math.sin(angle * 2 + 0.6), radius * Math.sin(angle)];
}

/** One node per scenario, grouped by band in catalog order. Unknown bands are skipped. */
export function buildHeroNodes(scenarios: readonly Scenario[]): HeroNode[] {
  const nodes: HeroNode[] = [];
  HERO_BANDS.forEach((band, bandIndex) => {
    const inBand = scenarios.filter((s) => s.band === band);
    inBand.forEach((scenario, slot) => {
      const load = Math.min(3, scenario.faults.length + scenario.injections.length);
      nodes.push({
        index: nodes.length,
        band,
        slot,
        scenario,
        position: orbitPoint(slotAngle(bandIndex, slot, inBand.length)),
        radius: 0.2 + load * 0.026,
        phase: (bandIndex * 5 + slot) * 1.37,
      });
    });
  });
  return nodes;
}

/** Points along a band's arc, slightly past its first and last node, for the glowing filament. */
export function bandArc(bandIndex: number, slots: number, samples = 24): Vec3[] {
  const first = slotAngle(bandIndex, 0, slots) - 6 * DEG;
  const last = slotAngle(bandIndex, Math.max(0, slots - 1), slots) + 6 * DEG;
  return Array.from({ length: samples }, (_, i) => orbitPoint(first + ((last - first) * i) / (samples - 1)));
}

/**
 * The orbit as the SVG fallback draws it: the same tilt, then a gentle perspective. Returns view
 * box coordinates and a depth in 0..1 (0 is the far side), so circles can be sized and sorted.
 */
export function projectToView(p: Vec3, width: number, height: number): { x: number; y: number; depth: number; scale: number } {
  const [x, y, z] = p;
  const cos = Math.cos(ORBIT_TILT);
  const sin = Math.sin(ORBIT_TILT);
  const ty = y * cos - z * sin;
  const tz = y * sin + z * cos;
  const camera = 7.4;
  const scale = camera / (camera - tz);
  const unit = Math.min(width, height) / 6.2;
  return {
    x: width / 2 + x * unit * scale,
    y: height / 2 - ty * unit * scale,
    depth: (tz + ORBIT_RADIUS) / (2 * ORBIT_RADIUS),
    scale,
  };
}
