import { memo, useMemo } from 'react';
import {
  BAND_FAMILY,
  BAND_LABEL,
  HERO_BANDS,
  bandArc,
  orbitPoint,
  projectToView,
  type Band,
  type HeroNode,
} from './arenaHeroModel';

const W = 520;
const H = 440;
const R2 = (n: number) => Math.round(n * 10) / 10;

interface FallbackProps {
  nodes: readonly HeroNode[];
  focusBand: Band | null;
  hovered: number | null;
  onHover: (index: number | null) => void;
  className?: string;
}

/**
 * The sculpture's static twin for reduced motion, save-data and clients without WebGL: the same
 * orbit, tilt and track colors drawn as SVG, with depth carried by size and draw order. Spheres
 * are radial gradients over the token colors, so it stays on palette with no raster assets.
 */
export const ArenaHeroFallback = memo(function ArenaHeroFallback({
  nodes,
  focusBand,
  hovered,
  onHover,
  className = '',
}: FallbackProps) {
  const orbit = useMemo(() => {
    const points = Array.from({ length: 97 }, (_, i) => projectToView(orbitPoint((i / 96) * Math.PI * 2), W, H));
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${R2(p.x)} ${R2(p.y)}`).join(' ') + 'Z';
  }, []);
  const arcs = useMemo(
    () =>
      HERO_BANDS.flatMap((band, bandIndex) => {
        const slots = nodes.filter((n) => n.band === band).length;
        if (slots === 0) return [];
        const d = bandArc(bandIndex, slots, 32)
          .map((p, i) => {
            const v = projectToView(p, W, H);
            return `${i === 0 ? 'M' : 'L'}${R2(v.x)} ${R2(v.y)}`;
          })
          .join(' ');
        return [{ band, d }];
      }),
    [nodes],
  );
  const placed = useMemo(
    () =>
      nodes
        .map((node) => ({ node, view: projectToView(node.position, W, H) }))
        .sort((a, b) => a.view.depth - b.view.depth),
    [nodes],
  );
  const centre = projectToView([0, 0, 0], W, H);
  const unit = Math.min(W, H) / 6.2;
  const behind = placed.filter((p) => p.view.depth < 0.5);
  const front = placed.filter((p) => p.view.depth >= 0.5);

  const sphere = ({ node, view }: (typeof placed)[number]) => {
    const family = BAND_FAMILY[node.band];
    const dim = focusBand !== null && focusBand !== node.band;
    const r = node.radius * unit * view.scale * (hovered === node.index ? 1.25 : 1);
    return (
      <g
        key={node.scenario.scenario_id}
        onPointerEnter={() => onHover(node.index)}
        onPointerLeave={() => onHover(null)}
        style={{ opacity: dim ? 0.3 : 1, transition: 'opacity 180ms var(--ease-snap)' }}
      >
        <title>{`${node.scenario.scenario_id} · ${node.scenario.title} (${BAND_LABEL[node.band]})`}</title>
        <ellipse cx={R2(view.x)} cy={R2(view.y + r * 1.15)} rx={R2(r * 0.9)} ry={R2(r * 0.22)} className="fill-ink-primary" opacity="0.06" />
        <circle cx={R2(view.x)} cy={R2(view.y)} r={R2(r)} fill={`url(#hero-${family})`} />
        <circle cx={R2(view.x - r * 0.32)} cy={R2(view.y - r * 0.36)} r={R2(r * 0.28)} className="fill-surface" opacity="0.75" />
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Twenty scenarios in four color-coded tracks orbiting the agent under test" className={className}>
      <defs>
        {(['rose', 'amber', 'indigo', 'cyan'] as const).map((family) => (
          <radialGradient key={family} id={`hero-${family}`} cx="0.36" cy="0.32" r="0.75">
            <stop offset="0" style={{ stopColor: 'var(--surface)' }} />
            <stop offset="0.28" style={{ stopColor: `var(--${family})`, stopOpacity: 0.75 }} />
            <stop offset="0.78" style={{ stopColor: `var(--${family})` }} />
            <stop offset="1" style={{ stopColor: `var(--${family}-ink)` }} />
          </radialGradient>
        ))}
        <radialGradient id="hero-core" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" style={{ stopColor: 'var(--surface)' }} />
          <stop offset="0.55" style={{ stopColor: 'var(--indigo-tint)' }} />
          <stop offset="1" style={{ stopColor: 'var(--indigo)', stopOpacity: 0.55 }} />
        </radialGradient>
        <radialGradient id="hero-heart" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" style={{ stopColor: 'var(--indigo)' }} />
          <stop offset="1" style={{ stopColor: 'var(--indigo-ink)' }} />
        </radialGradient>
      </defs>
      <path d={orbit} fill="none" className="stroke-ink-primary" strokeOpacity="0.14" strokeWidth="1" />
      {nodes.map((node) => {
        const v = projectToView(node.position, W, H);
        return (
          <line
            key={node.scenario.scenario_id}
            x1={R2(centre.x)}
            y1={R2(centre.y)}
            x2={R2(v.x)}
            y2={R2(v.y)}
            className="stroke-indigo"
            strokeOpacity="0.14"
          />
        );
      })}
      {arcs.map(({ band, d }) => (
        <g key={band} style={{ opacity: focusBand !== null && focusBand !== band ? 0.25 : 1 }}>
          <path d={d} fill="none" style={{ stroke: `var(--${BAND_FAMILY[band]})` }} strokeOpacity="0.22" strokeWidth="9" strokeLinecap="round" />
          <path d={d} fill="none" style={{ stroke: `var(--${BAND_FAMILY[band]})` }} strokeWidth="2.25" strokeLinecap="round" />
        </g>
      ))}
      {behind.map(sphere)}
      <circle cx={R2(centre.x)} cy={R2(centre.y)} r={R2(0.72 * unit)} fill="url(#hero-core)" />
      <circle cx={R2(centre.x)} cy={R2(centre.y)} r={R2(0.34 * unit)} fill="url(#hero-heart)" />
      <circle cx={R2(centre.x - 0.22 * unit)} cy={R2(centre.y - 0.26 * unit)} r={R2(0.14 * unit)} className="fill-surface" opacity="0.8" />
      {front.map(sphere)}
    </svg>
  );
});
