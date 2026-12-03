'use client';

import { Canvas, addAfterEffect, useFrame, useThree, type RootState } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  LineSegments,
  Matrix4,
  SRGBColorSpace,
  ShaderMaterial,
  Vector3,
  type Camera,
} from 'three';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  CAMERA_DISTANCE,
  CAMERA_FOV_DEG,
  COLS,
  NODE_COUNT,
  NODE_RADIUS,
  STRUTS,
  VIEW,
  VIEW_CENTER,
  chipLabel,
  collectLatticeImpulses,
  isPlayheadTick,
  type ImpulseKind,
  type LatticeGrid,
  type LatticePlayhead,
  type LatticeState,
  type LatticeTone,
  type Vec3,
} from './latticeModel';
import {
  MAX_FRAME_DT,
  PULSE_KICK,
  PULSE_SPRING,
  STRAIN_SPRING,
  TILT_MAX_PITCH,
  TILT_MAX_YAW,
  TILT_SPRING,
  createBank,
  kick,
  setTarget,
  snap,
  stepBank,
} from './latticeSpring';

/*
 * The WebGL stress lattice (frontend/DESIGN.md "Stress lattice"). Exactly two draw calls: one
 * InstancedMesh of 20 quadrant-mark nodes and one LineSegments of 31 struts. Both vertex shaders
 * read the same `uLive` uniform, one vec4 per node (xyz displacement, w scale pulse), which the
 * CPU springs write once per frame. `frameloop="demand"`: a frame is requested only for a
 * playhead change, a pointer target, or while a spring is still moving.
 */

/** Fine hover pointers at md and lg: the only place pointer-driven motion is allowed. */
const CRAFT_QUERY = '(pointer: fine) and (hover: hover) and (min-width: 48rem)';

const DPR: [number, number] = [1, 1.5];
const GL = {
  antialias: true,
  alpha: false,
  depth: false,
  stencil: false,
  powerPreference: 'low-power',
  preserveDrawingBuffer: false,
} as const;
/** Rotation given, so the camera faces down -z at rest instead of looking at the origin. */
const CAMERA = {
  fov: CAMERA_FOV_DEG,
  near: 0.1,
  far: 40,
  position: [VIEW_CENTER[0], VIEW_CENTER[1], CAMERA_DISTANCE] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
};
const CANVAS_STYLE = { pointerEvents: 'none' } as const;

/** Data-event velocity kicks in lattice units per second. Peaks land near 0.12 units. */
const KICKS: Record<ImpulseKind, Vec3> = {
  fault: [0, -3.4, 2.4],
  kink: [3, -1.2, 0],
  recover: [0, 0.9, 0],
};
/** A pointer pulse lifts the node a little as it swells, so the struts flex with it. */
const PULSE_LIFT = 0.05;
/** Pointer reach around a node centre, in CSS pixels. */
const MIN_REACH = 14;

const NODE_VERTEX = /* glsl */ `
uniform vec4 uLive[NODES];
uniform float uRadius;
attribute float aNode;
attribute vec3 aTone;
attribute float aNotch;
varying vec2 vLocal;
varying vec3 vTone;
varying float vNotch;

void main() {
  vec4 live = uLive[int(aNode + 0.5)];
  vLocal = position.xy / uRadius;
  vTone = aTone;
  vNotch = aNotch;
  vec4 world = modelMatrix * instanceMatrix * vec4(position * (1.0 + live.w), 1.0);
  world.xyz += live.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/* The FABLE quadrant mark: a ring from 0.81 to 1, top-left and bottom-right quadrants filled, and
   an optional crimson cap above 0.55 for the baseline-only-failed notch. Edges are antialiased
   with screen-space derivatives. Colors arrive as sRGB and are written as is. */
const NODE_FRAGMENT = /* glsl */ `
uniform vec3 uBg;
uniform vec3 uNotch;
varying vec2 vLocal;
varying vec3 vTone;
varying float vNotch;

