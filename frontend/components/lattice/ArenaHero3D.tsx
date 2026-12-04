'use client';

import { AnimatePresence, m } from 'motion/react';
import { ShieldAlert, Zap } from 'lucide-react';
import dynamic from 'next/dynamic';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Scenario } from '@/lib/api-types';
import { ArenaHeroFallback } from './ArenaHeroFallback';
import { BAND_LABEL, buildHeroNodes, type Band } from './arenaHeroModel';
import type { HeroPalette } from './ArenaHeroScene';

/** three and R3F load only on clients that will draw the canvas. */
const ArenaHeroScene = dynamic(() => import('./ArenaHeroScene'), { ssr: false, loading: () => null });

type Mode = 'server' | 'fallback' | 'webgl';

const REDUCED = '(prefers-reduced-motion: reduce)';
/** How long a track stays focused after the pointer leaves its sphere, in case it lands on a neighbour. */
const FOCUS_GRACE_MS = 140;

let webgl: boolean | undefined;
/** Probed once per page; the probe context is released straight away. */
function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      webgl = gl !== null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

const saveData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

function mode(): Mode {
  if (window.matchMedia(REDUCED).matches || saveData() || !hasWebGL()) return 'fallback';
  return 'webgl';
}

function subscribe(notify: () => void): () => void {
  const query = window.matchMedia(REDUCED);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

/** The server renders the SVG twin; the canvas mounts after hydration where it may draw. */
function useHeroMode(): Mode {
  return useSyncExternalStore(subscribe, mode, () => 'server');
}

class CanvasBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const PALETTE_TOKENS = ['rose', 'amber', 'indigo', 'cyan', 'emerald', 'surface', 'line', 'ink-primary'] as const;

function readPalette(): HeroPalette {
  const style = getComputedStyle(document.documentElement);
  const get = (name: (typeof PALETTE_TOKENS)[number]) => style.getPropertyValue(`--${name}`).trim();
  return {
    rose: get('rose'),
    amber: get('amber'),
    indigo: get('indigo'),
    cyan: get('cyan'),
    emerald: get('emerald'),
    surface: get('surface'),
    line: get('line'),
    ink: get('ink-primary'),
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const DOT: Readonly<Record<Band, string>> = {
  budget_collisions: 'bg-rose',
  tool_failures: 'bg-amber',
  midflight_chaos: 'bg-indigo',
  adversarial: 'bg-cyan',
};
const BAND_INK: Readonly<Record<Band, string>> = {
  budget_collisions: 'text-rose-ink',
  tool_failures: 'text-amber-ink',
  midflight_chaos: 'text-indigo-ink',
  adversarial: 'text-cyan-ink',
};

function Tooltip({ scenario, anchored }: { scenario: Scenario; anchored: boolean }) {
  return (
    <div
      data-testid="hero-tooltip"
      className={`card !shadow-raised w-[min(300px,70vw)] p-3.5 ${
        anchored ? '-translate-x-1/2 -translate-y-[calc(100%+22px)]' : ''
      }`}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`size-2 rounded-full ${DOT[scenario.band]}`} />
        <span className={`text-[12px] font-semibold ${BAND_INK[scenario.band]}`}>{BAND_LABEL[scenario.band]}</span>
        <span className="type-micro text-ink-tertiary ml-auto">{scenario.scenario_id}</span>
      </div>
      <p className="text-ink-primary mt-1.5 text-[14px] leading-5 font-semibold tracking-[-0.01em]">{scenario.title}</p>
      <p className="text-ink-secondary mt-2 flex items-center gap-3 text-[12px]">
        <span className="inline-flex items-center gap-1">
          <Zap size={13} aria-hidden="true" />
          {plural(scenario.faults.length, 'fault')}
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldAlert size={13} aria-hidden="true" />
          {plural(scenario.injections.length, 'injection')}
        </span>
      </p>
    </div>
  );
}

export interface ArenaHero3DProps {
  /** `GET /api/scenarios`, or null while it loads: the orbit and core render, the spheres wait. */
  scenarios: readonly Scenario[] | null;
  /** A track highlighted from outside (the track cards); the others dim. */
  focusBand: Band | null;
  /** Hovering a sphere focuses its track, so the cards can answer back. */
  onFocusBand: (band: Band | null) => void;
  className?: string;
}

/**
 * The landing's interactive arena sculpture: 20 studio-lit glass spheres, one per real scenario
 * from `/api/scenarios`, orbiting the agent core in four color-coded tracks. Hovering (or tapping)
 * a sphere shows its scenario. Reduced motion, save-data and clients without WebGL get the SVG
 * twin; the canvas stops drawing while the hero is off screen and frees its GPU resources on
 * unmount.
 */
export function ArenaHero3D({ scenarios, focusBand, onFocusBand, className = '' }: ArenaHero3DProps) {
  const heroMode = useHeroMode();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [active, setActive] = useState(true);
  const [palette, setPalette] = useState<HeroPalette | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const nodes = useMemo(() => (scenarios ? buildHeroNodes(scenarios) : []), [scenarios]);
  const webglOn = heroMode === 'webgl' && !failed && palette !== null;

  useEffect(() => {
    if (heroMode === 'webgl') setPalette(readPalette());
  }, [heroMode]);

  // Pause the frame loop off screen; track the pointer across the whole hero for the tilt.
  useEffect(() => {
    const el = root.current;
    if (!el || heroMode !== 'webgl') return;
    const observer = new IntersectionObserver(([entry]) => setActive(entry?.isIntersecting ?? true), { rootMargin: '80px' });
    observer.observe(el);
    const region = el.closest('section') ?? el;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const rect = region.getBoundingClientRect();
      pointerRef.current.x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      pointerRef.current.y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    };
    const onLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };
    region.addEventListener('pointermove', onMove as EventListener, { passive: true });
    region.addEventListener('pointerleave', onLeave);
    return () => {
      observer.disconnect();
      region.removeEventListener('pointermove', onMove as EventListener);
      region.removeEventListener('pointerleave', onLeave);
    };
  }, [heroMode]);

  // Hover reaches the tooltip at once. The track focus is cleared only after a short grace period,
  // so sweeping across neighbouring spheres of one track does not flash the dimming off and on (and
  // does not re-render the landing for every gap between two spheres).
  const clearFocus = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (clearFocus.current && clearTimeout(clearFocus.current)), []);
  const onHover = useCallback(
    (index: number | null) => {
      setHovered(index);
      if (clearFocus.current) clearTimeout(clearFocus.current);
      clearFocus.current = null;
      const band = index === null ? null : (nodes[index]?.band ?? null);
      if (band !== null) onFocusBand(band);
      else clearFocus.current = setTimeout(() => onFocusBand(null), FOCUS_GRACE_MS);
    },
    [nodes, onFocusBand],
  );
  const onReady = useCallback(() => setReady(true), []);
  const onLost = useCallback(() => setFailed(true), []);
  const hoveredScenario = hovered === null ? null : (nodes[hovered]?.scenario ?? null);

  return (
    <div
      ref={root}
      data-hero-mode={webglOn ? 'webgl' : 'fallback'}
      data-hero-ready={webglOn && ready ? 'true' : 'false'}
      data-hero-active={active ? 'true' : 'false'}
      className={`relative isolate ${className}`}
    >
      {/* A soft contact shadow under the orbit, so the sculpture sits on the canvas. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-[14%] bottom-[6%] -z-10 h-[16%] rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--ink-primary)_12%,transparent),transparent)]"
      />
      <AnimatePresence initial={false}>
        {!(webglOn && ready) && (
          <m.div
            key="fallback"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.4 } }}
            className="absolute inset-0 grid place-items-center"
          >
            <ArenaHeroFallback
              nodes={nodes}
              focusBand={focusBand}
              hovered={hovered}
              onHover={onHover}
              className="h-full max-h-full w-full max-w-full"
            />
          </m.div>
        )}
      </AnimatePresence>
      {webglOn && (
        <m.div
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          aria-hidden="true"
        >
          <CanvasBoundary onError={onLost}>
            <ArenaHeroScene
              nodes={nodes}
              palette={palette}
              focusBand={focusBand}
              hovered={hovered}
              onHover={onHover}
              tooltipRef={tooltipRef}
              pointerRef={pointerRef}
              active={active}
              onReady={onReady}
              onLost={onLost}
            />
          </CanvasBoundary>
        </m.div>
      )}
      {webglOn && (
        <div ref={tooltipRef} className="pointer-events-none absolute top-0 left-0 z-10 will-change-transform">
          <AnimatePresence>
            {hoveredScenario && (
              <m.div
                key={hoveredScenario.scenario_id}
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              >
                <Tooltip scenario={hoveredScenario} anchored />
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}
      {!webglOn && hoveredScenario && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center">
          <Tooltip scenario={hoveredScenario} anchored={false} />
        </div>
      )}
    </div>
  );
}
