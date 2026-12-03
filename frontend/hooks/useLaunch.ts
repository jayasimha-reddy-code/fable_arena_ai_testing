'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import type { MutationGenerateResponse, StartRunRequest, StartRunResponse } from '@/lib/api-types';
import { startRun } from '@/lib/api';
import { FableApiError } from '@/lib/errors';
import { entriesFromStart, recordRuns } from '@/lib/history';

export type LaunchStatus = 'idle' | 'starting';

export function arenaUrl(response: StartRunResponse): string {
  const params = new URLSearchParams({ run: response.run_id });
  if (response.paired_run_id) params.set('pair', response.paired_run_id);
  return `/?${params.toString()}`;
}

/**
 * Posts `StartRunRequest`, stores the runs in local history, then navigates to the arena with the
 * `launch` transition type so the Command Header can collapse into the docked header mark.
 * `launch()` posts `{}` by default, so every server default applies.
 */
export function useLaunch() {
  const router = useRouter();
  const [status, setStatus] = useState<LaunchStatus>('idle');
  const [error, setError] = useState<FableApiError | null>(null);

  const launch = useCallback(
    async (request: StartRunRequest = {}, generateResponse?: MutationGenerateResponse) => {
      setStatus('starting');
      setError(null);
      try {
        const response = await startRun(request);
        // The Designer's preview is stored with the runs, so the Diff Theater and the P6 chip can
        // show the applied flags without asking the generator again.
        recordRuns(
          entriesFromStart(request, response).map((entry) =>
            generateResponse ? { ...entry, generate_response: generateResponse } : entry,
          ),
        );
        router.push(arenaUrl(response), { transitionTypes: ['launch'] });
      } catch (caught) {
        setError(caught instanceof FableApiError ? caught : new FableApiError('unexpected', String(caught)));
        setStatus('idle');
      }
    },
    [router],
  );

  return { launch, status, error, clearError: () => setError(null) };
}