void main() {
  float r = length(vLocal);
  float aa = max(fwidth(r), 1e-4);
  float alpha = 1.0 - smoothstep(1.0 - aa, 1.0, r);
  if (alpha <= 0.0) discard;
  float ring = smoothstep(0.81 - aa, 0.81 + aa, r);
  vec2 w = max(fwidth(vLocal), vec2(1e-4));
  vec2 s = smoothstep(-w, w, vLocal);
  float quad = s.x * (1.0 - s.y) + (1.0 - s.x) * s.y;
  vec3 color = mix(uBg, vTone, max(ring, quad));
  float cap = vNotch * smoothstep(0.55 - aa, 0.55 + aa, vLocal.y);
  gl_FragColor = vec4(mix(color, uNotch, cap), alpha);
}
`;

const STRUT_VERTEX = /* glsl */ `
uniform vec4 uLive[NODES];
attribute float aNode;
attribute vec3 aColor;
varying vec3 vColor;

void main() {
  vColor = aColor;
  vec3 p = position + uLive[int(aNode + 0.5)].xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const STRUT_FRAGMENT = /* glsl */ `
varying vec3 vColor;

void main() {
  gl_FragColor = vec4(vColor, 1.0);
}
`;

/* ---------------------------------------------------------------- palette from the CSS tokens */

type RGB = [number, number, number];

interface Palette {
  bg: RGB;
  tone: Record<LatticeTone, RGB>;
  strut: RGB;
  kink: RGB;
}

/** Reads the design tokens from `:root`, so globals.css stays the only place color values live. */
function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const scratch = new Color();
  const out = { r: 0, g: 0, b: 0 };
  const token = (name: string): RGB => {
    scratch.setStyle(style.getPropertyValue(`--${name}`).trim() || 'white');
    scratch.getRGB(out, SRGBColorSpace);
    return [out.r, out.g, out.b];
  };
  const bg = token('obsidian-0');
  const ink = token('ink-primary');
  const restInk: RGB = [0, 1, 2].map((i) => bg[i]! + (ink[i]! - bg[i]!) * 0.4) as RGB;
  return {
    bg,
    tone: {
      rest: restInk,
      amber: token('fault-amber'),
      crimson: token('fault-crimson'),
      emerald: token('recovery-emerald'),
    },
    strut: token('hairline-strong'),
    kink: token('fault-crimson'),
  };
}

/* ---------------------------------------------------------------- GPU objects */

