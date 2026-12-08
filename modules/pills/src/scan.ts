import type { DateKey, Doc, ScanInput } from '@vibeplanner/core';

import type { PillsApi } from './api';
import type { Product } from './db';
import { parseScan, type ParsedScan } from './logic/barcode';
import { shortDetail, type DrugPackage } from './logic/drugdb';
import type { Medicine } from './logic/types';

export interface ScanResolution {
  parsed: ParsedScan;
  /** Codice da mostrare e da ricordare. */
  code: string;
  existing?: Doc<Medicine>;
  pkg?: DrugPackage;
  product?: Product;
  /** La banca dati non era raggiungibile. */
  unavailable: boolean;
}

/** Capisce cos'è un codice letto: una medicina che hai già, un farmaco AIFA, un integratore. */
export async function resolveScan(api: PillsApi, scan: ScanInput): Promise<ScanResolution | undefined> {
  const parsed = parseScan(scan);
  if (!parsed) return undefined;
  const res: ScanResolution = { parsed, code: parsed.aic ?? parsed.gtin ?? scan.data, existing: api.findByCode(parsed), unavailable: false };
  if (parsed.aic) {
    const found = await api.db.byAic(parsed.aic);
    if (found.status === 'found') res.pkg = found.value;
    else if (found.status === 'unavailable') res.unavailable = true;
  } else if (parsed.gtin && !res.existing) {
    const found = await api.db.product(parsed.gtin);
    if (found.status === 'found') res.product = found.value;
    else if (found.status === 'unavailable') res.unavailable = true;
  }
  return res;
}

/** Unità di una confezione integra per questo codice. */
export function defaultUnits(res: ScanResolution): number {
  return res.pkg?.units ?? res.product?.units ?? res.existing?.packageSize ?? 1;
}

export function batchOf(res: ScanResolution, expiry?: DateKey): { date: DateKey; lot?: string } | undefined {
  const date = expiry ?? res.parsed.expiry;
  return date ? { date, lot: res.parsed.lot } : undefined;
}

/** Dati della nuova medicina ricavati dal codice. */
export function draftFromScan(res: ScanResolution): Partial<Medicine> & { name: string } {
  if (res.pkg) {
    const p = res.pkg;
    return {
      name: titleCase(p.name),
      detail: shortDetail(p.description),
      unit: p.unit,
      packageSize: p.units,
      aic: p.aic,
      ingredient: p.ingredient ? titleCase(p.ingredient) : undefined,
      holder: p.holder || undefined,
      holderCode: p.holderCode || undefined,
      supply: p.supply,
    };
  }
  if (res.product) {
    return {
      name: res.product.name,
      detail: res.product.brand,
      unit: res.product.unit ?? 'piece',
      packageSize: res.product.units,
      barcodes: res.parsed.gtin ? [res.parsed.gtin] : undefined,
    };
  }
  return { name: '', barcodes: [res.code] };
}

export function titleCase(text: string): string {
  return text.toLowerCase().replace(/(^|[\s/+(-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** Aggiunge le unità a una medicina esistente e ricorda il codice per la prossima volta. */
export function addToExisting(api: PillsApi, res: ScanResolution, med: Doc<Medicine>, units: number, expiry?: DateKey) {
  if (med.aic !== res.code && !med.barcodes?.includes(res.code)) {
    api.meds.update(med.id, { barcodes: [...(med.barcodes ?? []), res.code] });
  }
  api.addStock(med.id, units, batchOf(res, expiry));
}

export function createFromScan(api: PillsApi, res: ScanResolution, units: number, expiry?: DateKey): Doc<Medicine> {
  const batch = batchOf(res, expiry);
  return api.create({
    ...draftFromScan(res),
    stock: units,
    stockAt: Date.now(),
    batches: batch ? [{ ...batch, units }] : undefined,
  });
}

/** "MM/AA", "MM/AAAA" o "GG/MM/AAAA" → giorno di scadenza (fine mese se il giorno manca). */
export function parseExpiry(text: string): DateKey | undefined {
  const m = /^\s*(?:(\d{1,2})[/.-])?(\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(text);
  if (!m) return undefined;
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return undefined;
  const last = new Date(year, month, 0).getDate();
  const day = m[1] ? Number(m[1]) : last;
  if (day < 1 || day > last) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatExpiry(date: DateKey | undefined): string {
  return date ? `${date.slice(5, 7)}/${date.slice(0, 4)}` : '';
}
