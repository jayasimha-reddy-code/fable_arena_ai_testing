'use client';

import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  LineBasicMaterial,
  MathUtils,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type Group,
  type Mesh,
  type PerspectiveCamera,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BAND_FAMILY,
  HERO_BANDS,
  ORBIT_RADIUS,
  ORBIT_TILT,
  bandArc,
  orbitPoint,
  type Band,
  type HeroNode,
} from './arenaHeroModel';

/** Colors resolved from the CSS tokens at mount, so raw values stay in globals.css. */
export interface HeroPalette {
  rose: string;
  amber: string;
  indigo: string;
  cyan: string;
  emerald: string;
  surface: string;
  line: string;
  ink: string;
}

export interface HeroSceneProps {
  nodes: readonly HeroNode[];
  palette: HeroPalette;
  focusBand: Band | null;
  hovered: number | null;
  onHover: (index: number | null) => void;
  /** The DOM tooltip: the frame loop writes its transform, React writes its content. */
  tooltipRef: RefObject<HTMLDivElement | null>;
  /** Pointer position over the hero in -1..1, written by a passive listener. */
  pointerRef: RefObject<{ x: number; y: number }>;
  /** False while the hero is off screen: the frame loop stops. */
  active: boolean;
  onReady: () => void;
  onLost: () => void;
}

const { damp } = MathUtils;
const FOV = 36;
/** Half extents of the sculpture in world units, including the float and the hover scale. */
const HALF_W = 2.95;
const HALF_H = 1.95;

