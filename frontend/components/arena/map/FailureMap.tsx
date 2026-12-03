'use client';

import {
  ConnectionMode,
  Position,
  ReactFlow,
  type NodeHandle,
  useReactFlow,
  useViewportStore,
  type Edge,
  type Node,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { State } from '@/lib/events';
import { edgeId, EDGES, isTerminal, NODE_SIZE, nodePosition, stateLabel, STATES, type Orientation } from '@/lib/fsm';
import { edgeGeometries, mapBounds, nodeRect, unlistedGeometry } from '@/lib/map-layout';
import { deriveMap, edgeSignature, nodeSignature, type StreamInput } from '@/lib/map-model';
import { reuseBySignature, useFrameValue } from '@/hooks/useFrameValue';
import { useArena, useArenaUi } from '../ArenaContext';
import { FsmEdge, type FsmEdgeData } from './FsmEdge';
import { FsmNode, type FsmNodeData } from './FsmNode';
import { useMapEffects } from './useMapEffects';

const NODE_TYPES = { fsm: FsmNode };

/**
 * The four handles of a node, declared on the node itself. xyflow resets a node's measured handle
 * bounds whenever it is handed a new node object, and this flow is controlled by derived state
 * rather than by onNodesChange, so edges would silently disappear until the next measurement.
 * Declaring the handles makes edge routing independent of DOM measurement. The coordinates only
 * matter to xyflow's own edge position, which the custom edge ignores in favour of its committed
 * route (lib/map-layout.ts).
 */
function nodeHandles(width: number, height: number): NodeHandle[] {
  const make = (id: string, position: Position, x: number, y: number): NodeHandle => ({
    id,
    type: 'source',
    position,
    x,
    y,
    width: 1,
    height: 1,
  });
  return [
    make('t', Position.Top, width / 2 - 0.5, -0.5),
    make('r', Position.Right, width - 0.5, height / 2 - 0.5),
    make('b', Position.Bottom, width / 2 - 0.5, height - 0.5),
    make('l', Position.Left, -0.5, height / 2 - 0.5),
  ];
}
const EDGE_TYPES = { fsm: FsmEdge };
const FOLLOW_MS = 240;
const NO_STEP: Readonly<Record<string, number>> = {};
/** The phone view follows at 1:1, so the 112x44 portrait nodes keep their 44px touch height. */
const SM_FOLLOW_ZOOM = 1;

const ARIA = {
  'node.a11yDescription.default': 'Press Enter to show this state\u2019s latest event in the ledger.',
  'node.a11yDescription.keyboardDisabled': 'Press Enter to show this state\u2019s latest event in the ledger.',
  'edge.a11yDescription.default': 'A permitted transition.',
};

interface MapCanvasProps {
  orientation: Orientation;
  /** sm only: pan and pinch are off until "Tap to explore". */
  explore: boolean;
  follow: boolean;
  onUserMove: () => void;
  /** Bumped by the Fit control; fits the whole map. */
  fitSignal: number;
  /** Bumped by "Jump to playhead"; recentres on the active node. */
  jumpSignal: number;
}

/** The xyflow canvas. Rendered inside a `ReactFlowProvider`, so the slot's controls can reach it. */
export function MapCanvas({ orientation, explore, follow, onUserMove, fitSignal, jumpSignal }: MapCanvasProps) {
  const { state } = useArena();
  const ui = useArenaUi();
  const rf = useReactFlow();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const isSm = orientation === 'portrait';

  // The playhead reveals events a few milliseconds apart. The map draws once per animation frame
  // from the latest state, so a burst of reveals is one commit, not several.
  const live = useMemo(
    () => ({
      streams: state.streams as readonly StreamInput[],
      revealed: state.revealed,
      stepIndex: state.stepIndex,
      stepFrom: state.steps[state.stepIndex - 1]?.lastSeq ?? NO_STEP,
      scenarioId: state.focusedScenarioId,
      solo: ui.solo,
      speed: state.speed,
      reducedMotion: state.reducedMotion,
    }),
    [state.streams, state.revealed, state.stepIndex, state.steps, state.focusedScenarioId, ui.solo, state.speed, state.reducedMotion],
  );
  const frame = useFrameValue(live);

  const map = useMemo(
    () =>
      deriveMap({
        streams: frame.streams,
        revealed: frame.revealed,
        scenarioId: frame.scenarioId,
        solo: frame.solo,
        stepFrom: frame.stepFrom,
      }),
    [frame],
  );

  const effects = useMapEffects({
    streams: frame.streams,
    revealed: frame.revealed,
    stepIndex: frame.stepIndex,
    scenarioId: frame.scenarioId,
    solo: frame.solo,
    speed: frame.speed,
    reducedMotion: frame.reducedMotion,
  });
  const { clearRing } = effects;

  const geometries = edgeGeometries(orientation);
  const size = NODE_SIZE[orientation];
  const handles = useMemo(() => nodeHandles(size.width, size.height), [size.width, size.height]);
  // Nodes are cached between frames, so the Enter handler reads the latest request function from a ref.
  const requestRef = useRef(ui.requestLedgerAt);
  useEffect(() => {
    requestRef.current = ui.requestLedgerAt;
  });
  const onActivate = useCallback((node: State) => requestRef.current(node), []);

  const nodeCache = useRef(new Map<string, { sig: string; value: Node }>());
  const edgeCache = useRef(new Map<string, { sig: string; value: Edge }>());

  // Unchanged nodes and edges keep their object identity from frame to frame, so xyflow and the
  // memoised node and edge components skip them. A typical frame touches one or two of the 43.
  const nodes = useMemo<Node[]>(
    () =>
      STATES.map((id) => {
        const view = map.nodes[id];
        const ring = effects.rings.get(id) ?? null;
        const pop = effects.pops.get(id) ?? null;
        return reuseBySignature(nodeCache.current, id, nodeSignature(view, ring?.key ?? null, pop), () => {
          const data: FsmNodeData = {
            view,
            label: stateLabel(id),
            terminal: isTerminal(id),
            ring,
            pop,
            showMarks: true,
            onRingEnd: clearRing,
            onActivate,
          };
          return {
            id,
            type: 'fsm',
            position: nodePosition(id, orientation),
            width: size.width,
            height: size.height,
            measured: { width: size.width, height: size.height },
            handles,
            data,
            draggable: false,
            selectable: false,
            connectable: false,
            focusable: false,
            ariaLabel: stateLabel(id),
          };
        });
      }),
    [map.nodes, effects.rings, effects.pops, orientation, size.width, size.height, handles, clearRing, onActivate],
  );

  const edges = useMemo<Edge[]>(() => {
    const build = (id: string, from: State, to: State, g: ReturnType<typeof unlistedGeometry>): Edge => {
      const view = map.traversed.get(id);
      const dots = effects.dots.get(id);
      const sig = edgeSignature(view, dots?.baseline?.key ?? null, dots?.hardened?.key ?? null);
      return reuseBySignature(edgeCache.current, id, sig, () => {
        const data: FsmEdgeData = {
          geometry: g,
          baseline: view?.baseline ?? false,
          hardened: view?.hardened ?? false,
          currentBaseline: view?.currentBaseline ?? false,
          currentHardened: view?.currentHardened ?? false,
          dotBaseline: dots?.baseline ?? null,
          dotHardened: dots?.hardened ?? null,
        };
        return {
          id,
          type: 'fsm',
          source: from,
          target: to,
          sourceHandle: g.sourceSide,
          targetHandle: g.targetSide,
          selectable: false,
          focusable: false,
          zIndex: view?.currentBaseline || view?.currentHardened ? 2 : view ? 1 : 0,
          data,
        };
      });
    };
    const listed = EDGES.map((e) => build(e.id, e.from, e.to, geometries.get(e.id)!));
    const unlisted = [...map.traversed.values()]
      .filter((v) => !v.listed)
      .map((v) => build(edgeId(v.from, v.to), v.from, v.to, unlistedGeometry(v.from, v.to, orientation)));
    return [...listed, ...unlisted];
  }, [map.traversed, effects.dots, geometries, orientation]);
  // Camera: follow the active node, or fit / jump on demand
  const focusNode: State | null =
    (effects.lastMoved ? map.positions[effects.lastMoved] : null) ?? map.positions.hardened ?? map.positions.baseline;
  const followed = useRef(false);
  const duration = frame.reducedMotion ? 0 : FOLLOW_MS;

  const centerOn = useCallback(
    (node: State, force: boolean) => {
      if (width === 0 || height === 0) return;
      const { x, y, zoom } = rf.getViewport();
      const rect = nodeRect(node, orientation);
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      const sx = cx * zoom + x;
      const sy = cy * zoom + y;
      const inner = sx > width * 0.15 && sx < width * 0.85 && sy > height * 0.15 && sy < height * 0.85;
      const firstOnPhone = isSm && !followed.current;
      // A map that fits its pane never needs to pan, so Follow leaves a fitted view alone.
      const bounds = mapBounds(orientation, 0);
      const fits = bounds.width * zoom <= width && bounds.height * zoom <= height;
      if ((inner || fits) && !force && !firstOnPhone) return;
      followed.current = true;
      void rf.setCenter(cx, cy, { zoom: firstOnPhone ? SM_FOLLOW_ZOOM : zoom, duration: firstOnPhone ? 0 : duration });
    },
    [rf, width, height, orientation, isSm, duration],
  );

  // Fit comes first, in its own effect declared before Follow, so Follow always sees a fitted view.
  // The pane resizes when the ledger docks or collapses; while following, keep the whole map in
  // view (landscape only: the phone view follows the active node instead).
  const fitted = useRef(false);
  useEffect(() => {
    if (width === 0 || height === 0) return;
    if (!fitted.current || (!isSm && follow)) {
      fitted.current = true;
      void rf.fitBounds(mapBounds(orientation), { padding: 0, duration: 0 });
    }
  }, [rf, orientation, isSm, follow, width, height]);

  useEffect(() => {
    if (follow && focusNode) centerOn(focusNode, false);
  }, [follow, focusNode, centerOn]);


  useEffect(() => {
    if (jumpSignal > 0 && focusNode) centerOn(focusNode, true);
    // `jumpSignal` is the trigger; the node and callback are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpSignal]);

  useEffect(() => {
    if (fitSignal > 0) void rf.fitBounds(mapBounds(orientation), { padding: 0, duration });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignal]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      connectionMode={ConnectionMode.Loose}
      forceColorMode="dark"
      minZoom={0.2}
      maxZoom={1.3}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      edgesFocusable={false}
      panOnDrag={isSm ? explore : true}
      zoomOnPinch={isSm ? explore : true}
      zoomOnScroll={!isSm}
      zoomOnDoubleClick={!isSm}
      preventScrolling={isSm ? explore : true}
      onMoveStart={(event) => {
        if (event) onUserMove();
      }}
      attributionPosition="bottom-left"
      ariaLabelConfig={ARIA}
      proOptions={{ hideAttribution: false }}
    />
  );
}
