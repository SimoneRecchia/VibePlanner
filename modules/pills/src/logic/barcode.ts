import type { DateKey } from '@vibeplanner/core';

export interface ParsedScan {
  /** Codice AIC a 9 cifre (identifica la confezione di un farmaco italiano). */
  aic?: string;
  /** Codice a barre commerciale (EAN/GTIN). */
  gtin?: string;
  expiry?: DateKey;
  lot?: string;
  serial?: string;
}

const CODE32 = '0123456789BCDFGHJKLMNPQRSTUVWXYZ';

/** Cifra di controllo dell'AIC: pesi 1 e 2 alternati sulle prime 8 cifre. */
export function aicCheckDigit(first8: string): number {
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    let d = Number(first8[i]);
    if (i % 2 === 1) {
      d *= 2;
      d = Math.floor(d / 10) + (d % 10);
    }
    sum += d;
  }
  return sum % 10;
}

export function isValidAic(aic: string): boolean {
  return /^\d{9}$/.test(aic) && aicCheckDigit(aic) === Number(aic[8]);
}

/** Code 32 ("Pharmacode italiano"): 6 caratteri in base 32 che codificano le 9 cifre dell'AIC. */
export function decodeCode32(code: string): string | undefined {
  if (code.length !== 6) return undefined;
  let value = 0;
  for (const ch of code) {
    const digit = CODE32.indexOf(ch);
    if (digit < 0) return undefined;
    value = value * 32 + digit;
  }
  const aic = String(value).padStart(9, '0');
  return isValidAic(aic) ? aic : undefined;
}

export function encodeCode32(aic: string): string {
  let value = Number(aic);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out = CODE32[value % 32] + out;
    value = Math.floor(value / 32);
  }
  return out;
}

// Campi GS1 (Application Identifier) di lunghezza fissa; gli altri finiscono al separatore.
const FIXED: Record<string, number> = { '00': 18, '01': 14, '02': 14, '11': 6, '12': 6, '13': 6, '15': 6, '16': 6, '17': 6, '20': 2 };
const VARIABLE = ['10', '21', '22', '240', '241', '250', '251', '710', '711', '712', '713', '714', '715', '716', '717'];
const GS = '\u001d';

/** Data GS1 "AAMMGG": il giorno 00 significa "fine del mese". */
function gs1Date(v: string): DateKey | undefined {
  if (!/^\d{6}$/.test(v)) return undefined;
  const year = 2000 + Number(v.slice(0, 2));
  const month = Number(v.slice(2, 4));
  let day = Number(v.slice(4, 6));
  if (month < 1 || month > 12) return undefined;
  if (day === 0) day = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Legge i campi di un codice GS1 (DataMatrix dei farmaci, GS1-128). */
export function parseGs1(raw: string): Record<string, string> | undefined {
  let data = raw.replace(/^\](?:d2|C1|Q3|e0)/, '');
  const fields: Record<string, string> = {};

  // Forma leggibile: "(01)08012345678901(17)271231(10)ABC"
  if (data.startsWith('(')) {
    for (const m of data.matchAll(/\((\d{2,4})\)([^(]*)/g)) fields[m[1]] = m[2].trim();
    return fields['01'] || fields['716'] ? fields : undefined;
  }

  data = data.replace(/^\u001d+/, '');
  let i = 0;
  while (i < data.length) {
    if (data[i] === GS) {
      i++;
      continue;
    }
    const two = data.slice(i, i + 2);
    if (FIXED[two] !== undefined) {
      fields[two] = data.slice(i + 2, i + 2 + FIXED[two]);
      i += 2 + FIXED[two];
      continue;
    }
    const ai = VARIABLE.find((a) => data.startsWith(a, i));
    if (!ai) break;
    let end = data.indexOf(GS, i);
    if (end < 0) end = data.length;
    fields[ai] = data.slice(i + ai.length, end);
    i = end;
  }
  return fields['01'] && /^\d{14}$/.test(fields['01']) ? fields : undefined;
}

/** Interpreta un codice letto dalla fotocamera o digitato. */
export function parseScan(scan: { type: string; data: string }): ParsedScan | undefined {
  const type = scan.type.toLowerCase();
  const data = scan.data.trim();
  if (!data) return undefined;

  const gs1 = type.includes('matrix') || type.includes('128') || type === 'qr' || type === 'manual' || data.startsWith(']') ? parseGs1(data) : undefined;
  if (gs1) {
    const out: ParsedScan = {};
    if (gs1['01']) out.gtin = gs1['01'].replace(/^0+(?=\d{13}$)/, '');
    // In Italia l'AIC viaggia come numero nazionale di rimborso (campo 716).
    const national = (gs1['716'] ?? gs1['710'] ?? '').replace(/\D/g, '').padStart(9, '0');
    if (isValidAic(national) && Number(national) > 0) out.aic = national;
    const expiry = gs1Date(gs1['17'] ?? '');
    if (expiry) out.expiry = expiry;
    if (gs1['10']) out.lot = gs1['10'];
    if (gs1['21']) out.serial = gs1['21'];
    return out;
  }

  const compact = data.replace(/[\s*]/g, '').toUpperCase();

  // Bollino farmaceutico: Code 39 con "A" + 9 cifre.
  const bollino = /^A(\d{9})$/.exec(compact);
  if (bollino && isValidAic(bollino[1])) return { aic: bollino[1] };

  const barcodeLike = type.includes('ean') || type.includes('upc') || type.includes('itf');
  if (!barcodeLike) {
    // AIC digitato a mano (anche senza lo zero iniziale) o letto senza la "A".
    if (/^\d{8,9}$/.test(compact)) {
      const aic = compact.padStart(9, '0');
      if (isValidAic(aic)) return { aic };
    }
    const fromCode32 = decodeCode32(compact);
    if (fromCode32) return { aic: fromCode32 };
  }

  if (/^\d{8}$|^\d{12,14}$/.test(compact)) return { gtin: compact };
  return undefined;
}
