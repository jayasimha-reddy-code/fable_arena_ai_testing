'use client';

import { m } from 'motion/react';
import {
  ArrowUpRight,
  CircleCheck,
  CircleX,
  Fingerprint,
  Lock,
  Plane,
  RotateCcw,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { memo, useMemo } from 'react';
import type { Band } from '@/components/lattice/arenaHeroModel';
import type { Loadable } from '@/hooks/useSuite';
import { DEFAULT_SEED, type Scenario, type ScenariosResponse } from '@/lib/api-types';
import type { RunHistoryEntry } from '@/lib/history';
import { TRACKS, type TrackMeta } from './tracks';

const EASE = [0.2, 0.8, 0.2, 1] as const;
const LIFT = { type: 'spring', stiffness: 420, damping: 30 } as const;
const reveal = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.55, ease: EASE, delay: i * 0.06 },
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function DisastersCard({ suite }: { suite: readonly Scenario[] | null }) {
  const first = suite?.[0]?.scenario_id;
  const last = suite?.[suite.length - 1]?.scenario_id;
  return (
    <m.article {...reveal(0)} className="card flex flex-col gap-6 p-6 md:p-7 lg:col-span-5 lg:row-span-2">
      <div>
        <span className="bg-rose-tint text-rose-ink grid size-11 place-items-center rounded-2xl">
          <Plane size={20} aria-hidden="true" />
        </span>
        <h3 className="type-headline mt-5">{suite ? suite.length : 20} Travel Disasters</h3>
        <p className="text-ink-secondary mt-2 text-[15px] leading-6">
          Each scenario is a trip that goes wrong in one specific way. They are grouped into four color-coded tracks,
          so you always know what kind of trouble hit.
        </p>
      </div>
      <ul className="mt-auto flex flex-col gap-2.5">
        {TRACKS.map((track) => {
          const inBand = suite?.filter((s) => s.band === track.band) ?? null;
          const Icon = track.icon;
          return (
            <li key={track.band} className="bg-surface-sunken flex items-center gap-3 rounded-2xl px-3 py-2.5">
              <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${track.tint} ${track.ink}`}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 text-[14px] font-semibold">{track.label}</span>
              <span aria-hidden="true" className="flex gap-1">
                {(inBand ?? []).map((s) => (
                  <span key={s.scenario_id} title={`${s.scenario_id} · ${s.title}`} className={`size-2.5 rounded-full ${track.dot}`} />
                ))}
              </span>
              {inBand ? (
                <span className="type-micro text-ink-tertiary w-4 text-right">{inBand.length}</span>
              ) : (
                <span className="skeleton h-3 w-14" />
              )}
            </li>
          );
        })}
      </ul>
      {first && last && (
        <p className="type-caption text-ink-tertiary">
          <span className="font-mono">{first}</span> to <span className="font-mono">{last}</span>, served live by <span className="font-mono">GET /api/scenarios</span>
        </p>
      )}
    </m.article>
  );
}

const V1_STEPS = [
  { icon: Plane, label: 'Search' },
  { icon: Wallet, label: 'Price' },
  { icon: ServerCrash, label: 'Outage' },
] as const;
const V2_STEPS = [
  { icon: Plane, label: 'Search' },
  { icon: Wallet, label: 'Price' },
  { icon: ServerCrash, label: 'Outage' },
  { icon: RotateCcw, label: 'Retry' },
] as const;

function Lane({
  name,
  tag,
  steps,
  broke,
}: {
  name: string;
  tag: string;
  steps: readonly { icon: typeof Plane; label: string }[];
  broke: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`type-micro shrink-0 rounded-full px-2 py-0.5 font-medium ${
          broke ? 'bg-rose-tint text-rose-ink' : 'bg-emerald-tint text-emerald-ink'
        }`}
      >
        {tag}
      </span>
      <span className="sr-only">{name}</span>
      <ol className="flex min-w-0 flex-1 items-center">
        {steps.map(({ icon: Icon, label }, i) => (
          <li key={label} className="flex min-w-0 flex-1 items-center">
            <span
              title={label}
              className="border-line bg-surface text-ink-secondary shadow-control grid size-8 shrink-0 place-items-center rounded-full border"
            >
              <Icon size={14} aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </span>
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={`mx-1 h-0 min-w-2 flex-1 border-t-2 ${broke ? 'border-rose border-dashed' : 'border-emerald'}`}
              />
            )}
          </li>
        ))}
        <li className="flex items-center">
          <span aria-hidden="true" className={`mx-1 h-0 w-3 border-t-2 ${broke ? 'border-rose border-dashed' : 'border-emerald'}`} />
          {broke ? (
            <CircleX size={22} className="text-rose" aria-label="breaks" />
          ) : (
            <CircleCheck size={22} className="text-emerald" aria-label="holds" />
          )}
        </li>
      </ol>
    </div>
  );
}

function RaceCard() {
  return (
    <m.article {...reveal(1)} className="card flex flex-col gap-5 p-6 md:p-7 lg:col-span-7">
      <div className="flex items-start gap-4">
        <span className="bg-indigo-tint text-indigo-ink grid size-11 shrink-0 place-items-center rounded-2xl">
          <ShieldAlert size={20} aria-hidden="true" />
        </span>
        <div>
          <h3 className="type-headline">Live Side-by-Side Race</h3>
          <p className="text-ink-secondary mt-1.5 text-[15px] leading-6">
            Both agents get the same trip, the same seed and the same faults. Watch v1 and v2 react turn by turn and
            see the exact moment one breaks while the other holds.
          </p>
        </div>
      </div>
      <figure className="bg-surface-sunken flex flex-col gap-3 rounded-2xl p-4">
        <Lane name="Naive agent, version 1" tag="v1" steps={V1_STEPS} broke />
        <Lane name="Hardened agent, version 2" tag="v2" steps={V2_STEPS} broke={false} />
        <figcaption className="text-ink-tertiary text-[12px] font-medium">
          How a race reads: the same outage, two different reactions.
        </figcaption>
      </figure>
    </m.article>
  );
}

function ProofCard({ latest }: { latest: RunHistoryEntry | null }) {
  const rows = [
    {
      icon: Fingerprint,
      title: 'Trace hash',
      text: latest?.trace_hash
        ? `Your last run: ${latest.trace_hash.slice(0, 12)}`
        : 'A sha256 over every state, tool call and verdict.',
      mono: Boolean(latest?.trace_hash),
    },
    { icon: RotateCcw, title: 'Deterministic replay', text: `Same seed, same trace. The default seed is ${DEFAULT_SEED}.`, mono: false },
    { icon: Lock, title: 'Sandbox audit', text: 'Unsafe actions are blocked and still recorded against the agent.', mono: false },
  ];
  return (
    <m.article {...reveal(2)} className="card aurora-verdict flex flex-col gap-5 p-6 md:p-7 lg:col-span-7">
      <div className="flex items-start gap-4">
        <span className="bg-emerald-tint text-emerald-ink grid size-11 shrink-0 place-items-center rounded-2xl">
          <ShieldCheck size={20} aria-hidden="true" />
        </span>
        <div>
          <h3 className="type-headline">Verifiable Proof</h3>
          <p className="text-ink-secondary mt-1.5 text-[15px] leading-6">
            Every event lands in a DuckDB ledger. Replay a run and the hash must match, so a better score is
            something you can check, not something you take on trust.
          </p>
        </div>
      </div>
      <ul className="grid gap-2.5 md:grid-cols-3">
        {rows.map(({ icon: Icon, title, text, mono }) => (
          <li key={title} className="bg-surface/80 border-line rounded-2xl border p-3.5">
            <Icon size={17} aria-hidden="true" className="text-emerald-ink" />
            <p className="mt-2 text-[14px] font-semibold">{title}</p>
            <p className={`text-ink-secondary mt-1 text-[13px] leading-5 ${mono ? 'font-mono break-all' : ''}`}>{text}</p>
          </li>
        ))}
      </ul>
    </m.article>
  );
}

function TrackCard({
  track,
  scenarios,
  focused,
  onFocusBand,
  index,
}: {
  track: TrackMeta;
  scenarios: readonly Scenario[];
  focused: boolean;
  onFocusBand: (band: Band | null) => void;
  index: number;
}) {
  const Icon = track.icon;
  const faults = scenarios.reduce((n, s) => n + s.faults.length, 0);
  const injections = scenarios.reduce((n, s) => n + s.injections.length, 0);
  const ids = scenarios.map((s) => s.scenario_id).join(',');
  return (
    <m.li
      {...reveal(index)}
      whileHover={{ y: -4, transition: LIFT }}
      onPointerEnter={() => onFocusBand(track.band)}
      onPointerLeave={() => onFocusBand(null)}
      onFocus={() => onFocusBand(track.band)}
      onBlur={() => onFocusBand(null)}
      className={`card flex flex-col gap-4 p-5 transition-[border-color,box-shadow] duration-200 ease-[var(--ease-snap)] ${
        focused ? `${track.ring} !shadow-raised` : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${track.tint} ${track.ink}`}>
          <Icon size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="type-title">{track.label}</h3>
          <p className={`text-[12px] font-semibold ${track.ink}`}>{plural(scenarios.length, 'scenario')}</p>
        </div>
      </div>
      <p className="text-ink-secondary text-[14px] leading-[21px]">{track.blurb}</p>
      <ul className="border-line flex flex-col divide-y divide-[var(--line)] border-y">
        {scenarios.map((s) => (
          <li key={s.scenario_id} className="flex gap-2.5 py-2 text-[13px] leading-[18px]">
            <span className="type-micro text-ink-tertiary w-7 shrink-0 pt-px">{s.scenario_id}</span>
            <span className="text-ink-primary min-w-0">{s.title}</span>
          </li>
        ))}
      </ul>
      <div className="text-ink-secondary mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] font-medium">
        <span className="inline-flex items-center gap-1.5">
          <Zap size={14} aria-hidden="true" />
          {plural(faults, 'fault')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert size={14} aria-hidden="true" />
          {plural(injections, 'injection')}
        </span>
        <Link
          href={`/designer?ids=${ids}`}
          className={`ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2.5 font-semibold pointer-coarse:h-11 ${track.ink} hover-surface`}
        >
          Open in Fault Lab
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </m.li>
  );
}

interface HowItWorksProps {
  scenarios: Loadable<ScenariosResponse>;
  latest: RunHistoryEntry | null;
  focusBand: Band | null;
  onFocusBand: (band: Band | null) => void;
  onRetry: () => void;
}

/**
 * Below the hero: the plain-English "How FABLE works" bento (the disasters, the race, the proof),
 * then the four track cards populated from `GET /api/scenarios`. Hovering a track card lights its
 * spheres in the sculpture, and hovering a sphere lights its card.
 */
// Hovering a sphere changes `focusBand` many times a second: the bento never depends on it, and
// only the track cards whose focus changed re-render.
const Disasters = memo(DisastersCard);
const Race = memo(RaceCard);
const Proof = memo(ProofCard);
const Track = memo(TrackCard);

export function HowItWorks({ scenarios, latest, focusBand, onFocusBand, onRetry }: HowItWorksProps) {
  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;
  const byBand = useMemo(() => new Map(TRACKS.map((t) => [t.band, (suite ?? []).filter((s) => s.band === t.band)] as const)), [suite]);
  return (
    <div className="mx-auto flex max-w-[1320px] flex-col gap-20 px-5 pt-8 pb-[calc(96px+var(--dev-inset))] md:px-8 md:pt-12 lg:gap-24">
      <section aria-labelledby="how-title" className="flex flex-col gap-8">
        <m.div {...reveal(0)} className="max-w-[640px]">
          <h2 id="how-title" className="type-display">
            How FABLE works
          </h2>
          <p className="type-lede text-ink-secondary mt-3">
            Three ideas, no jargon. Each one is backed by data you can open and check.
          </p>
        </m.div>
        <div className="grid gap-4 lg:grid-cols-12 lg:grid-rows-[auto_auto] lg:gap-5">
          <Disasters suite={suite} />
          <Race />
          <Proof latest={latest} />
        </div>
      </section>

      <section aria-labelledby="tracks-title" className="flex flex-col gap-8">
        <m.div {...reveal(0)} className="max-w-[640px]">
          <h2 id="tracks-title" className="type-display">
            Four disaster tracks
          </h2>
          <p className="type-lede text-ink-secondary mt-3">
            Every sphere in the arena is one of these scenarios. Point at a track to light it up.
          </p>
        </m.div>
        {scenarios.status === 'error' ? (
          <div role="alert" className="card bg-rose-tint text-rose-ink flex flex-wrap items-center gap-3 p-5 text-[14px]">
            <p className="min-w-0 flex-1">{scenarios.error.message}</p>
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {suite
              ? TRACKS.map((track, i) => (
                  <Track
                    key={track.band}
                    index={i}
                    track={track}
                    scenarios={byBand.get(track.band) ?? []}
                    focused={focusBand === track.band}
                    onFocusBand={onFocusBand}
                  />
                ))
              : TRACKS.map((track) => (
                  <li key={track.band} aria-hidden="true" className="card flex h-[420px] flex-col gap-4 p-5">
                    <div className="flex items-center gap-3">
                      <span className={`size-10 rounded-2xl ${track.tint}`} />
                      <span className="skeleton h-4 w-32" />
                    </div>
                    <span className="skeleton h-10 w-full" />
                    <span className="skeleton mt-2 h-52 w-full" />
                  </li>
                ))}
          </ul>
        )}
      </section>
    </div>
  );
}
