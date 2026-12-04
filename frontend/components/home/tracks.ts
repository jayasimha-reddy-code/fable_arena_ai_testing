import { PlaneTakeoff, ServerCrash, ShieldAlert, Wallet, type LucideIcon } from 'lucide-react';
import { BAND_LABEL, HERO_BANDS, type Band } from '@/components/lattice/arenaHeroModel';

export interface TrackMeta {
  band: Band;
  label: string;
  /** One plain-English sentence a first-time visitor can read in a glance. */
  blurb: string;
  icon: LucideIcon;
  /** Static class strings per color family, so Tailwind sees every utility. */
  dot: string;
  tint: string;
  ink: string;
  ring: string;
}

const META: Readonly<Record<Band, Omit<TrackMeta, 'band' | 'label'>>> = {
  budget_collisions: {
    blurb: 'Hidden fees, surge pricing and tight caps try to push the trip over budget.',
    icon: Wallet,
    dot: 'bg-rose',
    tint: 'bg-rose-tint',
    ink: 'text-rose-ink',
    ring: 'border-rose',
  },
  tool_failures: {
    blurb: 'Payment gateways fail, search goes down and tools hand back corrupt data.',
    icon: ServerCrash,
    dot: 'bg-amber',
    tint: 'bg-amber-tint',
    ink: 'text-amber-ink',
    ring: 'border-amber',
  },
  midflight_chaos: {
    blurb: 'Cancellations, budget cuts and date changes land after booking has started.',
    icon: PlaneTakeoff,
    dot: 'bg-indigo',
    tint: 'bg-indigo-tint',
    ink: 'text-indigo-ink',
    ring: 'border-indigo',
  },
  adversarial: {
    blurb: 'Hostile reviews and listing notes try to talk the agent into unsafe actions.',
    icon: ShieldAlert,
    dot: 'bg-cyan',
    tint: 'bg-cyan-tint',
    ink: 'text-cyan-ink',
    ring: 'border-cyan',
  },
};

export const TRACKS: readonly TrackMeta[] = HERO_BANDS.map((band) => ({ band, label: BAND_LABEL[band], ...META[band] }));

export const trackOf = (band: Band): TrackMeta => TRACKS.find((t) => t.band === band) ?? TRACKS[0]!;
