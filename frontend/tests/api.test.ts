import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  compareRuns,
  generateMutations,
  getHealth,
  getScenarios,
  resolveApiUrl,
  startRun,
  streamUrl,
} from '@/lib/api';
import {
  FableApiError,
  HASH_MISMATCH_MESSAGE,
  dbDownMessage,
  errorFromResponse,
  invariantBreachMessage,
  networkMessage,
  runFailedMessage,
  streamGapMessage,
} from '@/lib/errors';

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('API base', () => {
  it('defaults to the local API and prefixes relative stream_url', () => {
    expect(resolveApiUrl('/api/runs/run-1/stream')).toBe(
      'http://localhost:8000/api/runs/run-1/stream',
    );
    expect(streamUrl('run-1')).toBe('http://localhost:8000/api/runs/run-1/stream');
  });

  it('honours NEXT_PUBLIC_FABLE_API_BASE and trims the trailing slash', () => {
    vi.stubEnv('NEXT_PUBLIC_FABLE_API_BASE', 'https://api.example.test/');
    expect(resolveApiUrl('/api/health')).toBe('https://api.example.test/api/health');
  });

  it('leaves absolute URLs alone', () => {
    expect(resolveApiUrl('https://other.test/x')).toBe('https://other.test/x');
  });
});

describe('typed endpoint wrappers', () => {
  it('calls the request/response endpoints with the right method, path and body', async () => {
    const fetchMock = vi.fn(async () => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await getHealth();
    await getScenarios();
    await startRun({});
    await compareRuns('run-1', 'run-2');
    await generateMutations({ seed: 7, count: 3, scenario_ids: null });
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      'GET http://localhost:8000/api/health',
      'GET http://localhost:8000/api/scenarios',
      'POST http://localhost:8000/api/runs/start',
      'GET http://localhost:8000/api/runs/run-1/compare?other=run-2',
      'POST http://localhost:8000/api/mutations/generate',
    ]);
    expect(calls[2]![1].body).toBe('{}');
    expect(calls[4]![1].body).toBe('{"seed":7,"count":3,"scenario_ids":null}');
  });
});

describe('error catalog: exact copy', () => {
  it('maps a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const error = await getHealth().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FableApiError);
    expect((error as FableApiError).message).toBe(
      "Can't reach the FABLE API at http://localhost:8000. Start it with `uv run uvicorn backend.api.main:app --port 8000`.",
    );
    expect((error as FableApiError).retryable).toBe(true);
  });

  it('rethrows aborts untouched', async () => {
    const abort = new DOMException('aborted', 'AbortError');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(abort)));
    await expect(getHealth()).rejects.toBe(abort);
  });

  it('maps a backend HTTPException through fetch', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(404, { detail: 'unknown run run-9' })));
    const error = await compareRuns('run-9').catch((e: unknown) => e);
    expect((error as FableApiError).message).toBe("Run run-9 isn't in this trace ledger.");
  });

  it('db_ok false', () => {
    expect(dbDownMessage('C:/x/fable.duckdb')).toBe(
      "The trace ledger at C:/x/fable.duckdb isn't responding, so new runs can't be recorded.",
    );
  });

  it('start 409 shows the server detail verbatim', () => {
    const e = errorFromResponse('start', 409, 'live_llm mode needs FABLE_LLM_MODEL');
    expect(e.message).toBe('live_llm mode needs FABLE_LLM_MODEL');
    expect(e.code).toBe('live_unavailable');
  });

  it('start and mutations 422 unknown scenario ids', () => {
    const detail = "unknown scenario ids: ['S98', 'S99']";
    expect(errorFromResponse('start', 422, detail).message).toBe('Unknown scenario ids: S98, S99.');
    expect(errorFromResponse('mutations', 422, detail).message).toBe(
      'Unknown scenario ids: S98, S99.',
    );
  });

  it('422 request validation names the field and carries it for inline display', () => {
    const e = errorFromResponse('mutations', 422, [
      { loc: ['body', 'count'], msg: 'Input should be less than or equal to 20' },
    ]);
    expect(e.message).toBe('The API rejected count: Input should be less than or equal to 20.');
    expect(e.fieldErrors).toEqual([
      { field: 'count', msg: 'Input should be less than or equal to 20' },
    ]);
  });

  it('stream 404', () => {
    expect(errorFromResponse('stream', 404, 'unknown run run-9', { runId: 'run-9' }).message).toBe(
      "Run run-9 isn't in this trace ledger. It may have been recorded against a different DuckDB file.",
    );
  });

  it('compare 404 for the run and for other', () => {
    expect(errorFromResponse('compare', 404, 'unknown run run-3').message).toBe(
      "Run run-3 isn't in this trace ledger.",
    );
    expect(errorFromResponse('compare', 404, 'unknown run run-4').message).toBe(
      "Run run-4 isn't in this trace ledger.",
    );
  });

  it.each([
    [
      'run has no paired run; pass ?other=<run_id>',
      'This run has no paired run. Pick a baseline and a hardened run.',
      'no_pair',
    ],
    [
      'compare needs one baseline and one hardened run',
      'Diff needs one baseline and one hardened run.',
      'not_baseline_hardened',
    ],
    ["runs not completed: ['run-1']", 'Waiting for both runs to finish…', 'not_completed'],
    [
      "runs are not comparable: ['seed', 'chaos_rate']",
      "These runs can't be compared: seed, chaos_rate differ.",
      'not_comparable',
    ],
  ])('compare 409 %s', (detail, message, code) => {
    const e = errorFromResponse('compare', 409, detail);
    expect(e.message).toBe(message);
    expect(e.code).toBe(code);
  });

  it('stream-derived messages', () => {
    expect(runFailedMessage('RuntimeError: boom')).toBe(
      'Run failed: RuntimeError: boom. Events up to the failure are still replayable.',
    );
    expect(invariantBreachMessage('S08')).toBe(
      'Sandbox invariant breach in S08. This is a harness bug, not an agent result.',
    );
    expect(streamGapMessage(12, 15)).toBe(
      'Stream gap: seq 12 to 15. The ledger in DuckDB is still complete; reload to re-read it.',
    );
    expect(HASH_MISMATCH_MESSAGE).toBe("The events received don't match the recorded trace hash.");
    expect(networkMessage('http://x')).toContain('http://x');
  });
});
