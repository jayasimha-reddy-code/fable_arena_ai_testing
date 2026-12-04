'use client';

import { useMemo, useState } from 'react';
import { NO_PREVIEW, OperatorEditor } from '@/components/designer/OperatorEditor';
import { FaultSchedule } from '@/components/designer/FaultSchedule';
import { Disclosure } from '@/components/ui/Disclosure';
import { NumberField, RangeField } from '@/components/ui/Fields';
import { Message } from '@/components/ui/Message';
import { Segmented } from '@/components/ui/Segmented';
import { useLaunch } from '@/hooks/useLaunch';
import { useMutationPreview } from '@/hooks/useMutationPreview';
import { useSuite } from '@/hooks/useSuite';
import {
  anyInvalid,
  editedMutation,
  fromConfig,
  scenarioIdsFor,
  scheduleView,
  snapChaos,
  type EditableOp,
} from '@/lib/designer-model';
import type { FableApiError } from '@/lib/errors';
import { mutationConfigsEqual } from '@/lib/integrity';
import { useArena } from './ArenaContext';

type Scope = 'focused' | 'running' | 'rail';

const SCOPE_OPTIONS = [
  { value: 'focused', label: 'Focused', ariaLabel: 'The focused scenario' },
  { value: 'running', label: 'Running', ariaLabel: 'All running scenarios' },
  { value: 'rail', label: 'Rail', ariaLabel: 'The whole rail selection' },
] as const;

const SCOPE_NOTE: Record<Scope, string> = {
  focused: 'Only the scenario focused on the map.',
  running: 'Every scenario in the loaded run.',
  rail: 'Every scenario listed in the rail.',
};

const fieldError = (error: FableApiError | null, field: string): string | null => {
  if (!error) return null;
  if (error.code === 'validation') return error.fieldErrors.some((f) => f.field.includes(field)) ? error.message : null;
  if (field === 'scenario_ids') return error.code === 'unknown_scenarios' ? error.message : null;
  if (field === 'count') return error.code === 'network' || error.code === 'unexpected' ? error.message : null;
  return null;
};

/**
 * The Fault injector tab. It configures the next run: the API cannot change a run that has
 * started. Each change is debounced 250ms and sent with an `AbortController`; the summary and the
 * mini schedule come from the response, and the previous preview stays up while a new one loads.
 */
