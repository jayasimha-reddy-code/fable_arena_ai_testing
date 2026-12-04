'use client';

import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
  type Edge,
  type Node,
  type NodeHandle,
} from '@xyflow/react';
import { Hand, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AgentMark } from '@/components/ui/AgentBadge';
import { Segmented } from '@/components/ui/Segmented';
import type { Solo } from '@/hooks/useArenaUrl';
import { useFrameValue } from '@/hooks/useFrameValue';
import { useIsMd } from '@/hooks/useMediaQuery';
import type { State } from '@/lib/events';
import { EDGES, STATES, edgeId, isTerminal } from '@/lib/fsm';
import { FLOW_NODE, edgeSides, flowBounds, flowPosition, flowRoute, type FlowOrientation, type Point, type Side } from '@/lib/flow-layout';
import { deriveMap, type StreamInput, type Variant } from '@/lib/map-model';
import { STATE_LABEL } from '@/lib/story-model';
import { useArena, useArenaUi } from '../ArenaContext';
import { FlowEdge, type FlowEdgeData } from './FlowEdge';
import { FlowNode, type FlowNodeData } from './FlowNode';

const NODE_TYPES = { flow: FlowNode };
const EDGE_TYPES = { flow: FlowEdge };
const NO_SEQ: Readonly<Record<string, number>> = {};
const NO_POINTS: readonly Point[] = [];
/** Both mode keeps the two agents' lines apart so neither hides the other, inside one lane. */
const SHIFT: Readonly<Record<FlowOrientation, Readonly<Record<Variant, number>>>> = {
  landscape: { baseline: -3, hardened: 3 },
  portrait: { baseline: -2, hardened: 2 },
};

const SOLO_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'baseline', label: 'Naive v1', ariaLabel: 'Naive agent v1 only' },
  { value: 'hardened', label: 'Hardened v2', ariaLabel: 'Hardened agent v2 only' },
] as const;

/** Map labels are the friendly names, with the one long one shortened to fit the card. */
const MAP_LABEL = (state: State): string => (state === 'BLOCKED' ? 'Blocked' : STATE_LABEL[state]);

/** The pane takes the shape of the whole map in each orientation, so the fit never letterboxes. */
const aspectOf = (orientation: FlowOrientation) => {
  const b = flowBounds(orientation);
  return `${b.width} / ${b.height}`;
};
const ASPECT = { '--flow-aspect-sm': aspectOf('portrait'), '--flow-aspect-md': aspectOf('landscape') } as CSSProperties;

const ARIA = {
  'node.a11yDescription.default': 'A state of the agent. The event log lists every event at it.',
  'node.a11yDescription.keyboardDisabled': 'A state of the agent. The event log lists every event at it.',
  'edge.a11yDescription.default': 'A permitted transition.',
};

