'use client';

import { AnimatePresence, m } from 'motion/react';
import { FlaskConical, GitCompareArrows, LoaderCircle, Menu, Radar, Rocket, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { FableEmblem } from '@/components/ui/Icons';
import { Message } from '@/components/ui/Message';
import { useLaunch } from '@/hooks/useLaunch';
import { useSuite } from '@/hooks/useSuite';

const ROUTES = [
  { href: '/', label: 'Live Arena', icon: Radar },
  { href: '/designer', label: 'Fault Lab', icon: FlaskConical },
  { href: '/diff', label: 'Comparison Report', icon: GitCompareArrows },
] as const;

const PILL_SPRING = { type: 'spring', stiffness: 520, damping: 42, mass: 0.9 } as const;
const MENU_IN = { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } as const;

const isCurrent = (href: string, pathname: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

function RouteTabs({ pathname }: { pathname: string }) {
  return (
    <ul className="bg-surface-sunken flex items-center gap-0.5 rounded-full p-1">
      {ROUTES.map(({ href, label, icon: Icon }) => {
        const current = isCurrent(href, pathname);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? 'page' : undefined}
              className={`relative flex h-9 items-center gap-2 rounded-full px-3.5 text-[13.5px] font-semibold tracking-[-0.01em] transition-colors duration-150 lg:px-4 ${
                current ? 'text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {current && (
                <m.span
                  layoutId="nav-active-pill"
                  transition={PILL_SPRING}
                  aria-hidden="true"
                  className="bg-surface shadow-control absolute inset-0 rounded-full"
                />
              )}
              <Icon size={16} strokeWidth={2} aria-hidden="true" className={`relative ${current ? 'text-indigo' : ''}`} />
              <span className="relative">{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The live API status: a dot and a word, from `GET /api/health`. */
function EngineStatus() {
  const { health } = useSuite();
  const status =
    health.status === 'loading'
      ? { dot: 'bg-ink-tertiary', text: 'Connecting', tone: 'text-ink-secondary', title: 'Checking the FABLE API' }
      : health.status === 'error'
        ? { dot: 'bg-rose', text: 'Engine offline', tone: 'text-rose-ink', title: health.error.message }
        : health.data.db_ok
          ? { dot: 'bg-emerald', text: 'Engine Ready', tone: 'text-emerald-ink', title: `${health.data.suite_version} · ${health.data.scenario_count} scenarios` }
          : { dot: 'bg-amber', text: 'Ledger down', tone: 'text-amber-ink', title: health.data.duckdb_path };
  return (
    <span
      role="status"
      title={status.title}
      className={`inline-flex h-9 items-center gap-2 rounded-full px-2.5 text-[13px] font-semibold ${status.tone}`}
    >
      <span aria-hidden="true" className="relative grid size-2.5 place-items-center">
        {health.status === 'ready' && health.data.db_ok && (
          <span className={`absolute inset-0 rounded-full ${status.dot} animate-ping opacity-40 motion-reduce:hidden`} />
        )}
        <span className={`relative size-2 rounded-full ${status.dot}`} />
      </span>
      <span className="sr-only md:not-sr-only lg:inline">{status.text}</span>
    </span>
  );
}

function QuickLaunch() {
  const { launch, status, error, clearError } = useLaunch();
  const starting = status === 'starting';
  return (
    <>
      <button
        type="button"
        onClick={() => void launch({})}
        disabled={starting}
        aria-label="Launch crash test"
        className="btn btn-primary !h-9 !px-3 md:!px-4"
      >
        {starting ? (
          <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
        ) : (
          <Rocket size={16} aria-hidden="true" />
        )}
        <span className="hidden md:inline">{starting ? 'Starting' : 'Launch Crash Test'}</span>
      </button>
      <AnimatePresence>
        {error && (
          <m.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0, transition: MENU_IN }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
            className="card text-rose-ink absolute top-[calc(100%+8px)] right-0 flex max-w-[min(420px,calc(100vw-24px))] items-start gap-2 p-3 text-sm"
          >
            <span className="min-w-0 flex-1">
              <Message text={error.message} />
            </span>
            <button type="button" onClick={clearError} aria-label="Dismiss" className="text-ink-secondary hover:text-ink-primary shrink-0">
              <X size={16} aria-hidden="true" />
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}

function NavBar({ idle, inArena }: { idle: boolean; inArena: boolean }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  return (
    <header
      data-in-arena={inArena ? '' : undefined}
      className={`z-50 px-2 pt-2 pb-2 md:sticky md:top-0 md:px-6 md:pt-3 md:pb-3 ${inArena ? 'relative' : 'sticky top-0'}`}
    >
      <div className="glass-nav relative mx-auto flex h-12 max-w-[1320px] items-center gap-2 rounded-full pr-1.5 pl-1.5 md:h-[52px] md:pr-2">
        <Link
          href="/"
          aria-label="FABLE home"
          className="flex h-10 shrink-0 items-center gap-2.5 rounded-full pr-3 pl-0.5"
        >
          <FableEmblem size={34} />
          <span className="text-[17px] font-extrabold tracking-[-0.03em]">FABLE</span>
        </Link>

        <nav aria-label="Primary" className="hidden min-w-0 flex-1 justify-center md:flex">
          <RouteTabs pathname={pathname} />
        </nav>

        <div className="relative ml-auto flex shrink-0 items-center gap-1.5 md:ml-0">
          <EngineStatus />
          {!idle && <QuickLaunch />}
          <button
            type="button"
            aria-label={menu ? 'Close menu' : 'Open menu'}
            aria-expanded={menu}
            aria-controls="primary-menu"
            onClick={() => setMenu((open) => !open)}
            className="btn btn-ghost !size-10 !p-0 md:hidden"
          >
            {menu ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menu && (
          <m.nav
            id="primary-menu"
            aria-label="Primary"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: MENU_IN }}
            exit={{ opacity: 0, y: -8, scale: 0.98, transition: { duration: 0.14 } }}
            className="glass-nav absolute inset-x-2 top-[calc(100%-2px)] origin-top rounded-[22px] p-2 md:hidden"
          >
            <ul className="flex flex-col gap-1">
              {ROUTES.map(({ href, label, icon: Icon }) => {
                const current = isCurrent(href, pathname);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={current ? 'page' : undefined}
                      onClick={() => setMenu(false)}
                      className={`flex h-12 items-center gap-3 rounded-2xl px-4 text-[15px] font-semibold ${
                        current ? 'bg-indigo-tint text-indigo-ink' : 'text-ink-primary hover-surface'
                      }`}
                    >
                      <Icon size={18} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </m.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

/** Reads `?run=` so the nav knows whether `/` is the idle landing or a loaded arena. */
function NavWithParams() {
  const pathname = usePathname();
  const run = useSearchParams().get('run');
  const inArena = pathname === '/' && run !== null;
  return <NavBar idle={pathname === '/' && !inArena} inArena={inArena} />;
}

/**
 * The floating glass top bar on every route: emblem, the three route tabs with a shared
 * `layoutId` pill, the live engine status from `/api/health`, and a quick launch away from the
 * idle landing. Sticky from md; at sm it is sticky everywhere except the loaded arena, whose own
 * run bar and pinned map hold the top of the screen.
 */
export function AppNav() {
  const pathname = usePathname();
  return (
    <Suspense fallback={<NavBar idle={pathname === '/'} inArena={false} />}>
      <NavWithParams />
    </Suspense>
  );
}
