'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { State } from '@/lib/events';
import { collectEffects, type Solo, type StreamInput, type Variant } from '@/lib/map-model';
import { STEP_MS, type Speed } from '@/lib/playhead';
import type { Dot } from './FsmEdge';
import type { Ring } from './FsmNode';

export interface MapEffectsInput {
  streams: readonly StreamInput[];
  revealed: Readonly<Record<string, number>>;
  stepIndex: number;
  scenarioId: string | null;
  solo: Solo;
  speed: Speed;
  reducedMotion: boolean;
}

export interface EdgeDots {
  baseline?: Dot;
  hardened?: Dot;
}

export interface MapEffects {
  rings: ReadonlyMap<State, Ring>;
  /** Latest dot per edge and variant. Each carries a key, so a repeat transition restarts it. */
  dots: ReadonlyMap<string, EdgeDots>;
  /** The node an agent last arrived at during playback, per arrival. */
  pops: ReadonlyMap<State, string>;
  /** The variant that moved most recently, for the camera to follow. */
  lastMoved: Variant | null;
  clearRing: (node: State, key: string) => void;
}

/** Signal dot travel time: min(240ms, 0.75 x the step duration). */
export const dotMs = (speed: Speed): number => Math.min(240, 0.75 * STEP_MS[speed]);

const EMPTY_RINGS: ReadonlyMap<State, Ring> = new Map();
const EMPTY_DOTS: ReadonlyMap<string, EdgeDots> = new Map();
const EMPTY_POPS: ReadonlyMap<State, string> = new Map();

/**
 * One-shot map effects. Every animation has a cause and an end: an effect is owed only for events
 * revealed by the playhead moving forward within a step or onto the next one. A seek (backward,
 * or forward by more than one step) owes nothing, so scrubbing never replays rings and dots.
 * Under reduced motion nothing fires; the node fill, badges and ledger carry the information.
 */
export function useMapEffects(input: MapEffectsInput): MapEffects {
  const { streams, revealed, stepIndex, scenarioId, solo, speed, reducedMotion } = input;
  const [rings, setRings] = useState(EMPTY_RINGS);
  const [dots, setDots] = useState(EMPTY_DOTS);
  const [pops, setPops] = useState(EMPTY_POPS);
  const [lastMoved, setLastMoved] = useState<Variant | null>(null);
  const previous = useRef<{ stepIndex: number; revealed: Readonly<Record<string, number>>; scenarioId: string | null } | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { stepIndex, revealed, scenarioId };
    if (!before) return;
    if (reducedMotion) {
      setRings(EMPTY_RINGS);
      setDots(EMPTY_DOTS);
      return;
    }
    const delta = stepIndex - before.stepIndex;
    if (delta < 0 || delta > 1) {
      // A seek: drop whatever is mid-flight and owe nothing for the skipped steps.
      setRings(EMPTY_RINGS);
      setDots(EMPTY_DOTS);
      return;
    }

    const fx = collectEffects({ streams, scenarioId, from: before.revealed, to: revealed, solo });
    if (fx.strikes.length > 0) {
      setRings((current) => {
        const next = new Map(current);
        // One ring per node: a new strike replaces the old one, which restarts it from the
        // beginning. `collectEffects` already merged simultaneous strikes into the more severe.
        for (const strike of fx.strikes) next.set(strike.node, { key: strike.key, severity: strike.severity });
        return next;
      });
    }
    if (fx.hops.length > 0) {
      setLastMoved(fx.hops[fx.hops.length - 1]!.variant);
      setPops((current) => {
        const next = new Map(current);
        for (const hop of fx.hops) next.set(hop.edge.split('->')[1] as State, hop.key);
        return next;
      });
      if (speed !== 16) {
        const ms = dotMs(speed);
        setDots((current) => {
          const next = new Map(current);
          for (const hop of fx.hops) {
            next.set(hop.edge, { ...next.get(hop.edge), [hop.variant]: { key: hop.key, ms } });
          }
          return next;
        });
      }
    }
  }, [streams, revealed, stepIndex, scenarioId, solo, speed, reducedMotion]);

  const clearRing = useCallback((node: State, key: string) => {
    setRings((current) => {
      if (current.get(node)?.key !== key) return current;
      const next = new Map(current);
      next.delete(node);
      return next;
    });
  }, []);

  return { rings, dots, pops, lastMoved, clearRing };
}