/** Four declared handles per node, so routing never waits on a DOM measurement. */
function nodeHandles(width: number, height: number): NodeHandle[] {
  const make = (id: Side, position: Position, x: number, y: number): NodeHandle => ({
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

/** The latest revealed transition of each agent in the scenario, so the dot replays per hop. */
function lastHops(streams: readonly StreamInput[], scenarioId: string | null, revealed: Readonly<Record<string, number>>) {
  const out: Record<Variant, string | null> = { baseline: null, hardened: null };
  if (!scenarioId) return out;
  for (const stream of streams) {
    if (!stream.variant) continue;
    const upTo = revealed[stream.runId] ?? 0;
    for (const event of stream.events) {
      if (event.seq > upTo) break;
      if (event.scenario_id === scenarioId && event.type === 'state.transition') out[stream.variant] = `${stream.runId}:${event.seq}`;
    }
  }
  return out;
}

interface CanvasProps {
  orientation: FlowOrientation;
  explore: boolean;
  fitSignal: number;
}

function FlowCanvas({ orientation, explore, fitSignal }: CanvasProps) {
  const { state } = useArena();
  const ui = useArenaUi();
  const rf = useReactFlow();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const isSm = orientation === 'portrait';

  const live = useMemo(
    () => ({
      streams: state.streams as readonly StreamInput[],
      revealed: state.revealed,
      scenarioId: state.focusedScenarioId,
      stepFrom: state.steps[state.stepIndex - 1]?.lastSeq ?? NO_SEQ,
      solo: ui.solo,
    }),
    [state.streams, state.revealed, state.focusedScenarioId, state.steps, state.stepIndex, ui.solo],
  );
  const frame = useFrameValue(live);
  const map = useMemo(() => deriveMap(frame), [frame]);
  const hops = useMemo(() => lastHops(frame.streams, frame.scenarioId, frame.revealed), [frame]);

  const size = FLOW_NODE[orientation];
  const handles = useMemo(() => nodeHandles(size.width, size.height), [size.width, size.height]);
  const showBaseline = frame.solo !== 'hardened';
  const showHardened = frame.solo !== 'baseline';

  const nodes = useMemo<Node[]>(
    () =>
      STATES.map((id) => {
        const data: FlowNodeData = {
          view: map.nodes[id],
          label: MAP_LABEL(id),
          state: id,
          terminal: isTerminal(id),
          showBaseline,
          showHardened,
          compact: isSm,
          started: id === 'PLANNING' && (map.positions.baseline !== null || map.positions.hardened !== null),
        };
        return {
          id,
          type: 'flow',
          position: flowPosition(id, orientation),
          width: size.width,
          height: size.height,
          measured: { width: size.width, height: size.height },
          handles,
          data,
          draggable: false,
          selectable: false,
          connectable: false,
          focusable: false,
          ariaLabel: STATE_LABEL[id],
        };
      }),
    [map.nodes, map.positions, orientation, isSm, size.width, size.height, handles, showBaseline, showHardened],
  );

  const edges = useMemo<Edge[]>(() => {
    const both = showBaseline && showHardened;
    const reducedMotion = state.reducedMotion;
    const topology: Edge[] = EDGES.map((e) => {
      const sides = edgeSides(e.from, e.to, orientation);
      const data: FlowEdgeData = { layer: 'topology', points: flowRoute(e.from, e.to, orientation) ?? NO_POINTS, current: false, hopKey: null, shift: 0, reducedMotion };
      return {
        id: `topo:${e.id}`,
        type: 'flow',
        source: e.from,
        target: e.to,
        sourceHandle: sides.source,
        targetHandle: sides.target,
        selectable: false,
        focusable: false,
        zIndex: 0,
        data,
      };
    });
    const traced: Edge[] = [];
    for (const view of map.traversed.values()) {
      const sides = edgeSides(view.from, view.to, orientation);
      for (const variant of ['baseline', 'hardened'] as const) {
        if (!view[variant] || (variant === 'baseline' ? !showBaseline : !showHardened)) continue;
        const current = variant === 'baseline' ? view.currentBaseline : view.currentHardened;
        const data: FlowEdgeData = {
          layer: variant,
          points: flowRoute(view.from, view.to, orientation) ?? NO_POINTS,
          current,
          hopKey: current ? hops[variant] : null,
          shift: both ? SHIFT[orientation][variant] : 0,
          reducedMotion,
        };
        traced.push({
          id: `${variant}:${edgeId(view.from, view.to)}`,
          type: 'flow',
          source: view.from,
          target: view.to,
          sourceHandle: sides.source,
          targetHandle: sides.target,
          selectable: false,
          focusable: false,
          zIndex: current ? 2 : 1,
          data,
        });
      }
    }
    return [...topology, ...traced];
  }, [map.traversed, orientation, hops, showBaseline, showHardened, state.reducedMotion]);

  // The whole map always fits its pane; it refits when the pane or the orientation changes.
  useEffect(() => {
    if (width === 0 || height === 0) return;
    void rf.fitBounds(flowBounds(orientation), { padding: 0, duration: 0 });
  }, [rf, orientation, width, height, fitSignal]);

  const requestRef = useRef(ui.requestLedgerAt);
  useEffect(() => {
    requestRef.current = ui.requestLedgerAt;
  });

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      connectionMode={ConnectionMode.Loose}
      forceColorMode="light"
      minZoom={0.3}
      maxZoom={1.4}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      edgesFocusable={false}
      nodesFocusable={false}
      panOnDrag={isSm ? explore : true}
      zoomOnPinch={isSm ? explore : true}
      zoomOnScroll={false}
      panOnScroll={false}
      zoomOnDoubleClick={false}
      preventScrolling={isSm ? explore : false}
      onNodeClick={(_, node) => requestRef.current(node.id as State)}
      attributionPosition="bottom-left"
      ariaLabelConfig={ARIA}
      proOptions={{ hideAttribution: false }}
    >
      <Background id="flow-dots" variant={BackgroundVariant.Dots} gap={22} size={1.6} color="var(--line-strong)" />
    </ReactFlow>
  );
}

function ZoomControls({ onFit }: { onFit: () => void }) {
  const rf = useReactFlow();
  const { state } = useArena();
  const ms = state.reducedMotion ? 0 : 160;
  const key = 'hover-surface text-ink-secondary grid size-9 place-items-center rounded-full pointer-coarse:size-11';
  return (
    <div role="group" aria-label="Map zoom" className="bg-surface border-line shadow-control flex items-center rounded-full border p-0.5">
      <button type="button" className={key} aria-label="Zoom out" onClick={() => void rf.zoomOut({ duration: ms })}>
        <ZoomOut size={16} aria-hidden="true" />
      </button>
      <button type="button" className={key} aria-label="Fit the whole map" onClick={onFit}>
        <Maximize2 size={15} aria-hidden="true" />
      </button>
      <button type="button" className={key} aria-label="Zoom in" onClick={() => void rf.zoomIn({ duration: ms })}>
        <ZoomIn size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function Legend() {
  return (
    <ul className="type-caption text-ink-secondary flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Map legend">
      <li className="flex items-center gap-1.5">
        <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true">
          <path d="M1 4h24" stroke="var(--rose)" strokeWidth="2.25" strokeDasharray="7 5" strokeLinecap="round" />
        </svg>
        Naive v1 path
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true">
          <path d="M1 4h24" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        Hardened v2 path
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true">
          <path d="M1 4h24" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Not taken
      </li>
    </ul>
  );
}

/**
 * The State Flow Map: every permitted state as a white card on a porcelain dot grid, the resting
 * topology at 12%, and only the paths each agent actually took in the focused scenario, coral and
 * dashed for Naive v1, emerald and solid for Hardened v2.
 */
export function StateFlowMap() {
  const { state } = useArena();
  const ui = useArenaUi();
  const isMd = useIsMd();
  const [mounted, setMounted] = useState(false);
  const [explore, setExplore] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const orientation: FlowOrientation = isMd ? 'landscape' : 'portrait';
  // The canvas renders in a transition: React slices its first render, so switching to the map
  // does not add the canvas to the commit that swaps the stage.
  useEffect(() => startTransition(() => setMounted(true)), []);
  const fit = useCallback(() => setFitSignal((n) => n + 1), []);

  const positions = useMemo(() => {
    const out: Record<Variant, State | null> = { baseline: null, hardened: null };
    const id = state.focusedScenarioId;
    if (!id) return out;
    for (const stream of state.streams) {
      if (!stream.variant) continue;
      const upTo = state.revealed[stream.runId] ?? 0;
      let at: State | null = null;
      for (const event of stream.events) {
        if (event.seq > upTo) break;
        if (event.scenario_id !== id) continue;
        at ??= 'PLANNING';
        if (event.type === 'state.transition') at = event.to_state;
      }
      out[stream.variant] = at;
    }
    return out;
  }, [state.streams, state.revealed, state.focusedScenarioId]);

  return (
    <section aria-label="State Flow Map" className="card flex flex-col overflow-hidden">
      <ReactFlowProvider>
        <div className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-3">
          {state.paired && (
            <Segmented<Solo> label="Paths shown" value={ui.solo} options={SOLO_OPTIONS} onChange={ui.setSolo} />
          )}
          <Legend />
          <div className="ml-auto flex items-center gap-2">
            {!isMd && (
              <button
                type="button"
                aria-pressed={explore}
                onClick={() => setExplore((on) => !on)}
                className={`btn btn-secondary !h-9 pointer-coarse:!h-11 ${explore ? '!text-indigo-ink' : ''}`}
              >
                <Hand size={15} aria-hidden="true" />
                {explore ? 'Done' : 'Pan & zoom'}
              </button>
            )}
            <ZoomControls onFit={fit} />
          </div>
        </div>
        <div
          className="flow-map relative aspect-(--flow-aspect-sm) min-h-0 w-full md:aspect-(--flow-aspect-md)"
          style={ASPECT}
          data-explore={isMd ? true : explore}
          data-testid="state-flow-canvas"
        >
          {/* React Flow sizes to 100% of its parent; an inset box gives it a definite height. */}
          <div className="absolute inset-0">
            {mounted && <FlowCanvas key={orientation} orientation={orientation} explore={explore} fitSignal={fitSignal} />}
          </div>
        </div>
      </ReactFlowProvider>
      <footer className="border-line type-caption text-ink-secondary flex flex-wrap items-center gap-x-5 gap-y-1 border-t px-4 py-3">
        <span className="type-data-strong text-ink-primary">{state.focusedScenarioId ?? '—'}</span>
        {(['baseline', 'hardened'] as const)
          .filter((v) => state.streams.some((s) => s.variant === v))
          .map((variant) => (
            <span key={variant} className="inline-flex items-center gap-1.5">
              <AgentMark variant={variant} />
              {variant === 'baseline' ? 'Naive v1' : 'Hardened v2'} is at{' '}
              <strong className="text-ink-primary font-semibold">{positions[variant] ? STATE_LABEL[positions[variant]] : 'the start'}</strong>
            </span>
          ))}
        <span className="text-ink-tertiary ml-auto hidden md:inline">Click a state to open its events in the trace.</span>
      </footer>
    </section>
  );
}