/** A neutral studio captured once into a PMREM texture: the reflections on every glass surface. */
function StudioEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.9;
    return () => {
      scene.environment = null;
      // The render target, not just its texture: only that releases the texture and framebuffer.
      target.dispose();
      pmrem.dispose();
      room.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Moves the camera back until the whole orbit fits the canvas at its current aspect. */
function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  useEffect(() => {
    const tan = Math.tan(MathUtils.degToRad(FOV / 2));
    const aspect = width / Math.max(1, height);
    const distance = Math.max(HALF_W / (tan * aspect), HALF_H / tan);
    camera.position.set(0, 0.1, distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, width, height]);
  return null;
}

/** Reports context loss so the hero can fall back to its SVG twin, and the first drawn frame. */
function Lifecycle({ onReady, onLost }: { onReady: () => void; onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  const ready = useRef(false);
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [gl, onLost]);
  useFrame(() => {
    if (ready.current) return;
    ready.current = true;
    onReady();
  });
  return null;
}

interface SculptureProps {
  nodes: readonly HeroNode[];
  palette: HeroPalette;
  /** Focus, hover and the hover callback arrive through refs: a hover never re-renders 20 meshes. */
  focusRef: RefObject<Band | null>;
  hoverRef: RefObject<number | null>;
  onHoverRef: RefObject<(index: number | null) => void>;
  tooltipRef: RefObject<HTMLDivElement | null>;
  pointerRef: RefObject<{ x: number; y: number }>;
}

const Sculpture = memo(function Sculpture({ nodes, palette, focusRef, hoverRef, onHoverRef, tooltipRef, pointerRef }: SculptureProps) {
  const tilt = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const meshes = useRef<(Mesh | null)[]>([]);
  const angle = useRef(0);
  const appear = useRef<number[]>([]);
  const born = useRef<number | null>(null);
  const world = useMemo(() => new Vector3(), []);

  // Every GPU resource below is allocated here and released in the matching cleanup.
  const sphere = useMemo(() => new SphereGeometry(1, 48, 32), []);
  const nodeMaterials = useMemo(
    () =>
      nodes.map((node) => {
        const color = palette[BAND_FAMILY[node.band]];
        return new MeshPhysicalMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.14,
          roughness: 0.2,
          metalness: 0.04,
          clearcoat: 1,
          clearcoatRoughness: 0.12,
          iridescence: 0.2,
          iridescenceIOR: 1.25,
          sheen: 0.15,
          sheenColor: palette.surface,
          transparent: true,
          opacity: 0.94,
        });
      }),
    [nodes, palette],
  );
  const filaments = useMemo(
    () =>
      HERO_BANDS.flatMap((band, bandIndex) => {
        const slots = nodes.filter((n) => n.band === band).length;
        if (slots === 0) return [];
        const curve = new CatmullRomCurve3(bandArc(bandIndex, slots).map((p) => new Vector3(...p)));
        const color = palette[BAND_FAMILY[band]];
        return [
          {
            band,
            core: new TubeGeometry(curve, 96, 0.018, 8, false),
            halo: new TubeGeometry(curve, 96, 0.06, 10, false),
            coreMaterial: new MeshBasicMaterial({ color, transparent: true, opacity: 0.85, toneMapped: false }),
            haloMaterial: new MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false }),
          },
        ];
      }),
    [nodes, palette],
  );
  const orbit = useMemo(() => {
    const points = Array.from({ length: 120 }, (_, i) => new Vector3(...orbitPoint((i / 120) * Math.PI * 2)));
    return {
      geometry: new TubeGeometry(new CatmullRomCurve3(points, true), 360, 0.007, 6, true),
      material: new MeshBasicMaterial({ color: palette.ink, transparent: true, opacity: 0.16, depthWrite: false }),
    };
  }, [palette]);
  const spokes = useMemo(() => {
    const positions: number[] = [];
    for (const node of nodes) positions.push(0, 0, 0, ...node.position);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    return { geometry, material: new LineBasicMaterial({ color: palette.indigo, transparent: true, opacity: 0.16 }) };
  }, [nodes, palette]);
  const core = useMemo(
    () => ({
      shell: new MeshPhysicalMaterial({
        color: palette.surface,
        roughness: 0.04,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        iridescence: 1,
        iridescenceIOR: 1.32,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      heart: new MeshPhysicalMaterial({
        color: palette.indigo,
        emissive: palette.indigo,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        clearcoat: 1,
      }),
    }),
    [palette],
  );

  useEffect(
    () => () => {
      sphere.dispose();
      nodeMaterials.forEach((m) => m.dispose());
      for (const f of filaments) {
        f.core.dispose();
        f.halo.dispose();
        f.coreMaterial.dispose();
        f.haloMaterial.dispose();
      }
      orbit.geometry.dispose();
      orbit.material.dispose();
      spokes.geometry.dispose();
      spokes.material.dispose();
      core.shell.dispose();
      core.heart.dispose();
    },
    [sphere, nodeMaterials, filaments, orbit, spokes, core],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (born.current === null) born.current = t;
    const pointer = pointerRef.current;
    const focus = focusRef.current;
    const hover = hoverRef.current;

    angle.current += dt * 0.05;
    if (tilt.current) {
      tilt.current.rotation.x = damp(tilt.current.rotation.x, ORBIT_TILT + pointer.y * 0.14, 3, dt);
      tilt.current.rotation.z = damp(tilt.current.rotation.z, -pointer.x * 0.05, 3, dt);
    }
    if (spin.current) spin.current.rotation.y = damp(spin.current.rotation.y, angle.current + pointer.x * 0.38, 2.5, dt);

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]!;
      const mesh = meshes.current[i];
      const material = nodeMaterials[i];
      if (!mesh || !material) continue;
      const started = t - born.current > 0.12 + i * 0.035;
      appear.current[i] = damp(appear.current[i] ?? 0, started ? 1 : 0, 5, dt);
      const inFocus = focus === null || focus === node.band;
      const lifted = hover === i ? 1.34 : focus === node.band ? 1.12 : 1;
      mesh.scale.setScalar(damp(mesh.scale.x, node.radius * lifted * appear.current[i]!, 9, dt) || 0.0001);
      mesh.position.y = node.position[1] + Math.sin(t * 0.8 + node.phase) * 0.06;
      material.opacity = damp(material.opacity, inFocus ? 0.94 : 0.26, 7, dt);
      material.emissiveIntensity = damp(
        material.emissiveIntensity,
        hover === i ? 0.75 : focus === node.band ? 0.34 : 0.14,
        7,
        dt,
      );
    }
    for (const f of filaments) {
      const inFocus = focus === null || focus === f.band;
      f.coreMaterial.opacity = damp(f.coreMaterial.opacity, inFocus ? 0.85 : 0.18, 7, dt);
      f.haloMaterial.opacity = damp(f.haloMaterial.opacity, focus === f.band ? 0.3 : inFocus ? 0.16 : 0.04, 7, dt);
    }
    core.heart.emissiveIntensity = 0.85 + Math.sin(t * 1.4) * 0.12;

    const tooltip = tooltipRef.current;
    const target = hover === null ? null : meshes.current[hover];
    if (tooltip && target) {
      target.getWorldPosition(world).project(state.camera);
      const x = ((world.x + 1) / 2) * state.size.width;
      const y = ((1 - world.y) / 2) * state.size.height;
      tooltip.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  });

  // One stable pair of handlers per sphere, so R3F never re-applies them.
  const handlers = useMemo(
    () =>
      nodes.map((_, index) => ({
        over: (event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHoverRef.current(index);
        },
        click: (event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onHoverRef.current(hoverRef.current === index ? null : index);
        },
      })),
    [nodes, onHoverRef, hoverRef],
  );
  const out = useCallback(() => {
    document.body.style.cursor = '';
    onHoverRef.current(null);
  }, [onHoverRef]);
  useEffect(() => () => void (document.body.style.cursor = ''), []);

  return (
    <group ref={tilt} rotation={[ORBIT_TILT, 0, 0]}>
      <group ref={spin}>
        <mesh geometry={orbit.geometry} material={orbit.material} raycast={() => null} />
        <lineSegments geometry={spokes.geometry} material={spokes.material} raycast={() => null} />
        {filaments.map((f) => (
          <group key={f.band}>
            <mesh geometry={f.halo} material={f.haloMaterial} raycast={() => null} />
            <mesh geometry={f.core} material={f.coreMaterial} raycast={() => null} />
          </group>
        ))}
        {nodes.map((node, i) => (
          <mesh
            key={node.scenario.scenario_id}
            ref={(mesh) => {
              meshes.current[i] = mesh;
            }}
            geometry={sphere}
            material={nodeMaterials[i]}
            position={[node.position[0], node.position[1], node.position[2]]}
            scale={0.0001}
            onPointerOver={handlers[i]!.over}
            onPointerOut={out}
            onClick={handlers[i]!.click}
          />
        ))}
      </group>
      <mesh geometry={sphere} material={core.shell} scale={0.72} raycast={() => null} />
      <mesh geometry={sphere} material={core.heart} scale={0.34} raycast={() => null} />
    </group>
  );
});

