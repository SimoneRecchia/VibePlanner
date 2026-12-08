import type { DocStore, StoredDoc } from '../store/store';

export interface SyncSnapshot {
  version: 1;
  exportedAt: number;
  docs: StoredDoc[];
}

/**
 * Un posto dove tenere una copia dei dati (oggi: la cartella nascosta dell'app su Google Drive).
 * Il core non sa nulla del provider concreto.
 */
export interface SyncProvider {
  id: string;
  label: string;
  /** False finché mancano le credenziali del servizio (es. client OAuth non ancora creato). */
  isConfigured(): boolean;
  account(): Promise<string | null>;
  signIn(): Promise<string | null>;
  signOut(): Promise<void>;
  pull(): Promise<SyncSnapshot | null>;
  push(snapshot: SyncSnapshot): Promise<void>;
}

/** Unisce due insiemi di righe: per ogni documento vince la modifica più recente. */
export function mergeDocs(
  local: StoredDoc[],
  remote: StoredDoc[],
): { merged: StoredDoc[]; remoteNeedsUpdate: boolean } {
  const key = (d: StoredDoc) => `${d.ns}\u0000${d.id}`;
  const out = new Map<string, StoredDoc>();
  for (const d of remote) out.set(key(d), d);
  let remoteNeedsUpdate = false;
  for (const d of local) {
    const other = out.get(key(d));
    if (!other || d.updatedAt > other.updatedAt) {
      out.set(key(d), d);
      remoteNeedsUpdate = true;
    }
  }
  return { merged: [...out.values()], remoteNeedsUpdate };
}

export type SyncStatus =
  | { state: 'off' }
  | { state: 'idle'; lastSyncAt: number | null }
  | { state: 'syncing' }
  | { state: 'error'; message: string };

export class SyncEngine {
  provider: SyncProvider | null = null;
  status: SyncStatus = { state: 'off' };
  private listeners = new Set<() => void>();
  private running: Promise<void> | null = null;
  private lastSyncAt: number | null = null;

  constructor(
    private store: DocStore,
    private clock: () => number = Date.now,
  ) {}

  setProvider(provider: SyncProvider) {
    this.provider = provider;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setStatus(status: SyncStatus) {
    this.status = status;
    this.listeners.forEach((l) => l());
  }

  /** Scarica, unisce e ricarica. Non fa nulla se non c'è un account collegato. */
  syncNow(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<void> {
    const provider = this.provider;
    if (!provider || !provider.isConfigured() || !(await provider.account())) {
      this.setStatus({ state: 'off' });
      return;
    }
    this.setStatus({ state: 'syncing' });
    try {
      const remote = await provider.pull();
      if (remote) this.store.applyRemote(remote.docs);
      const local = this.store.exportAll();
      const { merged, remoteNeedsUpdate } = mergeDocs(local, remote?.docs ?? []);
      if (!remote || remoteNeedsUpdate) {
        await provider.push({ version: 1, exportedAt: this.clock(), docs: merged });
      }
      this.lastSyncAt = this.clock();
      this.setStatus({ state: 'idle', lastSyncAt: this.lastSyncAt });
    } catch (e) {
      this.setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }
}