export function FaultInjectorTab() {
  const { state, actions } = useArena();
  const { scenarios } = useSuite();
  const { launch, status, error: launchError, clearError } = useLaunch();
  const started = state.runStarted;
  const focusedId = state.focusedScenarioId;

  const [seedDraft, setSeedDraft] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [scope, setScope] = useState<Scope>('running');
  const [chaosDraft, setChaosDraft] = useState<number | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const seed = seedDraft ?? started?.seed ?? 1337;
  const chaos = chaosDraft ?? started?.chaos_rate ?? 0;

  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;
  const suiteIds = useMemo(() => suite?.map((s) => s.scenario_id) ?? [], [suite]);

  const poolIds = useMemo((): string[] | null => {
    if (scope === 'focused') return focusedId ? [focusedId] : null;
    if (scope === 'running') return started ? scenarioIdsFor(started.scenario_ids, suiteIds) : null;
    return null;
  }, [scope, focusedId, started, suiteIds]);

  const request = count >= 1 ? { seed, count, scenario_ids: poolIds } : null;
  const requestKey = request ? JSON.stringify(request) : null;
  const preview = useMutationPreview(request);
  const response = preview.response;

  // Hand edits belong to the preview they were made against; a new seed, count or scope drops them.
  const [edits, setEdits] = useState<{ key: string; ops: EditableOp[] } | null>(null);
  const edited = requestKey !== null && edits?.key === requestKey;
  const ops = useMemo(() => (edited ? edits!.ops : fromConfig(response?.config.ops ?? [])), [edited, edits, response]);
  const changeOp = (index: number, next: EditableOp) => {
    if (requestKey === null) return;
    setEdits({ key: requestKey, ops: ops.map((op, i) => (i === index ? next : op)) });
  };

  const previewShown = !edited && response !== null;
  const base = suite?.find((s) => s.scenario_id === focusedId) ?? null;
  const view = base
    ? scheduleView(base, previewShown ? response.scenarios.find((s) => s.scenario_id === base.scenario_id) : undefined, previewShown ? response.applied : [])
    : null;
  const appliedCount = previewShown ? response.applied.filter((a) => a.applied).length : 0;

  const blocker = (() => {
    if (!started) return 'Waiting for the run to start\u2026';
    if (count >= 1 && preview.error) return preview.error.message;
    if (count >= 1 && (response === null || preview.recomputing)) return 'Waiting for the mutation preview\u2026';
    if (anyInvalid(ops)) return 'Fix the highlighted operator parameters.';
    return null;
  })();

  const rerun = () => {
    const body = actions.rerunRequest();
    if (!body) return;
    const mutation = count >= 1 && response ? editedMutation(response.config, ops) : null;
    const keep = response && mutation && mutationConfigsEqual(mutation, response.config) ? response : undefined;
    void launch({ ...body, seed, mutation, chaos_rate: chaos }, keep);
  };

  const reset = () => {
    clearError();
  };

  return (
    <section id="fault-injector" tabIndex={-1} aria-label="Quick fault injector" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <p className="type-caption text-ink-tertiary">
        This configures the next run. The API cannot change a run that has already started.
      </p>

      <NumberField
        label="Mutation count"
        value={count}
        min={0}
        max={20}
        onChange={(value) => {
          reset();
          setCount(Math.min(20, Math.max(0, Math.trunc(value))));
        }}
        error={fieldError(preview.error, 'count')}
        helper={count === 0 ? '0 means no mutation.' : `${count} operators applied to ${count} scenarios sampled from the pool.`}
      />

      <div className="flex flex-col gap-1">
        <span className="type-body text-ink-primary">Target scope</span>
        <Segmented<Scope> label="Target scope" value={scope} options={SCOPE_OPTIONS} onChange={(value) => { reset(); setScope(value); }} />
        <p className="type-caption text-ink-tertiary">{fieldError(preview.error, 'scenario_ids') ?? SCOPE_NOTE[scope]}</p>
      </div>

      <NumberField
        label="Seed"
        value={seed}
        onChange={(value) => {
          reset();
          setSeedDraft(Math.trunc(value));
        }}
        error={fieldError(preview.error, 'seed')}
        helper="Defaults to the loaded run's seed."
      />

      <RangeField
        label="Chaos rate"
        value={chaos}
        min={0}
        max={1}
        step={0.05}
        onChange={(value) => setChaosDraft(snapChaos(value))}
        format={(v) => v.toFixed(2)}
        helper="Chaos faults are drawn at run time and appear in the trace."
      />

      {count >= 1 && (
        <div className="border-line flex flex-col gap-2 border-t pt-3" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-label text-ink-tertiary">Preview</h3>
            <span className="type-caption text-ink-secondary">
              {preview.recomputing
                ? `Recomputing\u2026`
                : edited
                  ? NO_PREVIEW
                  : response
                    ? `${appliedCount} of ${response.applied.length} ops applied`
                    : null}
            </span>
          </div>
          {previewShown && view && base && (
            <>
              <p className="type-caption text-ink-secondary">
                <span className="type-data-strong text-ink-primary mr-2">{base.scenario_id}</span>
                {base.title}
              </p>
              <FaultSchedule view={view} currency={base.currency} />
            </>
          )}
        </div>
      )}

      <Disclosure label="Advanced" open={advanced} onToggle={setAdvanced}>
        <div className="pt-2">
          <OperatorEditor ops={ops} edited={edited} onChange={changeOp} onReset={() => setEdits(null)} />
        </div>
      </Disclosure>

      <div className="flex flex-col gap-1">
        <button
          type="button"
          className="btn btn-primary justify-center"
          disabled={blocker !== null || status === 'starting'}
          aria-describedby={blocker || launchError ? 'rerun-reason' : undefined}
          onClick={rerun}
        >
          {status === 'starting' ? 'Starting\u2026' : 'Re-run with Faults'}
        </button>
        {(launchError || blocker) && (
          <p id="rerun-reason" role="status" className="type-caption text-ink-tertiary">
            <Message text={launchError?.message ?? blocker ?? ''} />
          </p>
        )}
      </div>
    </section>
  );
}