/**
 * Mounted last, so its cleanup runs after every resource above has been released: it records what
 * the renderer still holds as a `fable-hero:disposed` performance mark, which makes a leak on
 * unmount measurable from outside.
 */
function DisposalProbe() {
  const gl = useThree((s) => s.gl);
  useEffect(
    () => () => {
      const { geometries, textures } = gl.info.memory;
      performance.mark('fable-hero:disposed', { detail: { geometries, textures, programs: gl.info.programs?.length ?? 0 } });
    },
    [gl],
  );
  return null;
}

/**
 * The landing sculpture's WebGL scene: an orbit of 20 glass spheres, one per real scenario and
 * colored by its track, around a pearlescent agent core. Studio key and rim lights plus a PMREM
 * room environment give the glass its sheen; the orbit drifts, floats and tilts toward the pointer.
 */
export default function ArenaHeroScene(props: HeroSceneProps) {
  const { nodes, palette, focusBand, hovered, onHover, tooltipRef, pointerRef, active, onReady, onLost } = props;
  const focusRef = useRef(focusBand);
  const hoverRef = useRef(hovered);
  const onHoverRef = useRef(onHover);
  useEffect(() => {
    focusRef.current = focusBand;
    hoverRef.current = hovered;
    onHoverRef.current = onHover;
  });
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop={active ? 'always' : 'never'}
      camera={{ fov: FOV, near: 0.1, far: 40, position: [0, 0.1, 8] }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      onPointerMissed={() => onHover(null)}
      style={{ touchAction: 'pan-y' }}
    >
      <StudioEnvironment />
      <CameraRig />
      <Lifecycle onReady={onReady} onLost={onLost} />
      <hemisphereLight args={[palette.surface, palette.line, 0.7]} />
      <directionalLight position={[4, 6, 5]} intensity={2.4} color={palette.surface} />
      <directionalLight position={[-5, 1.5, -4]} intensity={1.8} color={palette.cyan} />
      <directionalLight position={[0, -4, 3]} intensity={0.5} color={palette.rose} />
      <pointLight position={[0, 0, 0]} intensity={5} distance={ORBIT_RADIUS * 1.8} decay={1.6} color={palette.indigo} />
      <Sculpture nodes={nodes} palette={palette} focusRef={focusRef} hoverRef={hoverRef} onHoverRef={onHoverRef} tooltipRef={tooltipRef} pointerRef={pointerRef} />
      <DisposalProbe />
    </Canvas>
  );
}
