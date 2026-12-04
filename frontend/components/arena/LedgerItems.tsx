'use client';

import { AnimatePresence, m } from 'motion/react';
import { Braces, Check, Copy } from 'lucide-react';
import { memo, useId, useState } from 'react';
import { inspectorFields, type Field, type LedgerGroup, type LedgerRow, type Outcome } from '@/lib/ledger-model';
import { OutcomeIcon, VerdictIcon } from '@/components/ui/StatusIcons';
import type { Variant } from '@/lib/map-model';
import { humanSummary } from '@/lib/story-model';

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
  raw: boolean;
  onRaw: (key: string) => void;
  /** Under reduced motion the block appears and disappears at once. */
  instant: boolean;
}

/**
 * The expanded row: a key/value inspector on `surface-sunken`. It opens in place, revealed with
 * `clip-path` and `opacity` (240ms in, 180ms out); nothing opens over the ledger.
 */
function Inspector({ id, row, currency, raw, onRaw, instant }: InspectorProps) {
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
        <button type="button" className="btn btn-ghost" aria-pressed={raw} onClick={() => onRaw(row.key)}>
          <Braces size={14} aria-hidden="true" />
          {raw ? 'Hide raw JSON' : 'Raw JSON'}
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
  raw: boolean;
  showVariants: boolean;
  currency: string;
  instant: boolean;
  onToggle: (key: string) => void;
  onRaw: (key: string) => void;
}

const ICON_KEY =
  'hover-surface text-ink-tertiary grid size-8 shrink-0 place-items-center rounded-full hover:text-ink-primary pointer-coarse:size-11';

/**
 * One persisted event in two lines: what happened in plain English, then seq, turn, the event
 * type and its P badge. Raw JSON and Copy are one click away at the right. The row at the
 * playhead carries an indigo tint.
 */
function LedgerRowViewImpl({ row, expanded, raw, showVariants, currency, instant, onToggle, onRaw }: RowProps) {
  const detailId = useId();
  const [copied, setCopied] = useState(false);
  const { event } = row;
  const copy = () => {
    void navigator.clipboard?.writeText(JSON.stringify(event, null, 2)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  };
  return (
    <div data-row-key={row.key} data-current={row.current} data-node={row.node}>
      <div
        className={`border-line flex h-14 items-center gap-1 border-b pr-2 pointer-coarse:h-16 ${
          row.current ? 'bg-indigo-tint' : expanded ? 'bg-surface-sunken' : 'bg-surface'
        }`}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? detailId : undefined}
          onClick={() => onToggle(row.key)}
          className="flex h-full min-w-0 flex-1 flex-col justify-center gap-0.5 pl-3 text-left"
        >
          <span className="flex min-w-0 items-center gap-2">
            {showVariants && row.variant ? <VariantMark variant={row.variant} /> : null}
            <span className="type-caption text-ink-primary truncate font-semibold">{humanSummary(event, currency)}</span>
          </span>
          <span className="type-micro text-ink-tertiary flex min-w-0 items-center gap-2">
            <span>seq {event.seq}</span>
            <span>t{event.turn ?? '\u2014'}</span>
            <span className="truncate">{event.type}</span>
            {row.unlisted && <span className="bg-amber-tint text-amber-ink h-4 rounded-xs px-1">unlisted</span>}
            <VerdictBadge row={row} />
          </span>
        </button>
        <button type="button" className={ICON_KEY} aria-label={`Raw JSON of event ${event.seq}`} aria-pressed={raw} onClick={() => onRaw(row.key)}>
          <Braces size={15} aria-hidden="true" />
        </button>
        <button type="button" className={ICON_KEY} aria-label={copied ? 'Copied' : `Copy event ${event.seq} as JSON`} onClick={copy}>
          {copied ? <Check size={15} className="text-emerald-ink" aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <Inspector key="inspector" id={detailId} row={row} currency={currency} raw={raw} onRaw={onRaw} instant={instant} />
        )}
      </AnimatePresence>
    </div>
  );
}

export const LedgerRowView = memo(LedgerRowViewImpl);