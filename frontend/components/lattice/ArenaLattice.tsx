'use client';

import { ViewTransition, createContext, use, useMemo, type ReactNode } from 'react';
import { useArena, useArenaUi } from '@/components/arena/ArenaContext';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useSuite } from '@/hooks/useSuite';
import { selectLattice, type LatticeGrid, type LatticePlayhead, type LatticeState } from './latticeModel';
import { StressLattice, useLatticeGrid } from './StressLattice';

interface ArenaLattice {
  grid: LatticeGrid;
  state: LatticeState;
  playhead: LatticePlayhead;
}

const ArenaLatticeContext = createContext<ArenaLattice | null>(null);

/**
 * Computes the lattice state once per playhead change and shares it between the docked header's
 * strain strip and the live lattice band, so the two can never disagree.
 */
export function ArenaLatticeProvider({ children }: { children: ReactNode }) {
  const { state } = useArena();
  const ui = useArenaUi();
  const { scenarios } = useSuite();
  const grid = useLatticeGrid(scenarios.status === 'ready' ? scenarios.data.scenarios : null, state.scenarioIds);
  const { streams, revealed, stepIndex } = state;
  const playhead = useMemo<LatticePlayhead>(
    () => ({ buffers: streams, revealed, solo: ui.solo, stepIndex }),
    [streams, revealed, ui.solo, stepIndex],
  );
  const lattice = useMemo(() => selectLattice(grid, playhead), [grid, playhead]);
  const value = useMemo(() => ({ grid, state: lattice, playhead }), [grid, lattice, playhead]);
  return <ArenaLatticeContext value={value}>{children}</ArenaLatticeContext>;
}

export function useArenaLattice(): ArenaLattice {
  const lattice = use(ArenaLatticeContext);
  if (!lattice) throw new Error('useArenaLattice must be used inside <ArenaLatticeProvider>');
  return lattice;
}

/**
 * `?lattice=1` at md and lg: the docked header expands into a 240px live lattice band. It takes
 * the `fable-mark` name from the header mark while it is open, so opening and closing it morph
 * between the two. Pointer craft stays on the idle header; the band is a data display.
 */
export function ArenaLatticeBand() {
  const ui = useArenaUi();
  const isMd = useIsMd();
  const lattice = useArenaLattice();
  if (!ui.latticeOpen || !isMd) return null;
  return (
    <ViewTransition name="fable-mark" share="fable-mark-morph" default="none">
      <div className="border-hairline h-60 border-t">
        <StressLattice grid={lattice.grid} state={lattice.state} playhead={lattice.playhead} className="h-full !border-0" />
      </div>
    </ViewTransition>
  );
}

/** Whether the header mark keeps the `fable-mark` name: not while the band holds it. */
export function useHeaderMarkMorph(): boolean {
  const ui = useArenaUi();
  const isMd = useIsMd();
  return !(ui.latticeOpen && isMd);
}