function buildObjects(palette: Palette, live: Float32Array) {
  const uLive = { value: live };
  const defines = { NODES: NODE_COUNT };

  const nodeGeometry = new CircleGeometry(NODE_RADIUS, 32);
  const aTone = new InstancedBufferAttribute(new Float32Array(NODE_COUNT * 3), 3);
  const aNotch = new InstancedBufferAttribute(new Float32Array(NODE_COUNT), 1);
  nodeGeometry.setAttribute('aNode', new InstancedBufferAttribute(Float32Array.from({ length: NODE_COUNT }, (_, i) => i), 1));
  nodeGeometry.setAttribute('aTone', aTone);
  nodeGeometry.setAttribute('aNotch', aNotch);
  const nodeMaterial = new ShaderMaterial({
    defines,
    uniforms: {
      uLive,
      uRadius: { value: NODE_RADIUS },
      uBg: { value: new Vector3(...palette.bg) },
      uNotch: { value: new Vector3(...palette.kink) },
    },
    vertexShader: NODE_VERTEX,
    fragmentShader: NODE_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const nodes = new InstancedMesh(nodeGeometry, nodeMaterial, NODE_COUNT);
  nodes.frustumCulled = false;
  nodes.renderOrder = 1;

  const strutGeometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(STRUTS.length * 6), 3);
  const aColor = new BufferAttribute(new Float32Array(STRUTS.length * 6), 3);
  strutGeometry.setAttribute('position', positions);
  strutGeometry.setAttribute('aNode', new BufferAttribute(Float32Array.from(STRUTS.flat()), 1));
  strutGeometry.setAttribute('aColor', aColor);
  const strutMaterial = new ShaderMaterial({
    defines,
    uniforms: { uLive },
    vertexShader: STRUT_VERTEX,
    fragmentShader: STRUT_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const struts = new LineSegments(strutGeometry, strutMaterial);
  struts.frustumCulled = false;
  struts.renderOrder = 0;

  return { nodes, struts, nodeGeometry, nodeMaterial, strutGeometry, strutMaterial, aTone, aNotch, positions, aColor };
}

/** Orbits the camera around the view centre: yaw about y, pitch about x, at a fixed distance. */
function aimCamera(camera: Camera, yaw: number, pitch: number) {
  const [cx, cy] = VIEW_CENTER;
  const d = CAMERA_DISTANCE;
  camera.position.set(cx + d * Math.sin(yaw) * Math.cos(pitch), cy + d * Math.sin(pitch), d * Math.cos(yaw) * Math.cos(pitch));
  if (yaw === 0 && pitch === 0) camera.rotation.set(0, 0, 0);
  else camera.lookAt(cx, cy, 0);
  camera.updateMatrixWorld();
}

/* ---------------------------------------------------------------- the scene */

export interface LatticeControls {
  /** Pointer offset from the lattice centre, -1..1 each way, or null to return to rest. */
  tilt: (nx: number | null, ny?: number) => void;
  /** The node under a point in canvas pixels, or null. */
  hit: (x: number, y: number) => number | null;
  /** The hover or click micro-impulse on one node. */
  pulse: (index: number) => void;
  /** Keeps the label chip on this node while frames render; null stops following. */
  follow: (index: number | null) => void;
  /** The canvas is back on screen: draw whatever changed while it was off. */
  resume: () => void;
}

interface SceneProps {
  grid: LatticeGrid;
  state: LatticeState;
  playhead: LatticePlayhead | null;
  palette: Palette;
  controls: RefObject<LatticeControls | null>;
  active: RefObject<boolean>;
  chip: RefObject<HTMLDivElement | null>;
  report: RefObject<HTMLDivElement | null>;
  onFirstFrame: () => void;
}

const clamp1 = (n: number): number => Math.max(-1, Math.min(1, n));

function LatticeScene({ grid, state, playhead, palette, controls, active, chip, report, onFirstFrame }: SceneProps) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);

  const sim = useMemo(
    () => ({
      strain: createBank(NODE_COUNT * 3, STRAIN_SPRING),
      pulse: createBank(NODE_COUNT, PULSE_SPRING),
      tilt: createBank(2, TILT_SPRING),
      live: new Float32Array(NODE_COUNT * 4),
      following: null as number | null,
      dirty: false,
      posed: false,
    }),
    [],
  );
  const objects = useMemo(() => buildObjects(palette, sim.live), [palette, sim]);
  const latest = useRef({ grid, size, camera });
  useEffect(() => {
    latest.current = { grid, size, camera };
  });

  const wake = useCallback(() => {
    if (active.current) invalidate();
    else sim.dirty = true;
  }, [active, invalidate, sim]);

  /** Current screen position of a node, in canvas pixels. */
  const locate = useMemo(() => {
    const v = new Vector3();
    return (index: number): [number, number] | null => {
      const { grid: g, size: s, camera: c } = latest.current;
      const slot = g.slots[index];
      if (!slot) return null;
      const o = index * 4;
      v.set(slot.base[0] + sim.live[o]!, slot.base[1] + sim.live[o + 1]!, slot.base[2] + sim.live[o + 2]!).project(c);
      return [((v.x + 1) / 2) * s.width, ((1 - v.y) / 2) * s.height];
    };
  }, [sim]);

  const placeChip = useCallback(() => {
    const el = chip.current;
    if (!el || sim.following === null) return;
    const at = locate(sim.following);
    if (at) el.style.transform = `translate3d(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px, 0)`;
  }, [chip, locate, sim]);

  useEffect(() => {
    const api: LatticeControls = {
      tilt: (nx, ny = 0) => {
        const yaw = nx === null ? 0 : clamp1(nx) * TILT_MAX_YAW;
        const pitch = nx === null ? 0 : clamp1(ny) * TILT_MAX_PITCH;
        const a = setTarget(sim.tilt, 0, yaw);
        const b = setTarget(sim.tilt, 1, pitch);
        if (a || b) wake();
      },
      hit: (x, y) => {
        const { grid: g, size: s } = latest.current;
        const reach = Math.max(MIN_REACH, (NODE_RADIUS / VIEW.width) * s.width * 1.1 + 6);
        let best: number | null = null;
        let bestDistance = reach;
        for (const slot of g.slots) {
          if (!slot.scenarioId) continue;
          const at = locate(slot.index);
          if (!at) continue;
          const distance = Math.hypot(at[0] - x, at[1] - y);
          if (distance < bestDistance) {
            best = slot.index;
            bestDistance = distance;
          }
        }
        return best;
      },
      pulse: (index) => {
        kick(sim.pulse, index, PULSE_KICK);
        wake();
      },
      follow: (index) => {
        sim.following = index;
        placeChip();
      },
      resume: () => {
        if (!sim.dirty) return;
        sim.dirty = false;
        invalidate();
      },
    };
    controls.current = api;
    return () => {
      if (controls.current === api) controls.current = null;
    };
  }, [controls, invalidate, locate, placeChip, sim, wake]);

  useEffect(() => {
    scene.background = new Color().setRGB(...palette.bg, SRGBColorSpace);
  }, [scene, palette]);

  // Rest pose: baked into the instance matrices and strut vertices, rebuilt only with the grid.
  useEffect(() => {
    const m = new Matrix4();
    for (const slot of grid.slots) {
      objects.nodes.setMatrixAt(slot.index, m.makeTranslation(slot.base[0], slot.base[1], slot.base[2]));
    }
    objects.nodes.instanceMatrix.needsUpdate = true;
    STRUTS.forEach(([a, b], k) => {
      const pa = grid.slots[a]!.base;
      const pb = grid.slots[b]!.base;
      objects.positions.setXYZ(2 * k, pa[0], pa[1], pa[2]);
      objects.positions.setXYZ(2 * k + 1, pb[0], pb[1], pb[2]);
    });
    objects.positions.needsUpdate = true;
    wake();
  }, [grid, objects, wake]);

  // Data state at the playhead: colors, notches, kinked struts, and the strain targets.
  const applied = useRef<{ key: string; objects: typeof objects } | null>(null);
  useEffect(() => {
    if (applied.current?.key === state.key && applied.current.objects === objects) return;
    applied.current = { key: state.key, objects };
    for (const node of state.nodes) {
      const c = palette.tone[node.tone];
      objects.aTone.setXYZ(node.index, c[0], c[1], c[2]);
      objects.aNotch.setX(node.index, node.notch ? 1 : 0);
      for (let d = 0; d < 3; d += 1) setTarget(sim.strain, node.index * 3 + d, node.offset[d]!);
    }
    objects.aTone.needsUpdate = true;
    objects.aNotch.needsUpdate = true;
    STRUTS.forEach(([a, b], k) => {
      const ca = state.nodes[a]?.kinked ? palette.kink : palette.strut;
      const cb = state.nodes[b]?.kinked ? palette.kink : palette.strut;
      objects.aColor.setXYZ(2 * k, ca[0], ca[1], ca[2]);
      objects.aColor.setXYZ(2 * k + 1, cb[0], cb[1], cb[2]);
    });
    objects.aColor.needsUpdate = true;
    // The first pose, and any change while off screen, lands without animating.
    if (!sim.posed || !active.current) snap(sim.strain);
    sim.posed = true;
    wake();
  }, [state, objects, palette, sim, active, wake]);

  // One-shot impulses for events the playhead revealed on a tick. A seek owes none.
  const lastPlayhead = useRef<LatticePlayhead | null>(null);
  useEffect(() => {
    const before = lastPlayhead.current;
    lastPlayhead.current = playhead;
    if (!before || !playhead || !active.current) return;
    if (before.solo !== playhead.solo || !isPlayheadTick(before.stepIndex, playhead.stepIndex)) return;
    const impulses = collectLatticeImpulses(grid, playhead.buffers, before.revealed, playhead.revealed, playhead.solo);
    for (const { index, kind } of impulses) {
      const k = KICKS[kind];
      for (let d = 0; d < 3; d += 1) if (k[d] !== 0) kick(sim.strain, index * 3 + d, k[d]!);
    }
    if (impulses.length > 0) wake();
  }, [playhead, grid, sim, active, wake]);

  // Draw-call and frame counters on the host element, for the performance gate.
  useEffect(() => {
    let frames = 0;
    return addAfterEffect(() => {
      frames += 1;
      const el = report.current;
      if (el) {
        el.dataset.drawCalls = String(gl.info.render.calls);
        el.dataset.frames = String(frames);
      }
      if (frames === 1) onFirstFrame();
    });
  }, [gl, report, onFirstFrame]);

  // Primitives are not disposed by R3F, so the scene releases its own GPU resources.
  useEffect(
    () => () => {
      objects.nodes.dispose();
      objects.nodeGeometry.dispose();
      objects.nodeMaterial.dispose();
      objects.strutGeometry.dispose();
      objects.strutMaterial.dispose();
      const { memory, programs } = gl.info;
      performance.mark('fable-lattice:disposed', {
        detail: { geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0 },
      });
    },
    [objects, gl],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_DT);
    const strainMoving = stepBank(sim.strain, dt);
    const pulseMoving = stepBank(sim.pulse, dt);
    const tiltMoving = stepBank(sim.tilt, dt);
    const { live, strain, pulse, tilt } = sim;
    for (let i = 0; i < NODE_COUNT; i += 1) {
      const p = pulse.x[i]!;
      live[i * 4] = strain.x[i * 3]!;
      live[i * 4 + 1] = strain.x[i * 3 + 1]! + PULSE_LIFT * p;
      live[i * 4 + 2] = strain.x[i * 3 + 2]!;
      live[i * 4 + 3] = p;
    }
    aimCamera(camera, tilt.x[0]!, tilt.x[1]!);
    placeChip();
    if ((strainMoving || pulseMoving || tiltMoving) && active.current) invalidate();
  });

  return (
    <>
      <primitive object={objects.struts} />
      <primitive object={objects.nodes} />
    </>
  );
}

