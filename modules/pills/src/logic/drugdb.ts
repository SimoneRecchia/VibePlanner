import { parsePackage, type UnitKind } from './package';
import type { Supply } from './types';

/**
 * Banca dati dei farmaci derivata dagli open data AIFA (licenza CC-BY 4.0).
 * Viene divisa in file piccoli ("shard") così l'app scarica solo quello che serve:
 *   v1/meta.json           data di aggiornamento e conteggi
 *   v1/s/<prime 4 cifre AIC>.json   le confezioni
 *   v1/names.json          indice dei nomi per la ricerca
 *   v1/shortages.json      farmaci temporaneamente carenti
 */
export const DB_VERSION = 1;

export interface DrugPackage {
  aic: string;
  name: string;
  description: string;
  form: string;
  units: number;
  unit: UnitKind;
  holder: string;
  holderCode: string;
  atc: string;
  ingredient: string;
  supply: Supply;
  homeopathic: boolean;
}

/** Riga compatta: i testi ripetuti stanno in `strings` e qui c'è solo la loro posizione. */
type Row = [aic: string, name: number, description: string, form: number, units: number, unit: number, holder: number, atc: number, ingredient: number, supply: number, homeopathic: 0 | 1];

export interface Shard {
  v: number;
  strings: string[];
  units: UnitKind[];
  supplies: Supply[];
  rows: Row[];
}

export interface NamesIndex {
  v: number;
  /** [nome, codice farmaco (prime 6 cifre dell'AIC)] in ordine alfabetico. */
  names: [string, string][];
}

export interface Shortage {
  /** Data di inizio e fine presunta (AAAA-MM-GG; la fine può mancare). */
  from?: string;
  until?: string;
  /** Esiste un equivalente secondo AIFA. */
  equivalent: boolean;
}

export interface ShortagesFile {
  v: number;
  updated: string;
  items: Record<string, [from: string, until: string, equivalent: 0 | 1]>;
}

export interface DbMeta {
  v: number;
  generatedAt: string;
  packages: number;
  drugs: number;
  shortages: number;
  source: string;
}

export function shardKey(aic: string): string {
  return aic.slice(0, 4);
}

export function drugCode(aic: string): string {
  return aic.slice(0, 6);
}

export function encodeShard(packages: DrugPackage[]): Shard {
  const strings: string[] = [];
  const index = new Map<string, number>();
  const str = (s: string) => {
    let i = index.get(s);
    if (i === undefined) {
      i = strings.push(s) - 1;
      index.set(s, i);
    }
    return i;
  };
  const units: UnitKind[] = [];
  const supplies: Supply[] = [];
  const pos = <T,>(list: T[], v: T) => (list.includes(v) ? list.indexOf(v) : list.push(v) - 1);
  const rows = packages.map(
    (p): Row => [
      p.aic,
      str(p.name),
      p.description,
      str(p.form),
      p.units,
      pos(units, p.unit),
      str(`${p.holderCode}|${p.holder}`),
      str(p.atc),
      str(p.ingredient),
      pos(supplies, p.supply),
      p.homeopathic ? 1 : 0,
    ],
  );
  return { v: DB_VERSION, strings, units, supplies, rows };
}

export function decodeShard(shard: Shard): DrugPackage[] {
  return shard.rows.map((r) => {
    const [holderCode, ...holder] = shard.strings[r[6]].split('|');
    return {
      aic: r[0],
      name: shard.strings[r[1]],
      description: r[2],
      form: shard.strings[r[3]],
      units: r[4],
      unit: shard.units[r[5]],
      holder: holder.join('|'),
      holderCode,
      atc: shard.strings[r[7]],
      ingredient: shard.strings[r[8]],
      supply: shard.supplies[r[9]],
      homeopathic: r[10] === 1,
    };
  });
}

