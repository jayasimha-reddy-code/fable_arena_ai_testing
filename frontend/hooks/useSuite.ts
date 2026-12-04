'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HealthResponse, ScenariosResponse } from '@/lib/api-types';
import { getHealth, getScenarios } from '@/lib/api';
import { FableApiError } from '@/lib/errors';

export type Loadable<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: FableApiError };

interface Suite {
  health: Loadable<HealthResponse>;
  scenarios: Loadable<ScenariosResponse>;
  retry: () => void;
}

const asError = (error: unknown): FableApiError =>
  error instanceof FableApiError ? error : new FableApiError('unexpected', String(error));

/**
 * Last good responses, kept for the page's lifetime so moving between `/`, `/designer` and
 * `/diff` shows the suite immediately. Each mount still revalidates in the background.
 */
const cache: { health?: HealthResponse; scenarios?: ScenariosResponse } = {};


/**
 * Health and the scenario suite, fetched in parallel. They are independent, so a failure of one
 * never blocks the other.
 */
export function useSuite(): Suite {
  // The first render always matches the server (loading); the cache is applied right after mount,
  // so a Suspense boundary that hydrates late never sees different text than the server sent.
  const [health, setHealth] = useState<Loadable<HealthResponse>>({ status: 'loading' });
  const [scenarios, setScenarios] = useState<Loadable<ScenariosResponse>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cache.health) setHealth({ status: 'ready', data: cache.health });
    if (cache.scenarios) setScenarios({ status: 'ready', data: cache.scenarios });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void getHealth(signal).then(
      (data) => {
        cache.health = data;
        setHealth({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!signal.aborted) setHealth({ status: 'error', error: asError(error) });
      },
    );
    void getScenarios(signal).then(
      (data) => {
        cache.scenarios = data;
        setScenarios({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!signal.aborted) setScenarios({ status: 'error', error: asError(error) });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  // Stable, so memoized consumers (the landing copy) do not re-render when the page does.
  const retry = useCallback(() => {
    setHealth({ status: 'loading' });
    setScenarios({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { health, scenarios, retry };
}
