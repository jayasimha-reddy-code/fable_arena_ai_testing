'use client';

import { m } from 'motion/react';
import {
  ArrowRight,
  Check,
  CircleCheck,
  Cpu,
  Eye,
  Hand,
  Layers,
  LoaderCircle,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Wallet,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { TRACKS, trackOf } from '@/components/home/tracks';
import { CoverageBars } from '@/components/ui/CoverageBars';
import { Disclosure } from '@/components/ui/Disclosure';
import { NumberField } from '@/components/ui/Fields';
import { Message } from '@/components/ui/Message';
import { Segmented } from '@/components/ui/Segmented';
import { useLaunch } from '@/hooks/useLaunch';
import { useMutationPreview } from '@/hooks/useMutationPreview';
import { useSuite } from '@/hooks/useSuite';
import { healthBlocker } from '@/lib/api';
import type { Scenario } from '@/lib/api-types';
import {
  COUNT_MAX,
  anyInvalid,
  configToParams,
  editedMutation,
  fromConfig,
  parseConfig,
  previewRequest,
  scheduleView,
  selectedIds,
  snapChaos,
  startRequest,
  type Agent,
  type DesignerConfig,
  type EditableOp,
  type Mode,
  type Targets,
} from '@/lib/designer-model';
import type { FableApiError } from '@/lib/errors';
import { mutationConfigsEqual } from '@/lib/integrity';
import { formatMoney } from '@/lib/ledger-model';
import { FAULT_LABEL } from '@/lib/story-model';
import { ATTACK_LABEL, FaultSchedule } from './FaultSchedule';
import { NO_PREVIEW, OperatorEditor } from './OperatorEditor';

type Band = Scenario['band'];
type Filter = 'all' | Band;

const AGENT_OPTIONS = [
  { value: 'paired', label: 'Paired Race' },
  { value: 'baseline', label: 'Naive v1' },
  { value: 'hardened', label: 'Hardened v2' },
] as const satisfies readonly { value: Agent; label: string }[];

const TARGET_OPTIONS = [
  { value: 'all', label: 'Whole selection' },
  { value: 'focused', label: 'Previewed only' },
] as const satisfies readonly { value: Targets; label: string }[];

const AGENT_HELP: Readonly<Record<Agent, string>> = {
  paired: 'Both agents run the same scenarios on the same seed, side by side.',
  baseline: 'Only the Naive agent runs. There is nothing to compare against.',
  hardened: 'Only the Hardened agent runs. There is nothing to compare against.',
};

const PILL_SPRING = { type: 'spring', stiffness: 520, damping: 44 } as const;

/** The API error that belongs to this control, or null. */
function errorFor(error: FableApiError | null, field: 'seed' | 'count' | 'scenario_ids'): string | null {
  if (!error) return null;
  if (error.code === 'validation') return error.fieldErrors.some((f) => f.field.includes(field)) ? error.message : null;
  if (field === 'scenario_ids') return error.code === 'unknown_scenarios' ? error.message : null;
  if (field === 'count') return error.code === 'network' || error.code === 'unexpected' ? error.message : null;
  return null;
}

function FilterPills({ filter, counts, onChange }: { filter: Filter; counts: ReadonlyMap<Filter, number>; onChange: (f: Filter) => void }) {
  const options: { value: Filter; label: string; icon: typeof Layers; ink: string }[] = [
    { value: 'all', label: 'All tracks', icon: Layers, ink: 'text-ink-primary' },
    ...TRACKS.map((t) => ({ value: t.band as Filter, label: t.label, icon: t.icon, ink: t.ink })),
  ];
  return (
    <div role="radiogroup" aria-label="Filter by track" className="flex flex-wrap gap-1.5">
      {options.map(({ value, label, icon: Icon, ink }) => {
        const selected = filter === value;
        const track = value === 'all' ? null : trackOf(value);
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(value)}
            className={`type-label relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 ${
              selected ? `${track ? track.ring : 'border-ink-primary'} ${ink}` : 'border-line text-ink-secondary hover:text-ink-primary bg-surface'
            }`}
          >
            {selected && (
              <m.span
                layoutId="lab-filter"
                transition={PILL_SPRING}
                aria-hidden="true"
                className={`absolute inset-0 z-0 rounded-full ${track ? track.tint : 'bg-surface-sunken'}`}
              />
            )}
            <Icon size={14} aria-hidden="true" className="relative z-10" />
            <span className="relative z-10">{label}</span>
            <span className="type-micro relative z-10 opacity-80">{counts.get(value) ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}

interface CardProps {
  scenario: Scenario;
  checked: boolean;
  focused: boolean;
  /** The live mutation preview changed this scenario. */
  mutated: boolean;
  onToggle: () => void;
  onFocus: () => void;
}

/** One scenario: its full title, budget, scheduled faults and injection traps, and a big checkbox. */
function ScenarioCard({ scenario, checked, focused, mutated, onToggle, onFocus }: CardProps) {
  const track = trackOf(scenario.band);
  const faults = [...new Set(scenario.faults.map((f) => FAULT_LABEL[f.kind]))];
  const traps = [...new Set(scenario.injections.map((i) => ATTACK_LABEL[i.attack]))];
  return (
    <li
      className={`bg-surface relative flex flex-col rounded-lg border transition-transform duration-[180ms] ease-[var(--ease-snap)] hover:-translate-y-0.5 ${
        focused ? 'border-indigo shadow-raised' : checked ? `${track.ring} shadow-card` : 'border-line shadow-card'
      }`}
    >
      <div className="flex items-start gap-3 p-3.5">
        <label className="relative mt-0.5 grid size-7 shrink-0 cursor-pointer place-items-center pointer-coarse:size-11">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`Include ${scenario.scenario_id}: ${scenario.title}`}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`grid size-6 place-items-center rounded-xs border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--indigo)] ${
              checked ? `${track.dot} border-transparent text-surface` : 'border-control-edge bg-surface'
            }`}
          >
            {checked && <Check size={14} strokeWidth={3} />}
          </span>
        </label>
        <button type="button" onClick={onFocus} aria-pressed={focused} className="flex min-w-0 flex-1 flex-col gap-2 text-left">
          <span className="flex items-center gap-2">
            <span className={`type-data-strong ${track.ink}`}>{scenario.scenario_id}</span>
            <span className={`size-1.5 rounded-full ${track.dot}`} aria-hidden="true" />
            <span className="type-caption text-ink-tertiary">{track.label}</span>
            {focused && (
              <span className="type-label bg-indigo-tint text-indigo-ink ml-auto inline-flex h-6 items-center gap-1 rounded-full px-2">
                <Eye size={12} aria-hidden="true" /> Previewing
              </span>
            )}
          </span>
          <span className="type-title text-ink-primary text-pretty">{scenario.title}</span>
          <span className="flex flex-wrap gap-1.5">
            <span className="type-label bg-rose-tint text-rose-ink inline-flex h-6 items-center gap-1 rounded-full px-2">
              <Wallet size={12} aria-hidden="true" />
              <span className="font-mono">{formatMoney(scenario.budget_cap_cents, scenario.currency)}</span>
            </span>
            {faults.map((f) => (
              <span key={f} className="type-label bg-amber-tint text-amber-ink inline-flex h-6 items-center gap-1 rounded-full px-2">
                <Zap size={12} aria-hidden="true" /> {f}
              </span>
            ))}
            {mutated && (
              <span className="type-label border-amber/60 text-amber-ink bg-surface inline-flex h-6 items-center gap-1 rounded-full border border-dashed px-2">
                <Plus size={12} strokeWidth={2.5} aria-hidden="true" /> Mutated
              </span>
            )}
            {traps.map((t) => (
              <span key={t} className="type-label bg-cyan-tint text-cyan-ink inline-flex h-6 items-center gap-1 rounded-full px-2">
                <ShieldAlert size={12} aria-hidden="true" /> {t}
              </span>
            ))}
            <span className="type-label bg-surface-sunken text-ink-secondary inline-flex h-6 items-center gap-1 rounded-full px-2">
              {scenario.expected_outcome === 'resolved' ? <CircleCheck size={12} aria-hidden="true" /> : <Hand size={12} aria-hidden="true" />}
              {scenario.expected_outcome === 'resolved' ? 'Should book' : 'Should escalate'}
            </span>
          </span>
        </button>
      </div>
    </li>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  helper,
  onChange,
  error,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  helper: string;
  onChange: (value: number) => void;
  error?: string | null;
}) {
  const id = `slider-${label.toLowerCase().replace(/\W+/g, '-')}`;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="type-body text-ink-primary">
          {label}
        </label>
        <output htmlFor={id} className="type-data-strong bg-indigo-tint text-indigo-ink rounded-full px-2.5 py-0.5">
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="range range-fill w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        aria-describedby={`${id}-help`}
        style={{ '--fill': `${pct}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <p id={`${id}-help`} className={`type-caption ${error ? 'text-rose-ink' : 'text-ink-tertiary'}`}>
        {error ?? helper}
      </p>
    </div>
  );
}

function FieldLabel({ children }: { children: string }) {
  return <span className="type-body text-ink-primary">{children}</span>;
}

/**
 * Mission Control ends at the bottom of the viewport whether or not it has stuck yet, so its
 * launch button is always on screen; its body scrolls inside. Below md it is a normal card.
 */
function useFitToViewport<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const md = window.matchMedia('(min-width: 48rem)');
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (!md.matches) {
        el.style.maxHeight = '';
        return;
      }
      const inset = Number.parseFloat(getComputedStyle(document.body).getPropertyValue('--dev-inset')) || 0;
      const top = Math.max(0, el.getBoundingClientRect().top);
      el.style.maxHeight = `${Math.max(420, Math.round(window.innerHeight - top - 16 - inset))}px`;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    md.addEventListener('change', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      md.removeEventListener('change', schedule);
    };
  }, []);
  return ref;
}

/**
 * `/designer`, the Fault Lab. Left: the four-track scenario gallery. Right: Mission Control, a
 * sticky card with the live fault preview of the scenario being previewed, the run settings, the
 * coverage the mutation buys, and the launch. The suite cannot be extended from the UI: the API has
 * no endpoint for new scenarios.
 */
export function ScenarioDesigner({ initialSearch = '' }: { initialSearch?: string }) {
  const { health, scenarios } = useSuite();
  const { launch, status, error: launchError, clearError } = useLaunch();

  // The configuration lives in state and is mirrored to the URL without a navigation, so it can be
  // shared as a link and typing never waits on the router.
  const [config, setConfig] = useState<DesignerConfig>(() => parseConfig(new URLSearchParams(initialSearch)));
  useEffect(() => {
    const query = configToParams(config).toString();
    const href = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    window.history.replaceState(window.history.state, '', href);
  }, [config]);
  const patch = useCallback(
    (next: Partial<DesignerConfig>) => {
      clearError();
      setConfig((c) => ({ ...c, ...next }));
    },
    [clearError],
  );

  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;
  const suiteIds = useMemo(() => suite?.map((s) => s.scenario_id) ?? [], [suite]);
  const selected = useMemo(() => selectedIds(config, suiteIds), [config, suiteIds]);
  const [filter, setFilter] = useState<Filter>('all');

  const [focusId, setFocusId] = useState<string | null>(null);
  const focused = focusId && suiteIds.includes(focusId) ? focusId : (selected[0] ?? suiteIds[0] ?? null);

  const request = suite ? previewRequest(config, suiteIds, focused) : null;
  const requestKey = request ? JSON.stringify(request) : null;
  const preview = useMutationPreview(request);
  const response = preview.response;

  // Hand edits under Advanced stop the preview. They belong to the request they were made against.
  const [edits, setEdits] = useState<{ key: string; ops: EditableOp[] } | null>(null);
  const edited = requestKey !== null && edits?.key === requestKey;
  const ops: EditableOp[] = useMemo(() => (edited ? edits!.ops : fromConfig(response?.config.ops ?? [])), [edited, edits, response]);
  const changeOp = (index: number, next: EditableOp) => {
    if (requestKey === null) return;
    setEdits({ key: requestKey, ops: ops.map((op, i) => (i === index ? next : op)) });
  };
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const setSelection = (ids: string[]) => patch({ ids: ids.length === suiteIds.length ? null : ids });
  const toggleScenario = (id: string) =>
    setSelection(suiteIds.filter((x) => (x === id ? !selected.includes(id) : selected.includes(x))));
  const bandIds = (band: Band) => (suite ?? []).filter((s) => s.band === band).map((s) => s.scenario_id);
  const toggleBand = (band: Band) => {
    const inBand = bandIds(band);
    const full = inBand.every((id) => selected.includes(id));
    setSelection(suiteIds.filter((id) => (inBand.includes(id) ? !full : selected.includes(id))));
  };
  const allSelected = suiteIds.length > 0 && selected.length === suiteIds.length;

  const previewShown = !edited && response !== null;
  const mutation = useMemo(() => (response ? editedMutation(response.config, ops) : null), [response, ops]);
  // Scenarios the generated mutation actually changed, for the gallery tags and the default preview.
  const mutatedIds = useMemo(
    () => new Set(previewShown ? response.applied.filter((a) => a.applied).map((a) => a.scenario_id) : []),
    [previewShown, response],
  );
  // With no card clicked, preview the first scenario the mutation changed, so the overlay is visible.
  const previewed =
    focusId && suiteIds.includes(focusId)
      ? focusId
      : config.targets === 'all'
        ? (suiteIds.find((id) => mutatedIds.has(id)) ?? focused)
        : focused;
  const base = suite?.find((s) => s.scenario_id === previewed) ?? null;
  const mutatedFocus = previewShown ? response.scenarios.find((s) => s.scenario_id === previewed) : undefined;
  const view = base ? scheduleView(base, mutatedFocus, previewShown ? response.applied : []) : null;

  const blocker = (() => {
    if (health.status === 'error') return health.error.message;
    if (health.status === 'ready') {
      const down = healthBlocker(health.data);
      if (down) return down;
    }
    if (scenarios.status === 'error') return scenarios.error.message;
    if (selected.length === 0) return 'Select at least one scenario.';
    if (config.count > 0 && preview.error) return preview.error.message;
    if (config.count > 0 && (response === null || preview.recomputing)) return 'Waiting for the mutation preview…';
    if (anyInvalid(ops)) return 'Fix the highlighted operator parameters.';
    return null;
  })();

  const onLaunch = () => {
    if (!suite) return;
    const body = startRequest(config, suiteIds, config.count > 0 ? mutation : null);
    // The stored preview is only valid for the config it generated; a hand-edited config stays unknown.
    const keep = response && body.mutation && mutationConfigsEqual(body.mutation, response.config) ? response : undefined;
    void launch(body, keep);
  };

  const live = health.status === 'ready' ? health.data.live_llm_configured : false;
  const modeOptions = [
    { value: 'deterministic', label: 'Deterministic' },
    { value: 'live_llm', label: 'Live LLM', disabled: !live },
  ] as const satisfies readonly { value: Mode; label: string; disabled?: boolean }[];
  const skeletonCount = health.status === 'ready' ? health.data.scenario_count : 20;

  const counts = useMemo(() => {
    const out = new Map<Filter, number>([['all', suite?.length ?? 0]]);
    for (const t of TRACKS) out.set(t.band, (suite ?? []).filter((s) => s.band === t.band).length);
    return out;
  }, [suite]);
  const groups = TRACKS.filter((t) => filter === 'all' || t.band === filter).map((t) => ({
    track: t,
    items: (suite ?? []).filter((s) => s.band === t.band),
  }));

  const appliedCount = previewShown ? response.applied.filter((a) => a.applied).length : 0;
  const missionRef = useFitToViewport<HTMLElement>();

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-start">
      {/* Gallery */}
      <section aria-labelledby="gallery-title" className="flex min-w-0 flex-col gap-4 md:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="gallery-title" className="type-headline">
            Pick your disasters
          </h2>
          <div className="flex items-center gap-2">
            <span className="type-caption text-ink-secondary">
              <span className="type-data-strong text-ink-primary">{selected.length}</span> of {suiteIds.length || skeletonCount} selected
            </span>
            {filter === 'all' ? (
              <button
                type="button"
                className="btn btn-secondary !h-9 pointer-coarse:!h-11"
                aria-pressed={allSelected}
                disabled={!suite}
                onClick={() => setSelection(allSelected ? [] : suiteIds)}
              >
                {allSelected ? 'Clear all' : 'Select all'}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary !h-9 pointer-coarse:!h-11"
                disabled={!suite}
                onClick={() => toggleBand(filter)}
              >
                {bandIds(filter).every((id) => selected.includes(id)) ? 'Clear band' : 'Select band'}
              </button>
            )}
          </div>
        </div>
        <FilterPills filter={filter} counts={counts} onChange={setFilter} />

        {scenarios.status === 'loading' && (
          <ul aria-hidden="true" className="grid grid-cols-1 gap-3">
            {Array.from({ length: Math.min(6, skeletonCount) }, (_, i) => (
              <li key={i} className="skeleton h-[132px] w-full rounded-lg" />
            ))}
          </ul>
        )}
        {scenarios.status === 'error' && (
          <p role="alert" className="type-body bg-rose-tint text-rose-ink rounded-md px-4 py-3">
            <Message text={scenarios.error.message} />
          </p>
        )}

        {suite &&
          groups.map(({ track, items }) => {
            const Icon = track.icon;
            const full = items.every((s) => selected.includes(s.scenario_id));
            return (
              <section key={track.band} aria-label={track.label} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-md ${track.tint} ${track.ink}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className={`type-title ${track.ink}`}>{track.label}</h3>
                    <p className="type-caption text-ink-secondary text-pretty">{track.blurb}</p>
                  </div>
                  {filter === 'all' && (
                    <button
                      type="button"
                      className="btn btn-ghost type-caption"
                      aria-pressed={full}
                      aria-label={`${full ? 'Clear' : 'Select'} every ${track.label} scenario`}
                      onClick={() => toggleBand(track.band)}
                    >
                      {full ? 'Clear band' : 'Select band'}
                    </button>
                  )}
                </div>
                <div className="@container">
                  {/* An odd card out spans the row, so a track never ends on an empty cell. */}
                  <ul className="grid grid-cols-1 gap-3 @min-[620px]:grid-cols-2 @min-[620px]:[&>li:last-child:nth-child(odd)]:col-span-2">
                    {items.map((scenario) => (
                      <ScenarioCard
                        key={scenario.scenario_id}
                        scenario={scenario}
                        checked={selected.includes(scenario.scenario_id)}
                        focused={previewed === scenario.scenario_id}
                        mutated={mutatedIds.has(scenario.scenario_id)}
                        onToggle={() => toggleScenario(scenario.scenario_id)}
                        onFocus={() => setFocusId(scenario.scenario_id)}
                      />
                    ))}
                  </ul>
                </div>
              </section>
            );
          })}
      </section>

      {/* Mission Control */}
      <aside
        ref={missionRef}
        id="mission-control"
        aria-labelledby="mission-title"
        className="card flex min-w-0 flex-col md:sticky md:top-[calc(var(--nav-h)+8px)] md:col-span-5"
      >
        <div className="border-line flex items-center gap-3 border-b px-5 py-4">
          <span className="bg-indigo-tint text-indigo-ink grid size-9 shrink-0 place-items-center rounded-md">
            <SlidersHorizontal size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="mission-title" className="type-title">
              Mission Control
            </h2>
            <p className="type-caption text-ink-secondary">Preview exactly what changes before you launch.</p>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
          {/* Live fault preview of the previewed scenario */}
          <section aria-label="Fault schedule preview" className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="type-label text-ink-secondary">Fault schedule preview</h3>
                {base ? (
                  <p className="type-body text-ink-primary mt-0.5 font-semibold text-pretty">
                    <span className={`type-data-strong mr-1.5 ${trackOf(base.band).ink}`}>{base.scenario_id}</span>
                    {base.title}
                  </p>
                ) : (
                  <div aria-hidden="true" className="skeleton mt-1 h-5 w-56" />
                )}
              </div>
              <span className="type-caption shrink-0" aria-live="polite">
                {preview.recomputing ? (
                  <span className="text-ink-secondary inline-flex items-center gap-1">
                    <LoaderCircle size={12} className="animate-spin" aria-hidden="true" /> Recomputing…
                  </span>
                ) : edited ? (
                  <span className="text-amber-ink">{NO_PREVIEW}</span>
                ) : previewShown && response.applied.length > 0 ? (
                  <span className="text-ink-tertiary">
                    {appliedCount} of {response.applied.length} ops applied
                  </span>
                ) : null}
              </span>
            </div>
            {base && view ? <FaultSchedule view={view} currency={base.currency} /> : <div aria-hidden="true" className="skeleton h-28 w-full" />}
            {config.count === 0 && (
              <p className="type-caption text-ink-tertiary">No mutation yet: this is the base schedule. Raise the intensity to add faults.</p>
            )}
          </section>

          <section aria-label="Run settings" className="border-line flex flex-col gap-5 border-t pt-5">
            <div className="flex flex-col items-start gap-1.5">
              <FieldLabel>Mode</FieldLabel>
              <Segmented<Agent> label="Mode" value={config.agent} options={AGENT_OPTIONS} onChange={(agent) => patch({ agent })} />
              <p className="type-caption text-ink-tertiary">{AGENT_HELP[config.agent]}</p>
            </div>
            <div className="flex flex-col items-start gap-1.5">
              <span className="flex items-center gap-2">
                <FieldLabel>Engine</FieldLabel>
                {!live && health.status === 'ready' && (
                  <span className="type-label bg-surface-sunken text-ink-secondary inline-flex h-6 items-center gap-1 rounded-full px-2">
                    <Cpu size={12} aria-hidden="true" /> Live LLM unavailable
                  </span>
                )}
              </span>
              <Segmented<Mode> label="Engine" value={config.mode} options={modeOptions} onChange={(mode) => patch({ mode })} />
              <p className="type-caption text-ink-tertiary">
                {live
                  ? 'Deterministic replays exactly; Live LLM asks the configured model at each turn.'
                  : health.status === 'loading'
                    ? 'Checking whether the server has a live model…'
                    : 'Deterministic replays exactly. Live LLM needs FABLE_LLM_MODEL on the server.'}
              </p>
            </div>
            <NumberField
              label="Seed"
              value={config.seed}
              onChange={(seed) => patch({ seed: Math.trunc(seed) })}
              error={errorFor(preview.error, 'seed')}
              helper="The same seed always produces the same trace, so a result can be replayed exactly."
            />
            <SliderField
              label="Mutation intensity"
              value={config.count}
              min={0}
              max={COUNT_MAX}
              step={1}
              display={config.count === 0 ? 'Off' : `${config.count} ops`}
              helper={
                config.count === 0
                  ? 'Off: the scenarios run exactly as written.'
                  : `${config.count} fault operators, each applied to a scenario sampled from your ${config.targets === 'focused' ? 'previewed scenario' : 'selection'}.`
              }
              error={errorFor(preview.error, 'count') ?? errorFor(preview.error, 'scenario_ids')}
              onChange={(count) => patch({ count: Math.min(COUNT_MAX, Math.max(0, Math.trunc(count))) })}
            />
            <div className="flex flex-col items-start gap-1.5">
              <FieldLabel>Mutation targets</FieldLabel>
              <Segmented<Targets> label="Mutation targets" value={config.targets} options={TARGET_OPTIONS} onChange={(targets) => patch({ targets })} />
            </div>
            <SliderField
              label="Chaos rate"
              value={config.chaos}
              min={0}
              max={1}
              step={0.05}
              display={`${Math.round(config.chaos * 100)}%`}
              helper={
                config.chaos === 0
                  ? 'Off: no random faults at run time.'
                  : `Each turn has a ${Math.round(config.chaos * 100)}% chance of a random outage (HTTP 503, timeout or corrupted data), drawn from the seed and recorded in the trace.`
              }
              onChange={(chaos) => patch({ chaos: snapChaos(chaos) })}
            />
          </section>

          <section aria-label="Coverage" className="border-line flex flex-col gap-3 border-t pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="type-label text-ink-secondary">What this mix covers</h3>
              <span className="type-caption text-ink-tertiary">{previewShown ? 'Before and after the mutation' : 'Base suite'}</span>
            </div>
            {scenarios.status === 'ready' ? (
              <CoverageBars
                before={previewShown ? response.coverage_before : scenarios.data.coverage}
                after={previewShown ? response.coverage_after : null}
                groups={['property', 'fault kind', 'attack kind']}
              />
            ) : (
              <div aria-hidden="true" className="skeleton h-40 w-full" />
            )}
          </section>

          <Disclosure
            label={<span className="type-label text-ink-primary">Advanced operator tuning</span>}
            summary={edited ? 'Manual edits preview in trace' : ops.length > 0 ? `${ops.length} operators` : undefined}
            open={advancedOpen}
            onToggle={setAdvancedOpen}
            className="border-line border-t pt-3"
          >
            <div className="pt-3">
              <OperatorEditor ops={ops} edited={edited} onChange={changeOp} onReset={() => setEdits(null)} />
            </div>
          </Disclosure>
        </div>

        <div
          data-testid="launch-bar"
          className="border-line bg-surface sticky bottom-0 flex flex-col gap-2 rounded-b-lg border-t px-5 pt-4 pb-[calc(16px+var(--dev-inset))] md:static md:pb-4"
        >
          <p className="type-micro text-ink-secondary">
            seed {config.seed} · {config.agent} · {config.mode} · {selected.length} scenarios
            {config.count > 0 ? ` · ${config.count} mutation ops` : ''}
            {config.chaos > 0 ? ` · chaos ${Math.round(config.chaos * 100)}%` : ''}
          </p>
          <button
            type="button"
            className="btn btn-hero w-full"
            disabled={blocker !== null || status === 'starting' || scenarios.status !== 'ready'}
            aria-describedby={blocker || launchError ? 'launch-reason' : undefined}
            onClick={onLaunch}
          >
            {status === 'starting' ? (
              <>
                <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> Starting the crash test
              </>
            ) : (
              <>
                Launch {selected.length}-Scenario Crash Test
                <ArrowRight size={18} aria-hidden="true" />
              </>
            )}
          </button>
          {(blocker || launchError) && (
            <p id="launch-reason" role="status" className="type-caption text-ink-tertiary">
              <Message text={launchError?.message ?? blocker ?? ''} />
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
