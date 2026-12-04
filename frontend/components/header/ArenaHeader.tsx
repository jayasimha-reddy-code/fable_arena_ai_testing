'use client';

import { m } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useArena, useArenaUi } from '@/components/arena/ArenaContext';
import { useArenaLattice } from '@/components/lattice/ArenaLattice';
import { Message } from '@/components/ui/Message';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useLaunch } from '@/hooks/useLaunch';
import type { IntegrityChip } from '@/lib/chips';
import { HISTORY_LABEL } from '@/lib/history';
import { ChipIcon, DockedHeaderFrame, IntegrityChipButton, StatusPill, chipToneWord } from './DockedHeader';
import { StrainStrip } from './StrainStrip';

type OpenChip = IntegrityChip['id'] | 'all' | null;

const ICON = { size: 15, 'aria-hidden': true } as const;

function ChipDetail({ chip }: { chip: IntegrityChip }) {
  const { state, actions } = useArena();
  return (
    <div className="flex flex-col gap-1">
      <p className="type-data-strong flex items-center gap-1.5">
        <ChipIcon tone={chip.tone} size={15} />
        {chip.id} <span className="text-ink-secondary font-sans text-[13px] font-semibold">{chipToneWord(chip)}</span>{' '}
        {chip.value}
      </p>
      <p className="type-body-prose text-ink-secondary !text-sm !leading-5">
        <Message text={chip.summary} />
      </p>
      {chip.detail.length > 0 && (
        <ul className="type-micro text-ink-secondary flex flex-col gap-0.5">
          {chip.detail.map((line) => (
            <li key={line} className="break-all">
              {line}
            </li>
          ))}
        </ul>
      )}
      {chip.id === 'P5' && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            className="btn btn-secondary !h-8"
            disabled={state.verify.status === 'starting' || state.verify.status === 'running' || !state.runStarted}
            onClick={() => void actions.verifyReplay()}
          >
            <RotateCcw {...ICON} />
            Verify replay
          </button>
          <span className="type-caption text-ink-tertiary">
            {state.verify.status === 'running'
              ? 'New runs are replaying with identical parameters.'
              : state.verify.status === 'error'
                ? state.verify.message
                : `Starts new runs with the same seed and config, then compares hashes ${HISTORY_LABEL}.`}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * The arena's run bar: strain strip, run identity, the polite status pill, the four P5-P8 chips
 * with an inline detail row, Lattice, Re-run and Compare. Routes live in the floating nav.
 */
export function ArenaHeader() {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const { launch, status, error } = useLaunch();
  const isMd = useIsMd();
  const lattice = useArenaLattice();
  const [open, setOpen] = useState<OpenChip>(null);
  const toggle = (id: OpenChip) => setOpen((current) => (current === id ? null : id));

  const identity = state.runStarted
    ? `seed ${state.runStarted.seed} · ${state.paired ? 'paired' : state.runStarted.agent_variant} · ${state.runStarted.mode}`
    : state.runIds.join(' · ');
  const activeChip = state.chips.find((c) => c.id === open);
  const diffHref = state.variantRunIds.baseline && state.variantRunIds.hardened
    ? `/diff?base=${encodeURIComponent(state.variantRunIds.baseline)}&hard=${encodeURIComponent(state.variantRunIds.hardened)}`
    : '/diff';

  const failure = error ? (
    <p role="alert" className="border-line bg-rose-tint text-rose-ink type-caption border-t px-3 py-2 md:px-4">
      <Message text={error.message} />
    </p>
  ) : null;

  const detail = open ? (
    <m.div
      id="integrity-detail"
      initial={{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
      animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1 }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
      className="border-line bg-surface-sunken border-t px-3 py-3 md:px-4"
    >
      {open === 'all' && (
        <div className="mb-3 flex flex-wrap gap-2 md:hidden">
          {state.chips.map((chip) => (
            <IntegrityChipButton key={chip.id} chip={chip} expanded={false} onToggle={() => setOpen(chip.id)} />
          ))}
        </div>
      )}
      {open === 'all' ? (
        <ul className="flex flex-col gap-3 md:hidden">
          {state.chips.map((chip) => (
            <li key={chip.id}>
              <ChipDetail chip={chip} />
            </li>
          ))}
        </ul>
      ) : null}
      {activeChip && <div className={open === 'all' ? 'hidden md:block' : undefined}><ChipDetail chip={activeChip} /></div>}
    </m.div>
  ) : null;

  return (
    <DockedHeaderFrame
      detail={<>{detail}{failure}</>}
      compact={
        <button
          type="button"
          aria-expanded={open !== null}
          aria-controls="integrity-detail"
          onClick={() => toggle('all')}
          className="btn btn-secondary !h-8 !min-h-8 !px-3 pointer-coarse:!min-h-11"
        >
          Integrity
          {open ? <ChevronUp {...ICON} /> : <ChevronDown {...ICON} />}
        </button>
      }
    >
      <span className="hidden shrink-0 md:block">
        <StrainStrip state={lattice.state} />
      </span>
      <p className="type-data text-ink-secondary hidden min-w-0 shrink truncate lg:block" title={identity}>{identity}</p>
      <StatusPill text={state.statusText} tone={state.tone} />
      <div className="hidden shrink-0 items-center gap-1 md:flex">
        {state.chips.map((chip) => (
          <IntegrityChipButton
            key={chip.id}
            chip={chip}
            compactValue
            expanded={open === chip.id}
            onToggle={() => toggle(chip.id)}
          />
        ))}
      </div>
      <div className="ml-auto hidden shrink-0 items-center gap-2 md:flex">
        <button
          type="button"
          aria-pressed={ui.latticeOpen}
          onClick={ui.toggleLattice}
          className={`btn btn-ghost ${ui.latticeOpen ? '!text-indigo-ink' : ''}`}
        >
          <Orbit {...ICON} />
          Lattice
        </button>
        {isMd && (
          <button
            type="button"
            aria-pressed={ui.panel !== 'closed'}
            aria-controls="ledger-panel"
            onClick={(event) => {
              ui.panelTrigger.current = event.currentTarget;
              ui.togglePanel();
            }}
            className="btn btn-ghost lg:hidden"
          >
            {ui.panel === 'closed' ? <PanelRightOpen {...ICON} /> : <PanelRightClose {...ICON} />}
            Ledger
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary !h-8"
          disabled={status === 'starting' || !state.runStarted}
          onClick={() => {
            const request = actions.rerunRequest();
            if (request) void launch(request);
          }}
        >
          {status === 'starting' ? (
            <LoaderCircle {...ICON} className="animate-spin" />
          ) : (
            <RotateCcw {...ICON} />
          )}
          {status === 'starting' ? 'Starting' : 'Re-run'}
        </button>
        {state.canDiff ? (
          <Link href={diffHref} className="btn btn-primary !h-8">
            Compare
            <ArrowRight {...ICON} />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            title="The comparison report is available once both runs have finished."
            className="btn btn-primary !h-8"
          >
            Compare
            <ArrowRight {...ICON} />
            <span className="sr-only"> (available once both runs have finished)</span>
          </button>
        )}
      </div>
    </DockedHeaderFrame>
  );
}
