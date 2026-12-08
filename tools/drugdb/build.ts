/**
 * Costruisce la banca dati dei farmaci usata dal modulo Medicine a partire dagli open data AIFA.
 *
 *   npm run drugdb -- <cartella di uscita> [cartella con i CSV già scaricati]
 *
 * I dati AIFA sono pubblicati con licenza CC-BY 4.0: https://www.aifa.gov.it/dati-aperti
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  DB_VERSION,
  drugCode,
  encodeShard,
  shardKey,
  toPackage,
  type DbMeta,
  type DrugPackage,
  type NamesIndex,
  type ShortagesFile,
} from '../../modules/pills/src/logic/drugdb';
import { parseCsv, toRecords } from './csv';

const SOURCES = {
  packages: { url: 'https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv', file: 'confezioni_fornitura.csv' },
  shortages: { url: 'https://www.aifa.gov.it/documents/20142/847339/elenco_medicinali_carenti.csv', file: 'carenti.csv' },
};

async function load(source: { url: string; file: string }, localDir?: string): Promise<string> {
  let bytes: Uint8Array;
  if (localDir) bytes = readFileSync(join(localDir, source.file));
  else {
    const res = await fetch(source.url);
    if (!res.ok) throw new Error(`${source.url}: HTTP ${res.status}`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  return new TextDecoder('windows-1252').decode(bytes);
}

/** "28/07/2025" → "2025-07-28" */
function isoDate(text: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text.trim());
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

async function main() {
  const [outDir, localDir] = process.argv.slice(2);
  if (!outDir) throw new Error('Indica la cartella di uscita');
  const root = join(outDir, `v${DB_VERSION}`);
  mkdirSync(join(root, 's'), { recursive: true });

  const packages: DrugPackage[] = [];
  for (const record of toRecords(parseCsv(await load(SOURCES.packages, localDir)))) {
    if (record.STATO_AMMINISTRATIVO && record.STATO_AMMINISTRATIVO !== 'Autorizzata') continue;
    const p = toPackage(record);
    if (p) packages.push(p);
  }
  if (packages.length < 50_000) throw new Error(`Solo ${packages.length} confezioni: il file AIFA sembra incompleto`);

  const shards = new Map<string, DrugPackage[]>();
  const names = new Map<string, string>();
  for (const p of packages) {
    const key = shardKey(p.aic);
    if (!shards.has(key)) shards.set(key, []);
    shards.get(key)!.push(p);
    names.set(`${p.name}\u0000${drugCode(p.aic)}`, p.name);
  }
  for (const [key, list] of shards) {
    list.sort((a, b) => a.aic.localeCompare(b.aic));
    writeFileSync(join(root, 's', `${key}.json`), JSON.stringify(encodeShard(list)));
  }

  const index: NamesIndex = {
    v: DB_VERSION,
    names: [...names.keys()].map((k) => k.split('\u0000') as [string, string]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])),
  };
  writeFileSync(join(root, 'names.json'), JSON.stringify(index));

  // Le prime due righe del file delle carenze sono una nota e la data di aggiornamento.
  const shortageRows = parseCsv(await load(SOURCES.shortages, localDir));
  const headerRow = shortageRows.findIndex((r) => r.some((c) => c.trim() === 'Codice AIC'));
  const updated = isoDate(/(\d{1,2}\/\d{1,2}\/\d{4})/.exec(shortageRows[headerRow - 1]?.[0] ?? '')?.[1] ?? '');
  const shortages: ShortagesFile = { v: DB_VERSION, updated, items: {} };
  if (headerRow >= 0) {
    for (const r of toRecords(shortageRows, headerRow)) {
      const aic = (r['Codice AIC'] ?? '').replace(/\D/g, '').padStart(9, '0');
      if (!Number(aic)) continue;
      shortages.items[aic] = [isoDate(r['Data inizio'] ?? ''), isoDate(r['Fine presunta'] ?? ''), /^s/i.test((r.Equivalente ?? '').trim()) ? 1 : 0];
    }
  }
  writeFileSync(join(root, 'shortages.json'), JSON.stringify(shortages));

  const meta: DbMeta = {
    v: DB_VERSION,
    generatedAt: new Date().toISOString(),
    packages: packages.length,
    drugs: new Set(packages.map((p) => drugCode(p.aic))).size,
    shortages: Object.keys(shortages.items).length,
    source: 'AIFA open data (CC-BY 4.0) — https://www.aifa.gov.it/dati-aperti',
  };
  writeFileSync(join(root, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log(`Banca dati scritta in ${root}:`, meta, `${shards.size} shard, ${index.names.length} nomi`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
