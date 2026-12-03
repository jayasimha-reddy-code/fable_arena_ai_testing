'use client';

import { useSyncExternalStore } from 'react';
import {
  getHistorySnapshot,
  getServerHistorySnapshot,
  subscribeHistory,
  type RunHistoryEntry,
} from '@/lib/history';

/** Local run history ("on this device"). Empty on the server, so hydration never mismatches. */
export function useRunHistory(): readonly RunHistoryEntry[] {
  return useSyncExternalStore(subscribeHistory, getHistorySnapshot, getServerHistorySnapshot);
}
