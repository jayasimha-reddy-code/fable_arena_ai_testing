'use client';

import { AnimatePresence, m } from 'motion/react';
import { ArrowLeftRight, ArrowRight, Check, ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { HISTORY_LABEL, type RunHistoryEntry } from '@/lib/history';
import { pairedLaunches } from '@/lib/report-model';

const IN = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } as const;

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const href = (base: string, hard: string) => `/diff?base=${encodeURIComponent(base)}&hard=${encodeURIComponent(hard)}`;

/**
 * "Switch Run Pair": every paired launch stored on this device, plus two run-id inputs for runs
 * launched elsewhere. The API cannot list runs, so this device's history is the only list there is.
 */
export function RunPairSwitcher({
  history,
  base,
  hard,
}: {
  history: readonly RunHistoryEntry[];
  base: string | null;
  hard: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [baseDraft, setBaseDraft] = useState('');
  const [hardDraft, setHardDraft] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const pairs = pairedLaunches(history);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (b: string, h: string) => {
    setOpen(false);
    router.push(href(b, h), { scroll: false });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (baseDraft.trim() && hardDraft.trim()) go(baseDraft.trim(), hardDraft.trim());
  };

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="btn btn-secondary pointer-coarse:!h-11"
      >
        <ArrowLeftRight size={16} aria-hidden="true" />
        Switch Run Pair
        <ChevronDown size={15} aria-hidden="true" className="transition-transform duration-[140ms]" style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            id={menuId}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0, transition: IN }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            className="bg-surface border-line shadow-raised absolute top-full right-0 z-40 mt-2 flex w-[min(400px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border"
          >
            <div className="border-line border-b px-4 py-3">
              <p className="type-label text-ink-primary">Paired runs {HISTORY_LABEL}</p>
            </div>
            {pairs.length === 0 ? (
              <p className="type-caption text-ink-secondary px-4 py-3">No paired runs are stored on this device yet.</p>
            ) : (
              <ul className="max-h-72 overflow-y-auto py-1">
                {pairs.map(({ primary, partner }) => {
                  const current = primary.run_id === base && partner.run_id === hard;
                  return (
                    <li key={primary.run_id}>
                      <button
                        type="button"
                        onClick={() => go(primary.run_id, partner.run_id)}
                        className="hover-surface flex w-full items-center gap-3 px-4 py-2.5 text-left"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="type-data-strong text-ink-primary">
                            {primary.run_id} vs {partner.run_id}
                          </span>
                          <span className="type-caption text-ink-secondary">
                            seed {primary.seed} · {primary.mode}
                            {primary.mutation ? ` · ${primary.mutation.ops.length} mutation ops` : ''}
                            {primary.chaos_rate > 0 ? ` · chaos ${Math.round(primary.chaos_rate * 100)}%` : ''}
                            {primary.launched_at ? ` · ${when(primary.launched_at)}` : ''}
                          </span>
                        </span>
                        {primary.aggregate !== undefined && partner.aggregate !== undefined ? (
                          <span className="type-data inline-flex shrink-0 items-center gap-1">
                            <span className="text-rose-ink">{primary.aggregate.toFixed(3)}</span>
                            <ArrowRight size={13} aria-label="to" className="text-ink-tertiary" />
                            <span className="text-emerald-ink">{partner.aggregate.toFixed(3)}</span>
                          </span>
                        ) : (
                          <span className="type-caption text-ink-tertiary shrink-0">not finished here</span>
                        )}
                        {current && <Check size={16} aria-label="Showing" className="text-indigo-ink shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <form onSubmit={submit} className="border-line bg-surface-sunken flex flex-col gap-2 border-t px-4 py-3">
              <p className="type-label text-ink-primary">Or enter two run IDs</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="type-caption text-ink-secondary">Naive v1 run</span>
                  <input className="input" value={baseDraft} onChange={(e) => setBaseDraft(e.target.value)} placeholder="run-0001" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-caption text-ink-secondary">Hardened v2 run</span>
                  <input className="input" value={hardDraft} onChange={(e) => setHardDraft(e.target.value)} placeholder="run-0002" />
                </label>
              </div>
              <button type="submit" className="btn btn-primary !h-9 self-end" disabled={!baseDraft.trim() || !hardDraft.trim()}>
                Compare these runs
              </button>
            </form>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
