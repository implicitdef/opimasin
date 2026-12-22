interface StoredCache<T> {
  fingerprint: string;
  /** Least recently used first. */
  entries: [key: string, value: T][];
}

export interface LookupCache<T> {
  get: (key: string) => T | undefined;
  set: (key: string, value: T) => void;
}

/**
 * A cache in localStorage that keeps the `maxEntries` most recently used
 * answers. `fingerprint` identifies how the answers are made (model, prompt):
 * when it changes, the old answers are dropped.
 */
export function createLookupCache<T>(
  storageKey: string,
  fingerprint: string,
  maxEntries: number,
): LookupCache<T> {
  // Read every time, so that several open tabs share the same cache.
  function read(): [string, T][] {
    try {
      const raw = localStorage.getItem(storageKey);
      const stored = raw ? (JSON.parse(raw) as StoredCache<T>) : null;
      return stored?.fingerprint === fingerprint ? stored.entries : [];
    } catch {
      return [];
    }
  }

  function set(key: string, value: T) {
    const entries = read().filter(([k]) => k !== key);
    entries.push([key, value]);
    const stored: StoredCache<T> = {
      fingerprint,
      entries: entries.slice(-maxEntries),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(stored));
    } catch {
      // ignore write failures: the answer just won't be cached
    }
  }

  function get(key: string): T | undefined {
    const value = read().find(([k]) => k === key)?.[1];
    // Marks it as recently used.
    if (value !== undefined) set(key, value);
    return value;
  }

  return { get, set };
}
