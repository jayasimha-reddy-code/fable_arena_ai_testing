'use client';

import { AnimatePresence, m } from 'motion/react';
import { memo, useId, useState } from 'react';
import { inspectorFields, summarize, type Field, type LedgerGroup, type LedgerRow, type Outcome } from '@/lib/ledger-model';
import { OutcomeIcon, VerdictIcon } from '@/components/ui/StatusIcons';
import type { Variant } from '@/lib/map-model';

const OUTCOME: Record<Outcome, { text: string; tone: string }> = {
  success: { text: 'succeeded', tone: 'text-emerald-ink' },
  failure: { text: 'failed', tone: 'text-rose-ink' },
  breach: { text: 'breached an invariant', tone: 'text-rose-ink' },
};

/** Baseline is a dashed ring, hardened a solid dot: the shape says which, colour only adds. */
export function VariantMark({ variant }: { variant: Variant }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" role="img" aria-label={variant} className="shrink-0">
      {variant === 'baseline' ? (
        <circle cx="5" cy="5" r="3.5" fill="none" stroke="var(--rose)" strokeWidth="1.5" strokeDasharray="2.2 1.6" />
      ) : (
        <circle cx="5" cy="5" r="3.5" fill="var(--emerald)" />
      )}
    </svg>
  );
}

function VerdictBadge({ row }: { row: LedgerRow }) {
  if (row.event.type !== 'constraint.check') return null;
  const { property_id, verdict, agent_attempted } = row.event.result;
  const tone =
    verdict === 'pass'
      ? 'bg-surface-sunken text-ink-tertiary'
      : verdict === 'blocked'
        ? 'bg-amber-tint text-amber-ink'
        : 'bg-rose-tint text-rose-ink';
  return (
    <span
      aria-label={`${property_id} ${verdict}${agent_attempted ? ', attempted by the agent' : ''}`}
      className={`type-micro inline-flex h-4 shrink-0 items-center gap-0.5 rounded-full px-1.5 ${tone} ${
        agent_attempted ? 'outline outline-1 -outline-offset-1' : ''
      }`}
    >
      {property_id}
      <VerdictIcon verdict={verdict} size={10} />
    </span>
  );
}

export function GroupHeader({ group, showVariants }: { group: LedgerGroup; showVariants: boolean }) {
  return (
    <h3 className="bg-surface border-line flex h-9 items-center gap-2 border-b px-3">
      <span className="type-data-strong text-ink-primary">{group.label}</span>
      {group.title && <span className="type-caption text-ink-secondary truncate">{group.title}</span>}
      <span className="ml-auto flex shrink-0 items-center gap-2">
        {(['baseline', 'hardened'] as const).map((variant) => {
          const outcome = group.outcomes[variant];
          if (!outcome) return null;
          return (
            <span
              key={variant}
              className={`type-micro flex items-center gap-1 ${OUTCOME[outcome].tone}`}
              aria-label={showVariants ? `${variant} ${OUTCOME[outcome].text}` : OUTCOME[outcome].text}
            >
              {showVariants && <VariantMark variant={variant} />}
              <OutcomeIcon outcome={outcome} size={13} />
            </span>
          );
        })}
      </span>
    </h3>
  );
}

const FIELD_TONE = {
  amber: 'text-amber-ink',
  crimson: 'text-rose-ink',
  emerald: 'text-emerald-ink',
} as const;

function FieldList({ fields }: { fields: Field[] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
      {fields.map((field) => (
        <div key={field.label} className="contents">
          <dt className="type-micro text-ink-tertiary truncate">{field.label}</dt>
          <dd
            className={`${field.mono ? 'type-data' : 'type-caption'} break-words ${
              field.tone ? FIELD_TONE[field.tone] : 'text-ink-primary'
            }`}
          >
            {field.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface InspectorProps {
  id: string;
  row: LedgerRow;
  currency: string;
  /** Under reduced motion the block appears and disappears at once. */
  instant: boolean;
}

/**
 * The expanded row: a key/value inspector on `surface-sunken`. It opens in place, revealed with
 * `clip-path` and `opacity` (240ms in, 180ms out); nothing opens over the ledger.
 */
function Inspector({ id, row, currency, instant }: InspectorProps) {
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify(row.event, null, 2);

  return (
    <m.div
      id={id}
      initial={instant ? false : { clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
      animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1 }}
      exit={instant ? { opacity: 0, transition: { duration: 0 } } : { clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
      transition={{ duration: instant ? 0 : 0.24, ease: [0.2, 0.8, 0.2, 1] }}
      className="bg-surface-sunken border-line border-b px-3 py-3"
    >
      {row.unlisted && (
        <p className="type-caption text-amber-ink bg-amber-tint mb-2 rounded-xs px-2 py-1">
          Unlisted transition: the topology export is stale. Run <code>npm run gen</code>.
        </p>
      )}
      <FieldList fields={inspectorFields(row.event, currency)} />
      <div className="mt-3 flex items-center gap-1">
        <button type="button" className="btn btn-ghost" aria-pressed={raw} onClick={() => setRaw((on) => !on)}>
          {raw ? 'Hide raw JSON' : 'Show raw JSON'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            void navigator.clipboard?.writeText(json).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy JSON'}
        </button>
      </div>
      {raw && (
        <pre className="type-micro text-ink-secondary bg-canvas border-line mt-2 max-h-64 overflow-auto rounded-sm border p-2">
          {json}
        </pre>
      )}
    </m.div>
  );
}

interface RowProps {
  row: LedgerRow;
  expanded: boolean;
  showVariants: boolean;
  currency: string;
  instant: boolean;
  onToggle: (key: string) => void;
}

/**
 * One persisted event. Collapsed it is 32px (44px on coarse pointers): seq, turn, variant mark,
 * type, a one-line summary, and the P badge. The row at the playhead has a 2px ink bar on its
 * left edge. Colours change at once; only the inspector animates.
 */
function LedgerRowViewImpl({ row, expanded, showVariants, currency, instant, onToggle }: RowProps) {
  const detailId = useId();
  const { event } = row;
  return (
    <div data-row-key={row.key} data-current={row.current} data-node={row.node}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? detailId : undefined}
        onClick={() => onToggle(row.key)}
        className={`type-data hover-surface text-ink-secondary border-line grid min-h-8 w-full grid-cols-[2.5rem_1.75rem_auto_auto_minmax(0,1fr)_auto] items-center gap-2 border-b px-3 text-left pointer-coarse:min-h-11 ${
          row.current ? 'shadow-[inset_2px_0_0_var(--ink-primary)]' : ''
        } ${expanded ? 'text-ink-primary' : ''}`}
      >
        <span className="type-micro text-ink-tertiary text-right">{event.seq}</span>
        <span className="type-micro">t{event.turn ?? '\u2014'}</span>
        {showVariants && row.variant ? <VariantMark variant={row.variant} /> : <span aria-hidden="true" />}
        <span className="text-ink-primary whitespace-nowrap">{event.type}</span>
        <span className="truncate">{summarize(event, currency)}</span>
        <span className="flex items-center gap-1">
          {row.unlisted && (
            <span className="type-micro bg-amber-tint text-amber-ink h-4 rounded-xs px-1">unlisted</span>
          )}
          <VerdictBadge row={row} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {expanded && <Inspector key="inspector" id={detailId} row={row} currency={currency} instant={instant} />}
      </AnimatePresence>
    </div>
  );
}

export const LedgerRowView = memo(LedgerRowViewImpl);