/* ---------------------------------------------------------------- the host */

interface StressLatticeCanvasProps {
  grid: LatticeGrid;
  state: LatticeState;
  playhead: LatticePlayhead | null;
  interactive: boolean;
  pointerRegion?: RefObject<HTMLElement | null>;
  /** True once the canvas has faded in over the poster, false again when it unmounts. */
  onCovered: (covered: boolean) => void;
  /** The WebGL context was lost: fall back to the poster. */
  onLost: () => void;
}

/**
 * Mounts the canvas over the poster, fades it in by opacity once its first frame is drawn, gates
 * rendering on IntersectionObserver, and owns the idle header's pointer craft: camera tilt and
 * node impulses with a label chip on fine hover pointers at md and lg. Hover shows the chip, a
 * click pins it until the next click or Esc. Nothing here navigates.
 */
export default function StressLatticeCanvas({
  grid,
  state,
  playhead,
  interactive,
  pointerRegion,
  onCovered,
  onLost,
}: StressLatticeCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLDivElement>(null);
  const controls = useRef<LatticeControls | null>(null);
  const active = useRef(true);
  const palette = useMemo(readPalette, []);
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const craft = useMediaQuery(CRAFT_QUERY) && interactive;
  const shown = craft ? (pinned ?? hovered) : null;

  // The chip keeps its last label while it fades out.
  const [labelIndex, setLabelIndex] = useState<number | null>(null);
  if (shown !== null && shown !== labelIndex) setLabelIndex(shown);
  const labelSlot = labelIndex === null ? null : grid.slots[labelIndex];

  const onFirstFrame = useCallback(() => setReady(true), []);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      onCovered(false);
    };
  }, [onCovered]);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => onCovered(true), 180);
    return () => clearTimeout(timer);
  }, [ready, onCovered]);

  useEffect(() => {
    controls.current?.follow(shown);
  }, [shown]);

  // Render only while on screen.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry?.isIntersecting ?? true;
      if (visible === active.current) return;
      active.current = visible;
      if (visible) controls.current?.resume();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Tilt toward the pointer anywhere over the region; hover picks the nearest node in the lattice.
  useEffect(() => {
    if (!craft) return;
    const box = host.current;
    const region = pointerRegion?.current ?? box;
    if (!box || !region) return;
    let current: number | null = null;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const r = box.getBoundingClientRect();
      const area = region.getBoundingClientRect();
      const nx = (event.clientX - (r.left + r.width / 2)) / (area.width / 2);
      const ny = (r.top + r.height / 2 - event.clientY) / (area.height / 2);
      controls.current?.tilt(nx, ny);
      const x = event.clientX - r.left;
      const y = event.clientY - r.top;
      const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      const next = inside ? (controls.current?.hit(x, y) ?? null) : null;
      if (next === current) return;
      current = next;
      if (next !== null) controls.current?.pulse(next);
      setHovered(next);
    };
    const onLeave = () => {
      controls.current?.tilt(null);
      if (current === null) return;
      current = null;
      setHovered(null);
    };
    region.addEventListener('pointermove', onMove, { passive: true });
    region.addEventListener('pointerleave', onLeave);
    return () => {
      region.removeEventListener('pointermove', onMove);
      region.removeEventListener('pointerleave', onLeave);
      controls.current?.tilt(null);
      setHovered(null);
    };
  }, [craft, pointerRegion]);

  // A click on a node pins its chip; the next click anywhere, or Esc, unpins it.
  useEffect(() => {
    if (!craft) return;
    const onClick = (event: MouseEvent) => {
      const box = host.current;
      if (!box) return;
      const r = box.getBoundingClientRect();
      const x = event.clientX - r.left;
      const y = event.clientY - r.top;
      const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      const index = inside ? (controls.current?.hit(x, y) ?? null) : null;
      if (index !== null) controls.current?.pulse(index);
      setPinned((current) => (index !== null && index !== current ? index : null));
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [craft]);

  useEffect(() => {
    if (pinned === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPinned(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [pinned]);

  const onCreated = useCallback(
    ({ gl }: RootState) => {
      gl.domElement.setAttribute('aria-hidden', 'true');
      // R3F forces a context loss itself after unmount; only a loss while mounted is a failure.
      gl.domElement.addEventListener(
        'webglcontextlost',
        () => {
          if (mounted.current) onLost();
        },
        { once: true },
      );
    },
    [onLost],
  );

  return (
    <div ref={host} className="absolute inset-0" data-ready={ready ? 'true' : 'false'}>
      <div
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-[140ms] ease-[var(--ease-snap)] ${ready ? 'opacity-100' : 'opacity-0'}`}
      >
        <Canvas
          frameloop="demand"
          dpr={DPR}
          flat
          gl={GL}
          camera={CAMERA}
          style={CANVAS_STYLE}
          aria-hidden="true"
          onCreated={onCreated}
          fallback={null}
        >
          <LatticeScene
            grid={grid}
            state={state}
            playhead={playhead}
            palette={palette}
            controls={controls}
            active={active}
            chip={chip}
            report={host}
            onFirstFrame={onFirstFrame}
          />
        </Canvas>
      </div>
      <div ref={chip} aria-hidden="true" className="pointer-events-none absolute top-0 left-0">
        <span
          data-lattice-chip=""
          data-visible={shown !== null ? 'true' : 'false'}
          data-below={labelSlot?.row === 0 ? 'true' : 'false'}
          data-align={labelSlot?.col === 0 ? 'start' : labelSlot?.col === COLS - 1 ? 'end' : 'center'}
          className="type-micro bg-slate-2 border-hairline-strong text-ink-primary absolute top-0 left-0 -translate-x-1/2 -translate-y-[calc(100%_+_10px)] rounded-xs border px-1.5 py-0.5 whitespace-nowrap opacity-0 transition-opacity duration-[105ms] ease-[var(--ease-exit)] data-[align=end]:-translate-x-[calc(100%_-_8px)] data-[align=start]:-translate-x-2 data-[below=true]:translate-y-[10px] data-[visible=true]:opacity-100 data-[visible=true]:duration-[140ms] data-[visible=true]:ease-[var(--ease-snap)]"
        >
          {labelSlot ? chipLabel(labelSlot) : null}
        </span>
      </div>
    </div>
  );
}
