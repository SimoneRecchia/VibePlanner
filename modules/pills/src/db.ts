import type { ModuleContext } from '@vibeplanner/core';

import {
  decodeShard,
  drugCode,
  searchNames,
  shardKey,
  type DbMeta,
  type DrugPackage,
  type NamesIndex,
  type Shard,
  type ShortagesFile,
} from './logic/drugdb';
import { parsePackage } from './logic/package';
import type { UnitKind } from './logic/types';

/**
 * La banca dati viene rigenerata ogni settimana da una GitHub Action (tools/drugdb)
 * e pubblicata come file statici: nessun server da gestire.
 */
const DEFAULT_BASE = 'https://raw.githubusercontent.com/SimoneRecchia/VibePlanner/drugdb/v1';
const BASE = (process.env.EXPO_PUBLIC_DRUGDB_URL || DEFAULT_BASE).replace(/\/+$/, '');
const OFF_API = 'https://world.openfoodfacts.org/api/v2/product';
const DAY = 86_400_000;

export type Lookup<T> = { status: 'found'; value: T } | { status: 'notFound' } | { status: 'unavailable' };

export interface Product {
  name: string;
  brand?: string;
  units?: number;
  unit?: UnitKind;
}

export interface DrugDb {
  byAic(aic: string): Promise<Lookup<DrugPackage>>;
  /** Tutte le confezioni di un farmaco (prime 6 cifre dell'AIC). */
  packagesOf(code: string): Promise<DrugPackage[]>;
  search(query: string): Promise<[string, string][]>;
  shortages(): Promise<ShortagesFile | undefined>;
  meta(): Promise<DbMeta | undefined>;
  /** Integratori e prodotti da banco non farmaceutici (Open Food Facts). */
  product(gtin: string): Promise<Lookup<Product>>;
}

type Fetched<T> = { ok: true; value: T } | { ok: false; missing: boolean };

const TIMEOUT_MS = 12_000;

export function createDrugDb(ctx: Pick<ModuleContext, 'cache'>, fetchImpl: typeof fetch = fetch): DrugDb {
  const memory = new Map<string, Promise<Fetched<unknown>>>();

  /** Con poca rete una richiesta può restare appesa per minuti: meglio arrendersi e passare all'inserimento a mano. */
  async function get(url: string, headers?: Record<string, string>): Promise<Response> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    try {
      return await fetchImpl(url, { headers, signal: abort.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  /** File JSON con cache su disco: se è vecchio si riscarica, se la rete manca si usa quello che c'è. */
  function file<T>(path: string, maxAgeDays: number): Promise<Fetched<T>> {
    const running = memory.get(path);
    if (running) return running as Promise<Fetched<T>>;
    const job = (async (): Promise<Fetched<T>> => {
      let stale: T | undefined;
      try {
        const raw = await ctx.cache.get(`db:${path}`);
        if (raw) {
          const saved = JSON.parse(raw) as { at: number; value: T };
          if (Date.now() - saved.at < maxAgeDays * DAY) return { ok: true, value: saved.value };
          stale = saved.value;
        }
      } catch {
        // cache illeggibile: si riscarica
      }
      try {
        const res = await get(`${BASE}/${path}`);
        if (res.status === 404) return stale !== undefined ? { ok: true, value: stale } : { ok: false, missing: true };
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const value = (await res.json()) as T;
        void ctx.cache.set(`db:${path}`, JSON.stringify({ at: Date.now(), value }));
        return { ok: true, value };
      } catch {
        return stale !== undefined ? { ok: true, value: stale } : { ok: false, missing: false };
      }
    })();
    memory.set(path, job);
    // Un errore non resta in memoria: al prossimo tentativo si riprova.
    void job.then((r) => {
      if (!r.ok) memory.delete(path);
    });
    return job;
  }

  const meta = async () => {
    const r = await file<DbMeta>('meta.json', 7);
    return r.ok ? r.value : undefined;
  };

  async function shard(key: string): Promise<Lookup<DrugPackage[]>> {
    const r = await file<Shard>(`s/${key}.json`, 30);
    if (r.ok) return { status: 'found', value: decodeShard(r.value) };
    // Un 404 può voler dire "nessun farmaco con quel prefisso" oppure "banca dati non pubblicata".
    if (r.missing && (await meta())) return { status: 'notFound' };
    return { status: 'unavailable' };
  }

  return {
    meta,

    async byAic(aic) {
      const s = await shard(shardKey(aic));
      if (s.status !== 'found') return s;
      const found = s.value.find((p) => p.aic === aic);
      return found ? { status: 'found', value: found } : { status: 'notFound' };
    },

    async packagesOf(code) {
      const s = await shard(shardKey(code));
      return s.status === 'found' ? s.value.filter((p) => drugCode(p.aic) === code) : [];
    },

    async search(query) {
      const r = await file<NamesIndex>('names.json', 30);
      return r.ok ? searchNames(r.value, query) : [];
    },

    async shortages() {
      const r = await file<ShortagesFile>('shortages.json', 3);
      return r.ok ? r.value : undefined;
    },

    async product(gtin) {
      try {
        const res = await get(`${OFF_API}/${encodeURIComponent(gtin)}.json?fields=product_name,product_name_it,brands,quantity`, {
          'User-Agent': 'VibePlanner/0.1 (app)',
        });
        if (!res.ok && res.status !== 404) return { status: 'unavailable' };
        const body = (await res.json()) as { status?: number; product?: { product_name?: string; product_name_it?: string; brands?: string; quantity?: string } };
        const name = body.product?.product_name_it || body.product?.product_name;
        if (body.status !== 1 || !name) return { status: 'notFound' };
        const pack = parsePackage(body.product?.quantity ?? '');
        const counted = pack.unit !== 'pack' && pack.unit !== 'ml';
        return {
          status: 'found',
          value: {
            name,
            brand: body.product?.brands?.split(',')[0]?.trim() || undefined,
            units: counted ? pack.units : undefined,
            unit: counted ? pack.unit : undefined,
          },
        };
      } catch {
        return { status: 'unavailable' };
      }
    },
  };
}
