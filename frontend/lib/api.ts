import type {
  DiffReport,
  HealthResponse,
  MutationGenerateRequest,
  MutationGenerateResponse,
  ScenariosResponse,
  StartRunRequest,
  StartRunResponse,
} from './api-types';
import {
  FableApiError,
  dbDownMessage,
  errorFromResponse,
  networkMessage,
  type ApiSource,
  type ErrorContext,
  type ErrorDetail,
} from './errors';

export const DEFAULT_API_BASE = 'http://localhost:8000';

/** `NEXT_PUBLIC_FABLE_API_BASE`, without a trailing slash. Read per call so tests can set it. */
export function apiBase(): string {
  return (process.env.NEXT_PUBLIC_FABLE_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
}

/** `StartedRunInfo.stream_url` is relative to the API, so it takes the base as a prefix. */
export function resolveApiUrl(path: string): string {
  return /^https?:\/\//i.test(path) ? path : `${apiBase()}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function streamUrl(runId: string): string {
  return resolveApiUrl(`/api/runs/${encodeURIComponent(runId)}/stream`);
}

interface RequestOptions {
  signal?: AbortSignal;
  body?: unknown;
}

async function request<T>(
  source: ApiSource,
  method: 'GET' | 'POST',
  path: string,
  { signal, body }: RequestOptions = {},
  ctx: ErrorContext = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(resolveApiUrl(path), {
      method,
      signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new FableApiError('network', networkMessage(apiBase()));
  }
  if (!response.ok) {
    let detail: ErrorDetail = null;
    try {
      detail = ((await response.json()) as { detail?: ErrorDetail }).detail ?? null;
    } catch {
      detail = null;
    }
    throw errorFromResponse(source, response.status, detail, ctx);
  }
  return (await response.json()) as T;
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('health', 'GET', '/api/health', { signal });
}

export function getScenarios(signal?: AbortSignal): Promise<ScenariosResponse> {
  return request<ScenariosResponse>('scenarios', 'GET', '/api/scenarios', { signal });
}

/** The command header posts `{}` so every server default applies. */
export function startRun(body: StartRunRequest = {}, signal?: AbortSignal): Promise<StartRunResponse> {
  return request<StartRunResponse>('start', 'POST', '/api/runs/start', { signal, body });
}

export function compareRuns(runId: string, other?: string, signal?: AbortSignal): Promise<DiffReport> {
  const query = other ? `?other=${encodeURIComponent(other)}` : '';
  return request<DiffReport>(
    'compare',
    'GET',
    `/api/runs/${encodeURIComponent(runId)}/compare${query}`,
    { signal },
    { runId },
  );
}

export function generateMutations(
  body: MutationGenerateRequest,
  signal?: AbortSignal,
): Promise<MutationGenerateResponse> {
  return request<MutationGenerateResponse>('mutations', 'POST', '/api/mutations/generate', {
    signal,
    body,
  });
}

/** The launch button's disabled reason, or null when new runs can be recorded. */
export function healthBlocker(health: HealthResponse): string | null {
  return health.db_ok ? null : dbDownMessage(health.duckdb_path);
}

/**
 * `EventSource` hides the status code, so a stream that closed before it ever opened is probed
 * once with `fetch` to tell "run isn't in this ledger" (404) from a dead API.
 */
export async function probeStream(runId: string, signal?: AbortSignal): Promise<FableApiError | null> {
  const controller = new AbortController();
  signal?.addEventListener('abort', () => controller.abort(), { once: true });
  try {
    const response = await fetch(streamUrl(runId), {
      headers: { Accept: 'text/event-stream' },
      signal: controller.signal,
    });
    void response.body?.cancel();
    controller.abort();
    if (response.status === 404) return errorFromResponse('stream', 404, null, { runId });
    return response.ok ? null : errorFromResponse('stream', response.status, null, { runId });
  } catch {
    return new FableApiError('network', networkMessage(apiBase()));
  }
}
