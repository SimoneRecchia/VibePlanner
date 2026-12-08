import type { Collection, Doc } from '../types';

/** Riga come viene salvata e sincronizzata. `data` è il JSON del documento. */
export interface StoredDoc {
  ns: string;
  id: string;
  data: string;
  updatedAt: number;
  deleted: boolean;
}

export interface StorageBackend {
  loadAll(): Promise<StoredDoc[]>;
  putMany(rows: StoredDoc[]): Promise<void>;
  /** Cache locale, fuori dalla sincronizzazione. */
  cacheGet(key: string): Promise<string | undefined>;
  cacheSet(key: string, value: string): Promise<void>;
}

export class MemoryBackend implements StorageBackend {
  rows = new Map<string, StoredDoc>();
  cache = new Map<string, string>();
  async loadAll() {
    return [...this.rows.values()];
  }
  async putMany(rows: StoredDoc[]) {
    for (const r of rows) this.rows.set(`${r.ns}\u0000${r.id}`, r);
  }
  async cacheGet(key: string) {
    return this.cache.get(key);
  }
  async cacheSet(key: string, value: string) {
    this.cache.set(key, value);
  }
}

let idCounter = 0;
export function newId(): string {
  idCounter = (idCounter + 1) % 1296;
  return (
    Date.now().toString(36) +
    idCounter.toString(36).padStart(2, '0') +
    Math.random().toString(36).slice(2, 8)
  );
}

interface Row {
  doc: Record<string, unknown> | null;
  updatedAt: number;
  deleted: boolean;
}

/**
 * Archivio a documenti tenuto in memoria e scritto sul backend (SQLite sul telefono).
 * Ogni modulo vede solo le proprie collezioni; le cancellazioni lasciano una "lapide"
 * così la sincronizzazione tra dispositivi può propagarle.
 */
export class DocStore {
  private cols = new Map<string, Map<string, Row>>();
  private snapshots = new Map<string, Doc<object>[]>();
  private listeners = new Map<string, Set<() => void>>();
  private anyListeners = new Set<() => void>();
  private pending: StoredDoc[] = [];
  private flushing: Promise<void> | null = null;

  constructor(
    private backend: StorageBackend,
    private clock: () => number = Date.now,
  ) {}

  async load(): Promise<void> {
    const rows = await this.backend.loadAll();
    for (const r of rows) this.setRow(r);
  }

  private setRow(r: StoredDoc) {
    let col = this.cols.get(r.ns);
    if (!col) this.cols.set(r.ns, (col = new Map()));
    let doc: Record<string, unknown> | null = null;
    if (!r.deleted) {
      try {
        doc = JSON.parse(r.data);
      } catch {
        doc = null;
      }
    }
    col.set(r.id, { doc, updatedAt: r.updatedAt, deleted: r.deleted || doc === null });
    this.snapshots.delete(r.ns);
  }

  private write(ns: string, id: string, doc: Record<string, unknown> | null) {
    const updatedAt = this.clock();
    const row: StoredDoc = {
      ns,
      id,
      data: doc ? JSON.stringify(doc) : '',
      updatedAt,
      deleted: doc === null,
    };
    this.setRow(row);
    this.pending.push(row);
    this.scheduleFlush();
    this.notify(ns);
  }

  private scheduleFlush() {
    if (this.flushing) return;
    this.flushing = Promise.resolve().then(async () => {
      while (this.pending.length) {
        const batch = this.pending;
        this.pending = [];
        try {
          await this.backend.putMany(batch);
        } catch (e) {
          console.warn('[store] scrittura fallita', e);
        }
      }
      this.flushing = null;
    });
  }

  /** Attende che le scritture in sospeso arrivino sul backend. */
  async flush(): Promise<void> {
    while (this.flushing) await this.flushing;
  }

  private notify(ns: string) {
    this.listeners.get(ns)?.forEach((l) => l());
    this.anyListeners.forEach((l) => l());
  }

  subscribe(listener: () => void): () => void {
    this.anyListeners.add(listener);
    return () => this.anyListeners.delete(listener);
  }

  collection<T extends object>(ns: string): Collection<T> {
    const store = this;
    const rows = () => {
      let col = store.cols.get(ns);
      if (!col) store.cols.set(ns, (col = new Map()));
      return col;
    };
    return {
      all(): Doc<T>[] {
        let snap = store.snapshots.get(ns);
        if (!snap) {
          snap = [];
          for (const row of rows().values()) if (!row.deleted && row.doc) snap.push(row.doc as Doc<object>);
          snap.sort((a, b) => a.createdAt - b.createdAt);
          store.snapshots.set(ns, snap);
        }
        return snap as Doc<T>[];
      },
      get(id) {
        const row = rows().get(id);
        return row && !row.deleted ? (row.doc as Doc<T>) : undefined;
      },
      insert(data, id = newId()) {
        const now = store.clock();
        const doc = { ...data, id, createdAt: now, updatedAt: now } as Doc<T>;
        store.write(ns, id, doc);
        return doc;
      },
      put(id, data) {
        const existing = this.get(id);
        const now = store.clock();
        const doc = { ...data, id, createdAt: existing?.createdAt ?? now, updatedAt: now } as Doc<T>;
        store.write(ns, id, doc);
        return doc;
      },
      update(id, patch) {
        const existing = this.get(id);
        if (!existing) return undefined;
        const doc = { ...existing, ...patch, id, updatedAt: store.clock() } as Doc<T>;
        store.write(ns, id, doc);
        return doc;
      },
      remove(id) {
        if (rows().has(id)) store.write(ns, id, null);
      },
      subscribe(listener) {
        let set = store.listeners.get(ns);
        if (!set) store.listeners.set(ns, (set = new Set()));
        set.add(listener);
        return () => set.delete(listener);
      },
    };
  }

  /** Cancella tutti i dati i cui namespace iniziano con il prefisso (disinstallazione di un modulo). */
  removeNamespace(prefix: string) {
    for (const [ns, col] of this.cols) {
      if (ns !== prefix && !ns.startsWith(prefix + '/')) continue;
      for (const [id, row] of col) if (!row.deleted) this.write(ns, id, null);
    }
  }

  // --- sincronizzazione -----------------------------------------------------

  exportAll(): StoredDoc[] {
    const out: StoredDoc[] = [];
    for (const [ns, col] of this.cols) {
      for (const [id, row] of col) {
        out.push({
          ns,
          id,
          data: row.doc ? JSON.stringify(row.doc) : '',
          updatedAt: row.updatedAt,
          deleted: row.deleted,
        });
      }
    }
    return out;
  }

  /** Applica righe arrivate da un altro dispositivo: vince la modifica più recente. */
  applyRemote(rows: StoredDoc[]): number {
    const changed = new Set<string>();
    const accepted: StoredDoc[] = [];
    for (const r of rows) {
      const local = this.cols.get(r.ns)?.get(r.id);
      if (local && local.updatedAt >= r.updatedAt) continue;
      this.setRow(r);
      accepted.push(r);
      changed.add(r.ns);
    }
    if (accepted.length) {
      this.pending.push(...accepted);
      this.scheduleFlush();
      changed.forEach((ns) => this.listeners.get(ns)?.forEach((l) => l()));
      this.anyListeners.forEach((l) => l());
    }
    return accepted.length;
  }
}
