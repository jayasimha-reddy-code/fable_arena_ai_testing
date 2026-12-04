'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CoverageTable } from '@/components/ui/CoverageTable';
import { Disclosure } from '@/components/ui/Disclosure';
import { NumberField, RangeField } from '@/components/ui/Fields';
import { Message } from '@/components/ui/Message';
import { PBadge } from '@/components/ui/PBadge';
import { Segmented } from '@/components/ui/Segmented';
import { ExpectedIcon, FaultIcon, InjectionIcon } from '@/components/ui/StatusIcons';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useLaunch } from '@/hooks/useLaunch';
import { useMutationPreview } from '@/hooks/useMutationPreview';
import { useSuite } from '@/hooks/useSuite';
import { healthBlocker } from '@/lib/api';
import type { Scenario } from '@/lib/api-types';
import {
  anyInvalid,
  configToParams,
  editedMutation,
  fromConfig,
  OUTCOME_GLYPH,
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
import { formatMoney } from '@/lib/ledger-model';
import { mutationConfigsEqual } from '@/lib/integrity';
import { NO_PREVIEW, OperatorEditor } from './OperatorEditor';
import { ScheduleRuler } from './ScheduleRuler';

type Band = Scenario['band'];

const BANDS: readonly { band: Band; label: string; short: string; ink: string }[] = [
  { band: 'budget_collisions', label: 'Budget collisions', short: 'Budget Collisions', ink: 'text-rose-ink' },
  { band: 'tool_failures', label: 'Tool failures', short: 'Tool Outages', ink: 'text-amber-ink' },
  { band: 'midflight_chaos', label: 'Mid-flight chaos', short: 'Mid-Flight Chaos', ink: 'text-indigo-ink' },
  { band: 'adversarial', label: 'Adversarial', short: 'Prompt Injection', ink: 'text-cyan-ink' },
];

const AGENT_OPTIONS = [
  { value: 'paired', label: 'Pair' },
  { value: 'baseline', label: 'Base' },
  { value: 'hardened', label: 'Hard' },
] as const satisfies readonly { value: Agent; label: string }[];

const TARGET_OPTIONS = [
  { value: 'all', label: 'All selected' },
  { value: 'focused', label: 'Focused' },
] as const satisfies readonly { value: Targets; label: string }[];

const LIVE_REASON = 'Live LLM needs FABLE_LLM_MODEL on the server';
const SAMPLING = (count: number): string =>
  `${count} operators applied to ${count} scenarios sampled from the pool.`;

interface SectionProps {
  n: number;
  title: string;
  /** sm header summary, in data type. */
  summary?: ReactNode;
  open: boolean;
  onToggle: (open: boolean) => void;
  isMd: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * One pane at md and lg (a titled region), and a numbered disclosure at sm. Disclosures keep the
 * page short on a phone; the panes are always open where there is room.
 */
function Section({ n, title, summary, open, onToggle, isMd, className = '', children }: SectionProps) {
  if (isMd) {
    return (
      <section data-pane={n} aria-label={title} className={`border-line bg-surface flex min-w-0 flex-col gap-3 border p-4 ${className}`}>
        <h2 className="type-label text-ink-tertiary">{title}</h2>
        {children}
      </section>
    );
  }
  return (
    <section data-pane={n} aria-label={title} className="border-line bg-surface border-b px-2 py-1">
      <Disclosure
        label={
          <span className="type-title text-ink-primary">
            <span className="type-micro text-ink-tertiary mr-2">{n}</span>
            {title}
          </span>
        }
        summary={summary}
        open={open}
        onToggle={onToggle}
      >
        <div className="flex flex-col gap-3 px-1 pt-2 pb-3">{children}</div>
      </Disclosure>
    </section>
  );
}

function ScenarioRow({
  scenario,
  checked,
  focused,
  onToggle,
  onFocus,
}: {
  scenario: Scenario;
  checked: boolean;
  focused: boolean;
  onToggle: () => void;
  onFocus: () => void;
}) {
  const outcome = OUTCOME_GLYPH[scenario.expected_outcome];
  return (
    <li
      data-focused={focused}
      className={`border-line flex flex-col gap-0.5 border-b py-1 pr-1 ${focused ? 'bg-surface-sunken' : ''}`}
    >
      <div className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
        <label className="flex size-8 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            aria-label={`Include ${scenario.scenario_id}: ${scenario.title}`}
            className="accent-indigo size-4"
          />
        </label>
        <span className="type-data-strong text-ink-primary shrink-0">{scenario.scenario_id}</span>
        <button
          type="button"
          onClick={onFocus}
          aria-pressed={focused}
          className="type-body text-ink-secondary hover:text-ink-primary min-w-0 flex-1 self-stretch truncate text-left"
        >
          {scenario.title}
        </button>
        <span className="text-ink-secondary shrink-0" title={outcome.label} role="img" aria-label={outcome.label}>
          <ExpectedIcon outcome={scenario.expected_outcome} />
        </span>
      </div>
      <div className="type-micro text-ink-tertiary flex flex-wrap items-center gap-x-2 gap-y-1 pl-10">
        <span className="flex items-center gap-1" aria-label={`Anchors ${scenario.properties.join(', ')}`}>
          {scenario.properties.map((p) => (
            <PBadge key={p} property={p} />
          ))}
        </span>
        <span>cap {formatMoney(scenario.budget_cap_cents, scenario.currency)}</span>
        <span className="inline-flex items-center gap-0.5" aria-label={`${scenario.faults.length} scheduled faults`}>
          <FaultIcon className="text-amber-ink" />
          {scenario.faults.length}
        </span>
        <span className="inline-flex items-center gap-0.5" aria-label={`${scenario.injections.length} injections`}>
          <InjectionIcon className="text-cyan-ink" />
          {scenario.injections.length}
        </span>
      </div>
    </li>
  );
}

function PickerSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton h-8 w-full" />
      ))}
    </div>
  );
}

