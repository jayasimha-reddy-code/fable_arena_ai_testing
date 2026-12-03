'use client';

import { useEffect, useState } from 'react';
import type { MutationGenerateRequest, MutationGenerateResponse } from '@/lib/api-types';
import { generateMutations } from '@/lib/api';
import { FableApiError } from '@/lib/errors';

/** Every change is debounced this long before a request is sent (frontend/DESIGN.md, "V4"). */
export const PREVIEW_DEBOUNCE_MS = 250;

export interface MutationPreview {
  /** The latest response. It stays on screen while the next one is computed. */
  response: MutationGenerateResponse | null;
  /** A request for the current parameters is pending: show "Recomputing…" next to the old preview. */
  recomputing: boolean;
  error: FableApiError | null;
}

const asError = (error: unknown): FableApiError =>
  error instanceof FableApiError ? error : new FableApiError('unexpected', String(error));

/**
 * Live `POST /api/mutations/generate`. Parameters are debounced 250ms and a request superseded by a
 * newer one is aborted, so only the latest parameters ever land. `request` null means there is
 * nothing to preview (count 0, or hand edits that stopped the preview).
 */
export function useMutationPreview(request: Required<MutationGenerateRequest> | null): MutationPreview {
  const key = request === null ? null : JSON.stringify(request);
  const [resolved, setResolved] = useState<{ key: string; data: MutationGenerateResponse } | null>(null);
  const [failed, setFailed] = useState<{ key: string; error: FableApiError } | null>(null);

  useEffect(() => {
    if (key === null) return;
    const body = JSON.parse(key) as Required<MutationGenerateRequest>;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      generateMutations(body, controller.signal).then(
        (data) => {
          setResolved({ key, data });
          setFailed(null);
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setFailed({ key, error: asError(error) });
        },
      );
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);

  if (key === null) return { response: null, recomputing: false, error: null };
  return {
    response: resolved?.data ?? null,
    recomputing: resolved?.key !== key && failed?.key !== key,
    error: failed?.key === key ? failed.error : null,
  };
}