/** Dal testo "FORNITURA" di AIFA al regime che interessa all'app. */
export function parseSupply(text: string): Supply {
  const t = text.toLowerCase();
  if (!t || t.includes('n.d')) return 'unknown';
  if (t.includes('non soggetti')) return t.includes('ma non da banco') ? 'sop' : 'otc';
  if (t.includes('ricalco')) return 'rxSpecial';
  if (t.includes('ospedalier') && t.includes('esclusivamente')) return 'hospital';
  if (t.includes('esclusivamente dallo specialista')) return 'hospital';
  if (t.includes('limitativa')) return 'rxSpecialist';
  if (t.includes('volta per volta')) return 'rxOnce';
  if (t.includes('soggetti a prescrizione')) return 'rx';
  return 'unknown';
}

/** Record AIFA (colonne di confezioni_fornitura.csv) → confezione. */
export function toPackage(row: Record<string, string>): DrugPackage | undefined {
  const aic = (row.CODICE_AIC ?? '').trim();
  if (!/^\d{9}$/.test(aic)) return undefined;
  const description = (row.DESCRIZIONE ?? '').replace(/\s+/g, ' ').trim();
  const form = (row.FORMA ?? '').trim();
  const { units, unit } = parsePackage(description, form);
  return {
    aic,
    name: (row.DENOMINAZIONE ?? '').trim(),
    description,
    form: form === 'Non nota' ? '' : form,
    units,
    unit,
    holder: (row.RAGIONE_SOCIALE ?? '').trim(),
    holderCode: (row.CODICE_DITTA ?? '').trim(),
    atc: (row.CODICE_ATC ?? '').trim(),
    ingredient: (row.PA_ASSOCIATI ?? '').trim(),
    supply: parseSupply(row.FORNITURA ?? ''),
    homeopathic: (row.TIPO_PROCEDURA ?? '') === 'Omeopatico',
  };
}

/** Foglietto illustrativo (FI) o riassunto delle caratteristiche (RCP) pubblicati da AIFA. */
export function leafletUrl(holderCode: string, aic: string, kind: 'FI' | 'RCP' = 'FI'): string {
  return `https://api.aifa.gov.it/aifa-bdf-eif-be/1.0.0/organizzazione/${Number(holderCode)}/farmaci/${Number(drugCode(aic))}/stampati?ts=${kind}`;
}

const DETAIL_SPLIT = /\s*[-–>]\s+|\s+-\s*|-\s+/;
const lowerUnits = (text: string) => text.toLowerCase();

function splitDescription(description: string): { head: string; rest: string } {
  // "500 MG COMPRESSE-10 COMPRESSE": il trattino senza spazi separa comunque forma e confezione.
  const spaced = description.replace(/([A-Za-z)])-(\d)/, '$1- $2');
  const match = DETAIL_SPLIT.exec(spaced);
  const clean = (text: string) => text.replace(/^[<"?\s-]+|[>"?\s-]+$/g, '').trim();
  if (!match) return { head: clean(spaced), rest: '' };
  return { head: clean(spaced.slice(0, match.index)), rest: clean(spaced.slice(match.index + match[0].length)) };
}

/** Testo breve da mostrare sotto al nome: "1000 MG COMPRESSE- 16 COMPRESSE IN BLISTER" → "1000 mg compresse". */
export function shortDetail(description: string): string {
  const { head } = splitDescription(description);
  return lowerUnits(head.length >= 3 && head.length <= 70 ? head : description.slice(0, 70));
}

/** Il resto della descrizione ("16 compresse in blister"), per distinguere le confezioni. */
export function packagingDetail(description: string): string {
  const { head, rest } = splitDescription(description);
  return head.length >= 3 && head.length <= 70 ? lowerUnits(rest) : '';
}

/** Ricerca per nome: prima chi inizia con il testo, poi chi lo contiene. */
export function searchNames(index: NamesIndex, query: string, limit = 12): [string, string][] {
  const q = query.trim().toUpperCase();
  if (q.length < 2) return [];
  const starts: [string, string][] = [];
  const contains: [string, string][] = [];
  for (const entry of index.names) {
    const at = entry[0].indexOf(q);
    if (at === 0) starts.push(entry);
    else if (at > 0 && contains.length < limit) contains.push(entry);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}