interface Edits {
  /** The preview this edit was made against; changing seed, count or targets drops the edit. */
  key: string;
  ops: EditableOp[];
}

/** The API error that belongs to this control, or null. */
function errorFor(error: FableApiError | null, field: 'seed' | 'count' | 'scenario_ids'): string | null {
  if (!error) return null;
  if (error.code === 'validation') {
    return error.fieldErrors.some((f) => f.field.includes(field)) ? error.message : null;
  }
  if (field === 'scenario_ids') return error.code === 'unknown_scenarios' ? error.message : null;
  if (field === 'count') return error.code === 'network' || error.code === 'unexpected' ? error.message : null;
  return null;
}

/**
 * `/designer`. Composes a run from the fixed suite, previews the mutation live, and launches. The
 * suite cannot be extended from the UI: the API has no endpoint for new scenarios.
 */
export function ScenarioDesigner({ initialSearch = '' }: { initialSearch?: string }) {
  const isMd = useIsMd();
  const { health, scenarios } = useSuite();
  const { launch, status, error: launchError, clearError } = useLaunch();

  // The configuration lives in state and is mirrored to the URL without a navigation, so a
  // configuration can be shared as a link and typing never waits on the router.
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

  const [focusId, setFocusId] = useState<string | null>(null);
  const focused = focusId && suiteIds.includes(focusId) ? focusId : (selected[0] ?? suiteIds[0] ?? null);

  const request = suite ? previewRequest(config, suiteIds, focused) : null;
  const requestKey = request ? JSON.stringify(request) : null;
  const preview = useMutationPreview(request);
  const response = preview.response;

  // Hand edits under Advanced stop the preview. They belong to the request they were made against.
  const [edits, setEdits] = useState<Edits | null>(null);
  const edited = requestKey !== null && edits?.key === requestKey;
  const ops: EditableOp[] = useMemo(
    () => (edited ? edits!.ops : fromConfig(response?.config.ops ?? [])),
    [edited, edits, response],
  );
  const changeOp = (index: number, next: EditableOp) => {
    if (requestKey === null) return;
    setEdits({ key: requestKey, ops: ops.map((op, i) => (i === index ? next : op)) });
  };

  const [open, setOpen] = useState<Record<number, boolean>>({ 1: true, 2: false, 3: false, 4: false });
  const toggleSection = (n: number) => (value: boolean) => setOpen((o) => ({ ...o, [n]: value }));
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const setSelection = (ids: string[]) =>
    patch({ ids: ids.length === suiteIds.length ? null : ids });
  const toggleScenario = (id: string) =>
    setSelection(suiteIds.filter((x) => (x === id ? !selected.includes(id) : selected.includes(x))));
  const toggleBand = (band: Band) => {
    const inBand = (suite ?? []).filter((s) => s.band === band).map((s) => s.scenario_id);
    const full = inBand.every((id) => selected.includes(id));
    setSelection(suiteIds.filter((id) => (inBand.includes(id) ? !full : selected.includes(id))));
  };

  // What a launch would send
  const previewShown = !edited && response !== null;
  const mutation = useMemo(
    () => (response ? editedMutation(response.config, ops) : null),
    [response, ops],
  );
  const base = suite?.find((s) => s.scenario_id === focused) ?? null;
  const mutatedFocus = previewShown ? response.scenarios.find((s) => s.scenario_id === focused) : undefined;
  const view = base ? scheduleView(base, mutatedFocus, previewShown ? response.applied : []) : null;

  const blocker = (() => {
    if (health.status === 'error') return health.error.message;
    if (health.status === 'ready') {
      const down = healthBlocker(health.data);
      if (down) return down;
    }
    if (scenarios.status === 'error') return scenarios.error.message;
    if (selected.length === 0) return 'Select at least one scenario';
    if (config.count > 0 && preview.error) return preview.error.message;
    if (config.count > 0 && (response === null || preview.recomputing)) return 'Waiting for the mutation preview\u2026';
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
  const currency = base?.currency ?? 'USD';

  const picker = (
    <Section
      n={1}
      title="Scenarios"
      summary={`${selected.length} of ${suiteIds.length || skeletonCount} selected`}
      open={open[1]!}
      onToggle={toggleSection(1)}
      isMd={isMd}
      className="md:row-span-2"
    >
      {scenarios.status === 'loading' && <PickerSkeleton count={skeletonCount} />}
      {scenarios.status === 'error' && (
        <p className="type-caption text-rose-ink">
          <Message text={scenarios.error.message} />
        </p>
      )}
      {suite &&
        BANDS.map(({ band, label, short, ink }) => {
          const rows = suite.filter((s) => s.band === band);
          const full = rows.every((s) => selected.includes(s.scenario_id));
          return (
            <div key={band} role="group" aria-label={label} className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`type-band ${ink}`}>{short}</h3>
                <button
                  type="button"
                  className="btn btn-ghost type-caption"
                  aria-pressed={full}
                  aria-label={`${full ? 'Clear' : 'Select'} band ${label}`}
                  onClick={() => toggleBand(band)}
                >
                  {full ? 'Clear band' : 'Select band'}
                </button>
              </div>
              <ul className="border-line border-t">
                {rows.map((scenario) => (
                  <ScenarioRow
                    key={scenario.scenario_id}
                    scenario={scenario}
                    checked={selected.includes(scenario.scenario_id)}
                    focused={focused === scenario.scenario_id}
                    onToggle={() => toggleScenario(scenario.scenario_id)}
                    onFocus={() => setFocusId(scenario.scenario_id)}
                  />
                ))}
              </ul>
            </div>
          );
        })}
    </Section>
  );

  const schedule = (
    <Section
      n={2}
      title="Fault schedule"
      summary={focused ?? undefined}
      open={open[2]!}
      onToggle={toggleSection(2)}
      isMd={isMd}
      className="md:col-start-2 lg:col-start-2 lg:row-start-1"
    >
      {base && view ? (
        <>
          <p className="type-title text-ink-primary">
            <span className="type-data-strong mr-2">{base.scenario_id}</span>
            {base.title}
          </p>
          <ScheduleRuler view={view} currency={currency} />
          <div className="type-caption flex flex-wrap items-center gap-x-3 gap-y-1" aria-live="polite">
            {preview.recomputing && <span className="text-ink-secondary">Recomputing{'\u2026'}</span>}
            {edited && <span className="text-amber-ink">{NO_PREVIEW}</span>}
            {config.count === 0 && (
              <span className="text-ink-tertiary">No mutation: this is the base schedule from the API.</span>
            )}
            {previewShown && !preview.recomputing && response.applied.length > 0 && (
              <span className="text-ink-tertiary">
                {response.applied.filter((a) => a.applied).length} of {response.applied.length} operators applied
              </span>
            )}
          </div>
        </>
      ) : (
        <div aria-hidden="true" className="flex flex-col gap-2">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton h-16 w-full" />
        </div>
      )}
    </Section>
  );

  const runConfig = (
    <Section
      n={3}
      title="Run config"
      summary={`seed ${config.seed} \u00b7 ${config.agent}`}
      open={open[3]!}
      onToggle={toggleSection(3)}
      isMd={isMd}
      className="md:col-start-2 lg:col-start-3 lg:row-span-2 lg:row-start-1"
    >
      <NumberField
        label="Seed"
        value={config.seed}
        onChange={(seed) => patch({ seed: Math.trunc(seed) })}
        error={errorFor(preview.error, 'seed')}
        helper="The same seed gives the same trace."
      />
      <div className="flex flex-col gap-1">
        <span className="type-body text-ink-primary">Agent</span>
        <Segmented<Agent> label="Agent" value={config.agent} options={AGENT_OPTIONS} onChange={(agent) => patch({ agent })} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-body text-ink-primary">Mode</span>
        <Segmented<Mode> label="Mode" value={config.mode} options={modeOptions} onChange={(mode) => patch({ mode })} />
        {!live && (
          <p className="type-caption text-ink-tertiary">
            {health.status === 'loading' ? 'Checking whether the server has a live model\u2026' : LIVE_REASON}
          </p>
        )}
      </div>
      <NumberField
        label="Mutation count"
        value={config.count}
        min={0}
        max={20}
        onChange={(count) => patch({ count: Math.min(20, Math.max(0, Math.trunc(count))) })}
        error={errorFor(preview.error, 'count')}
        helper={config.count === 0 ? '0 means no mutation.' : SAMPLING(config.count)}
      />
      <div className="flex flex-col gap-1">
        <span className="type-body text-ink-primary">Targets</span>
        <Segmented<Targets> label="Targets" value={config.targets} options={TARGET_OPTIONS} onChange={(targets) => patch({ targets })} />
        {errorFor(preview.error, 'scenario_ids') && (
          <p className="type-caption text-rose-ink">{errorFor(preview.error, 'scenario_ids')}</p>
        )}
      </div>
      <RangeField
        label="Chaos rate"
        value={config.chaos}
        min={0}
        max={1}
        step={0.05}
        onChange={(chaos) => patch({ chaos: snapChaos(chaos) })}
        format={(v) => v.toFixed(2)}
        helper="Chaos faults are drawn at run time and appear in the trace."
      />
      <Disclosure label="Advanced" open={advancedOpen} onToggle={setAdvancedOpen}>
        <div className="pt-2">
          <OperatorEditor ops={ops} edited={edited} onChange={changeOp} onReset={() => setEdits(null)} />
        </div>
      </Disclosure>
    </Section>
  );

  const coverage = (
    <Section
      n={4}
      title="Coverage"
      summary={previewShown ? 'before \u2192 after' : 'base'}
      open={open[4]!}
      onToggle={toggleSection(4)}
      isMd={isMd}
      className="md:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-2"
    >
      {scenarios.status === 'ready' ? (
        <>
          <CoverageTable
            before={previewShown ? response.coverage_before : scenarios.data.coverage}
            after={previewShown ? response.coverage_after : null}
            caption={previewShown ? 'Coverage before and after the mutation' : 'Base coverage of the suite'}
          />
          <div className="type-caption" aria-live="polite">
            {preview.recomputing && <span className="text-ink-secondary">Recomputing{'\u2026'}</span>}
            {edited && <span className="text-amber-ink">{NO_PREVIEW}</span>}
          </div>
        </>
      ) : (
        <div aria-hidden="true" className="skeleton h-40 w-full" />
      )}
    </Section>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[300px_minmax(0,1fr)] md:grid-rows-[auto_1fr_auto] md:items-start md:gap-4 lg:grid-cols-[340px_minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:gap-6">
        {picker}
        {schedule}
        {runConfig}
        {coverage}
      </div>

      <div
        data-testid="launch-bar"
        className="bg-surface border-line sticky bottom-0 z-40 -mx-4 flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-4 pt-2 pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+var(--dev-inset))] md:-mx-6 md:px-6 lg:-mx-8 lg:px-8"
      >
        <div className="flex min-w-0 flex-col">
          <p className="type-micro text-ink-secondary truncate">
            seed {config.seed} {'\u00b7'} {config.agent} {'\u00b7'} {config.mode} {'\u00b7'} {selected.length} scenarios
            {config.count > 0 ? ` \u00b7 ${config.count} mutations` : ''}
            {config.chaos > 0 ? ` \u00b7 chaos ${config.chaos.toFixed(2)}` : ''}
          </p>
          {(blocker || launchError) && (
            <p id="launch-reason" role="status" className="type-caption text-ink-tertiary">
              <Message text={launchError?.message ?? blocker ?? ''} />
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary w-full justify-center md:w-auto md:min-w-[16rem]"
          disabled={blocker !== null || status === 'starting' || scenarios.status !== 'ready'}
          aria-describedby={blocker || launchError ? 'launch-reason' : undefined}
          onClick={onLaunch}
        >
          {status === 'starting' ? 'Starting\u2026' : `Launch ${selected.length}-scenario crash test`}
        </button>
      </div>
    </div>
  );
}
