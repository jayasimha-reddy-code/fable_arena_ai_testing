'use client';

import { m } from 'motion/react';
import { createContext, use, useMemo, type ReactNode } from 'react';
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
 * `?lattice=1` at md and lg: the run bar expands into a 240px live lattice band. It reveals with a
 * clip-path wipe; pointer craft stays on the landing sculpture, so the band is a data display.
 */
export function ArenaLatticeBand() {
  const ui = useArenaUi();
  const isMd = useIsMd();
  const lattice = useArenaLattice();
  if (!ui.latticeOpen || !isMd) return null;
  return (
    <m.div
      initial={{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
      animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1 }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
      className="border-line bg-surface h-60 border-b"
    >
      <StressLattice grid={lattice.grid} state={lattice.state} playhead={lattice.playhead} className="h-full !border-0" />
    </m.div>
  );
}
