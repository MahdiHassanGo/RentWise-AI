'use client';

import { useCallback, useEffect, useState } from 'react';

const COMPARE_STORAGE_KEY = 'rentwise_compare_ids_v1';
const MAX_COMPARE = 4;

function readIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_COMPARE);
  } catch {
    return [];
  }
}

export function useCompareIds() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    setIds(readIds());
    const onStorage = () => setIds(readIds());
    window.addEventListener('rentwise-compare-updated', onStorage);
    return () => window.removeEventListener('rentwise-compare-updated', onStorage);
  }, []);

  const persist = useCallback((next: string[]) => {
    const clamped = Array.from(new Set(next)).slice(0, MAX_COMPARE);
    setIds(clamped);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(clamped));
      window.dispatchEvent(new Event('rentwise-compare-updated'));
    }
  }, []);

  const toggle = useCallback(
    (id: string) => {
      if (ids.includes(id)) {
        persist(ids.filter((x) => x !== id));
      } else if (ids.length < MAX_COMPARE) {
        persist([...ids, id]);
      }
    },
    [ids, persist],
  );

  const clear = useCallback(() => persist([]), [persist]);

  return { ids, toggle, clear, maxCompare: MAX_COMPARE };
}
