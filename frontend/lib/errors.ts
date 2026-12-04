/**
 * The error catalog from frontend/DESIGN.md ("States > Error catalog"), word for word.
 * Every `HTTPException` in backend/api/main.py and every client-side check maps to one entry.
 */

export type ApiSource = 'health' | 'scenarios' | 'start' | 'stream' | 'compare' | 'mutations';

export type FableErrorCode =
  | 'network'
  | 'db_down'
  | 'live_unavailable'
  | 'unknown_scenarios'
  | 'validation'
  | 'run_not_found'
  | 'compare_run_not_found'
  | 'no_pair'
  | 'not_baseline_hardened'
  | 'not_completed'
  | 'not_comparable'
  | 'unexpected';

export interface FieldError {
  field: string;
  msg: string;
}

export interface ErrorContext {
  runId?: string;
  base?: string;
}

export class FableApiError extends Error {
  readonly code: FableErrorCode;
  readonly status: number | null;
  readonly fieldErrors: readonly FieldError[];

  constructor(
    code: FableErrorCode,
    message: string,
    status: number | null = null,
    fieldErrors: readonly FieldError[] = [],
  ) {
    super(message);
    this.name = 'FableApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  /** The only error a Retry button can fix by itself. */
  get retryable(): boolean {
    return this.code === 'network';
  }
}

export const HASH_MISMATCH_MESSAGE = "The events received don't match the recorded trace hash.";
export const WAITING_MESSAGE = 'Waiting for both runs to finish…';

export function networkMessage(base: string): string {
  return `Can't reach the FABLE API at ${base}. Start it with \`uv run uvicorn backend.api.main:app --port 8000\`.`;
}

export function dbDownMessage(duckdbPath: string): string {
  return `The trace ledger at ${duckdbPath} isn't responding, so new runs can't be recorded.`;
}

export function unknownScenariosMessage(ids: string): string {
  return `Unknown scenario ids: ${ids}.`;
}

export function streamNotFoundMessage(runId: string): string {
  return `Run ${runId} isn't in this trace ledger. It may have been recorded against a different DuckDB file.`;
}

export function compareNotFoundMessage(runId: string): string {
  return `Run ${runId} isn't in this trace ledger.`;
}

export function notComparableMessage(fields: string): string {
  return `These runs can't be compared: ${fields} differ.`;
}

export function runFailedMessage(error: string | null): string {
  return `Run failed: ${error ?? 'no error recorded'}. Events up to the failure are still replayable.`;
}

export function invariantBreachMessage(scenarioId: string): string {
  return `Sandbox invariant breach in ${scenarioId}. This is a harness bug, not an agent result.`;
}

export function streamGapMessage(from: number, to: number): string {
  return `Stream gap: seq ${from} to ${to}. The ledger in DuckDB is still complete; reload to re-read it.`;
}

const NO_PAIR = 'This run has no paired run. Pick a baseline and a hardened run.';
const NOT_BASELINE_HARDENED = 'Diff needs one baseline and one hardened run.';

/** FastAPI `detail`: a string for `HTTPException`, a list of `{loc, msg}` for validation. */
export type ErrorDetail = string | readonly { loc?: readonly (string | number)[]; msg?: string }[] | null;

/** Pulls `S01, S02` out of the backend's `unknown scenario ids: ['S01', 'S02']`. */
export function parseScenarioIds(detail: string): string {
  const inner = /\[(.*)\]/.exec(detail)?.[1] ?? '';
  const ids = inner
    .split(',')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  return ids.length > 0 ? ids.join(', ') : detail;
}

function parseFieldErrors(detail: ErrorDetail): FieldError[] {
  if (!Array.isArray(detail)) return [];
  return (detail as Exclude<ErrorDetail, string | null>).map((item) => {
    const loc = (item.loc ?? []).filter((p) => p !== 'body' && p !== 'query');
    return { field: loc.join('.') || 'request', msg: item.msg ?? 'invalid value' };
  });
}

function lastQuoted(detail: string): string {
  return /unknown run (\S+)/.exec(detail)?.[1] ?? detail;
}

/** Maps one non-2xx backend response to its catalog entry. */
export function errorFromResponse(
  source: ApiSource,
  status: number,
  detail: ErrorDetail,
  ctx: ErrorContext = {},
): FableApiError {
  const text = typeof detail === 'string' ? detail : '';

  if (status === 422 && Array.isArray(detail)) {
    const fieldErrors = parseFieldErrors(detail);
    const first = fieldErrors[0] ?? { field: 'request', msg: 'invalid value' };
    return new FableApiError(
      'validation',
      `The API rejected ${first.field}: ${first.msg}.`,
      status,
      fieldErrors,
    );
  }
  if (status === 422 && text.startsWith('unknown scenario ids')) {
    return new FableApiError('unknown_scenarios', unknownScenariosMessage(parseScenarioIds(text)), status);
  }
  if (source === 'start' && status === 409) {
    return new FableApiError('live_unavailable', text, status);
  }
  if (source === 'stream' && status === 404) {
    return new FableApiError('run_not_found', streamNotFoundMessage(ctx.runId ?? lastQuoted(text)), status);
  }
  if (source === 'compare' && status === 404) {
    return new FableApiError('compare_run_not_found', compareNotFoundMessage(lastQuoted(text)), status);
  }
  if (source === 'compare' && status === 409) {
    if (text.startsWith('run has no paired run')) return new FableApiError('no_pair', NO_PAIR, status);
    if (text.startsWith('compare needs one baseline')) {
      return new FableApiError('not_baseline_hardened', NOT_BASELINE_HARDENED, status);
    }
    if (text.startsWith('runs not completed')) {
      return new FableApiError('not_completed', WAITING_MESSAGE, status);
    }
    if (text.startsWith('runs are not comparable')) {
      const fields = /\[(.*)\]/.exec(text)?.[1] ?? '';
      const list = fields
        .split(',')
        .map((f) => f.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
        .join(', ');
      return new FableApiError('not_comparable', notComparableMessage(list || 'parameters'), status);
    }
  }
  return new FableApiError(
    'unexpected',
    `The FABLE API answered ${status}${text ? `: ${text}` : ''}.`,
    status,
  );
}
