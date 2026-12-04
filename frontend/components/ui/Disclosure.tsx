'use client';

import { AnimatePresence, m } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

interface DisclosureProps {
  /** Header text. */
  label: ReactNode;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
  /** Extra text at the right edge of the header, in data type. */
  summary?: ReactNode;
  className?: string;
}

const REVEAL = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } as const;
const HIDE = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } as const;

/**
 * A 32px row (44px on coarse pointers) with a chevron that turns 90 degrees by transform. The
 * content reveals with the ledger-row motion: `clip-path` and `opacity`, 240ms in and 180ms out.
 */
export function Disclosure({ label, open, onToggle, children, summary, className = '' }: DisclosureProps) {
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onToggle(!open)}
        className={`type-caption hover-surface flex min-h-8 w-full items-center gap-2 rounded-sm px-1 text-left pointer-coarse:min-h-11 ${
          open ? 'text-ink-primary' : 'text-ink-secondary'
        }`}
      >
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="shrink-0 transition-transform duration-[140ms] ease-[var(--ease-snap)]"
          style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}
        />
        <span className="min-w-0 flex-1">{label}</span>
        {summary && <span className="type-micro text-ink-tertiary shrink-0">{summary}</span>}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            id={id}
            key="content"
            initial={{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }}
            animate={{ clipPath: 'inset(0 0 0% 0)', opacity: 1, transition: REVEAL }}
            exit={{ clipPath: 'inset(0 0 100% 0)', opacity: 0, transition: HIDE }}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
