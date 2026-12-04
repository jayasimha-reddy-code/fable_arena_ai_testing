'use client';

import { AnimatePresence, m } from 'motion/react';
import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface SlideOverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** One plain line under the title. */
  description?: string;
  icon?: LucideIcon;
  /** Tint classes for the icon tile, from one color family. */
  iconTone?: string;
  id?: string;
  children: ReactNode;
}

const ENTER = { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 } as const;
const EXIT = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } as const;

/**
 * A right-hand slide-over panel. It is non-modal: the arena keeps playing and stays interactive
 * behind it, so there is no scrim. In the arena it opens under the race bar (--arena-bar), so the
 * transport and the report button stay reachable. Esc closes it and focus returns to whatever opened it. It
 * enters on `transform` and `opacity` only.
 */
export function SlideOver({ open, onClose, title, description, icon: Icon, iconTone = 'bg-indigo-tint text-indigo-ink', id, children }: SlideOverProps) {
  const headingId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Focus the panel unless something inside it already took focus (the Event Log focuses the
    // row a map click asked for).
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      const back = opener.current;
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="slide-over"
          id={id}
          ref={panelRef}
          role="dialog"
          aria-modal="false"
          aria-labelledby={headingId}
          tabIndex={-1}
          initial={{ x: 32, opacity: 0 }}
          animate={{ x: 0, opacity: 1, transition: ENTER }}
          exit={{ x: 32, opacity: 0, transition: EXIT }}
          className="bg-surface border-line shadow-raised fixed top-2 right-2 bottom-[calc(8px+var(--dev-inset))] left-2 z-50 flex flex-col overflow-hidden rounded-xl border outline-none md:top-[calc(var(--nav-h)+var(--arena-bar,0px)+4px)] md:right-4 md:bottom-[calc(16px+var(--dev-inset))] md:left-auto md:w-[440px]"
        >
          <header className="border-line flex items-start gap-3 border-b px-4 py-3">
            {Icon && (
              <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-md ${iconTone}`}>
                <Icon size={18} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id={headingId} className="type-title text-ink-primary">
                {title}
              </h2>
              {description && <p className="type-caption text-ink-secondary mt-0.5">{description}</p>}
            </div>
            <button type="button" className="btn btn-ghost !px-2" aria-label={`Close ${title}`} onClick={onClose}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
