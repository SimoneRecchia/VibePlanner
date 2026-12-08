import * as SQLite from 'expo-sqlite';

import type { StorageBackend, StoredDoc } from './store';

interface SqlRow {
  ns: string;
  id: string;
  data: string;
  updated_at: number;
  deleted: number;
}

/** Backend su SQLite (Android / iOS). */
export function createBackend(): StorageBackend {
  let opening: Promise<SQLite.SQLiteDatabase> | null = null;
  const db = () =>
    (opening ??= (async () => {
      const d = await SQLite.openDatabaseAsync('vibeplanner.db');
      await d.execAsync(
        `PRAGMA journal_mode = WAL;
         CREATE TABLE IF NOT EXISTS docs (
           ns TEXT NOT NULL,
           id TEXT NOT NULL,
           data TEXT NOT NULL,
           updated_at INTEGER NOT NULL,
           deleted INTEGER NOT NULL DEFAULT 0,
           PRIMARY KEY (ns, id)
         );
         CREATE TABLE IF NOT EXISTS cache (
           key TEXT PRIMARY KEY NOT NULL,
           value TEXT NOT NULL,
           updated_at INTEGER NOT NULL
         );`,
      );
      return d;
    })());

  return {
    async loadAll(): Promise<StoredDoc[]> {
      const d = await db();
      const rows = await d.getAllAsync<SqlRow>('SELECT ns, id, data, updated_at, deleted FROM docs');
      return rows.map((r) => ({
        ns: r.ns,
        id: r.id,
        data: r.data,
        updatedAt: r.updated_at,
        deleted: r.deleted === 1,
      }));
    },
    async putMany(rows: StoredDoc[]): Promise<void> {
      const d = await db();
      await d.withTransactionAsync(async () => {
        for (const r of rows) {
          await d.runAsync(
            'INSERT OR REPLACE INTO docs (ns, id, data, updated_at, deleted) VALUES (?, ?, ?, ?, ?)',
            [r.ns, r.id, r.data, r.updatedAt, r.deleted ? 1 : 0],
          );
        }
      });
    },
    async cacheGet(key) {
      const d = await db();
      const row = await d.getFirstAsync<{ value: string }>('SELECT value FROM cache WHERE key = ?', [key]);
      return row?.value;
    },
    async cacheSet(key, value) {
      const d = await db();
      await d.runAsync('INSERT OR REPLACE INTO cache (key, value, updated_at) VALUES (?, ?, ?)', [key, value, Date.now()]);
    },
  };
}
