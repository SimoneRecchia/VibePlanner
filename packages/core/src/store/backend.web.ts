import type { StorageBackend, StoredDoc } from './store';

const KEY = 'vibeplanner.docs.v1';
const CACHE = 'vibeplanner.cache.';
const memory = new Map<string, string>();

/** Backend per l'anteprima nel browser: tutto in localStorage. */
export function createBackend(): StorageBackend {
  const read = (): Record<string, StoredDoc> => {
    try {
      return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}');
    } catch {
      return {};
    }
  };
  return {
    async loadAll() {
      return Object.values(read());
    },
    async putMany(rows) {
      const all = read();
      for (const r of rows) all[`${r.ns}\u0000${r.id}`] = r;
      globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
    },
    async cacheGet(key) {
      return memory.get(key) ?? globalThis.localStorage?.getItem(CACHE + key) ?? undefined;
    },
    async cacheSet(key, value) {
      memory.set(key, value);
      try {
        globalThis.localStorage?.setItem(CACHE + key, value);
      } catch {
        // Spazio del browser esaurito: resta solo in memoria.
      }
    },
  };
}
