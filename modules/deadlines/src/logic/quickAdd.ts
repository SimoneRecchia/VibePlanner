import { addDaysKey, toDateKey, type DateKey } from '@vibeplanner/core';

import type { Kind, Repeat } from './types';

export interface QuickAdd {
  /** Il testo senza la data; vuoto se è stata scritta solo quella. */
  title: string;
  date?: DateKey;
  kind: Kind;
  /** "180€", "€ 9,99", "50 euro". */
  amount?: number;
  /** "ogni anno", "ogni 6 mesi", "mensile". */
  repeat?: Repeat;
}

// In ordine: prima le parole più specifiche ("revisione caldaia" è casa, non veicolo).
const KIND_HINTS: [Kind, RegExp][] = [
  ['home', /caldaia|condomini|assicurazion\w* (della )?casa|\bimu\b|\btari\b|\bboiler\b|\bcondo\b|home insurance/],
  ['birthday', /compleann|anniversar|birthday/],
  ['document', /passaport|carta (d.?)?identit|\bpatente\b|document|passport|\bid card\b|identity card|licen[cs]e/],
  ['subscription', /abbonament|netflix|spotify|palestra|subscription|membership|\bgym\b/],
  ['vehicle', /\bbollo\b|assicurazion|revisione|tagliando|car tax|road tax|insurance|inspection|\bmot\b|car service/],
  ['bill', /bollett|\bluce\b|\bgas\b|affitto|\brat[ae]\b|\bbills?\b|electricity|\brent\b|instal?lment/],
  ['health', /\bvisit|dentist|analisi|\bcontroll[oi]\b|check-?up|doctor|blood test/],
];

export function guessKind(text: string): Kind {
  const lower = text.toLowerCase();
  return KIND_HINTS.find(([, pattern]) => pattern.test(lower))?.[0] ?? 'other';
}

// Indice = mese (0 = gennaio), nomi interi e abbreviazioni in italiano e in inglese.
const MONTHS: string[][] = [
  ['gennaio', 'gen', 'january', 'jan'],
  ['febbraio', 'feb', 'february'],
  ['marzo', 'mar', 'march'],
  ['aprile', 'apr', 'april'],
  ['maggio', 'mag', 'may'],
  ['giugno', 'giu', 'june', 'jun'],
  ['luglio', 'lug', 'july', 'jul'],
  ['agosto', 'ago', 'august', 'aug'],
  ['settembre', 'set', 'sett', 'september', 'sep', 'sept'],
  ['ottobre', 'ott', 'october', 'oct'],
  ['novembre', 'nov', 'november'],
  ['dicembre', 'dic', 'december', 'dec'],
];
// Parole che introducono la data e non fanno parte del titolo ("entro il 31/1", "scade il 5 marzo").
const FILLERS = new Set(['entro', 'per', 'il', 'al', 'del', 'fino', 'scade', 'by', 'on', 'due', 'expires']);

const clean = (word: string | undefined) => (word ?? '').toLowerCase().replace(/[.,;:]+$/, '');

/** Giorno e mese (e anno, se scritto) → data, solo se esiste davvero. */
function resolve(day: number, month: number, year: number | undefined, today: DateKey): DateKey | undefined {
  if (day < 1 || day > 31 || month < 1 || month > 12) return undefined;
  const key = (y: number) => {
    const d = new Date(y, month - 1, day);
    // Il 31/2 non esiste, il 29/2 solo negli anni bisestili.
    return d.getMonth() === month - 1 ? toDateKey(d) : undefined;
  };
  if (year !== undefined) return key(year < 100 ? 2000 + year : year);
  // Senza anno è la prossima volta che capita: una data già passata vale per l'anno dopo.
  const thisYear = Number(today.slice(0, 4));
  for (let y = thisYear; y <= thisYear + 8; y++) {
    const candidate = key(y);
    if (candidate && candidate >= today) return candidate;
  }
  return undefined;
}

/** La data scritta a partire dalla parola `i`, con quante parole occupa. */
function dateAt(words: string[], i: number, today: DateKey): { date: DateKey; used: number } | undefined {
  const word = clean(words[i]);
  if (word === 'oggi' || word === 'today') return { date: today, used: 1 };
  if (word === 'domani' || word === 'tomorrow') return { date: addDaysKey(today, 1), used: 1 };
  if (word === 'dopodomani') return { date: addDaysKey(today, 2), used: 1 };

  // "tra 10 giorni", "in 3 days"
  if (/^(tra|fra|in)$/.test(word) && /^\d{1,4}$/.test(words[i + 1] ?? '') && /^(giorn[oi]|gg|days?)$/.test(clean(words[i + 2]))) {
    return { date: addDaysKey(today, Number(words[i + 1])), used: 3 };
  }

  // "31/1", "31/01/2027", "31.1.27"
  const numeric = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?$/.exec(word);
  if (numeric) {
    const date = resolve(Number(numeric[1]), Number(numeric[2]), numeric[3] ? Number(numeric[3]) : undefined, today);
    return date ? { date, used: 1 } : undefined;
  }

  // "31 gennaio", "5 mar", "1° marzo 2030"
  const dayWord = /^(\d{1,2})[°º]?$/.exec(word);
  if (!dayWord) return undefined;
  const month = MONTHS.findIndex((names) => names.includes(clean(words[i + 1])));
  if (month < 0) return undefined;
  const year = /^2[01]\d{2}$/.test(clean(words[i + 2])) ? Number(clean(words[i + 2])) : undefined;
  const date = resolve(Number(dayWord[1]), month + 1, year, today);
  return date ? { date, used: year ? 3 : 2 } : undefined;
}

const UNITS: [Repeat['unit'], RegExp][] = [
  ['week', /^(settiman|week)/],
  ['month', /^(mes|month)/],
  ['year', /^(ann|year)/],
];
const EVERY = /(?:^|\s)(?:ogni|every)\s+(?:(\d{1,2})\s+)?(settiman[ae]|mes[ei]|ann[oi]|weeks?|months?|years?)(?=\s|$)/i;
const ADJECTIVES: [Repeat['unit'], RegExp][] = [
  ['week', /(?:^|\s)(settimanale|weekly)(?=\s|$)/i],
  ['month', /(?:^|\s)(mensile|monthly)(?=\s|$)/i],
  ['year', /(?:^|\s)(annuale|yearly|annual)(?=\s|$)/i],
];
const AMOUNT = /(?:^|\s)(?:€\s*(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro|eur)(?=\s|$))/i;

/** Toglie dal testo ripetizione e importo, che non fanno parte del titolo. */
function extras(text: string): { rest: string; amount?: number; repeat?: Repeat } {
  let rest = text;
  let repeat: Repeat | undefined;
  const every = EVERY.exec(rest);
  if (every) {
    const unit = UNITS.find(([, pattern]) => pattern.test(every[2].toLowerCase()))?.[0];
    if (unit) repeat = { every: Math.max(1, Number(every[1] ?? 1)), unit };
    rest = rest.replace(every[0], ' ');
  } else {
    const adjective = ADJECTIVES.find(([, pattern]) => pattern.test(rest));
    if (adjective) {
      repeat = { every: 1, unit: adjective[0] };
      rest = rest.replace(adjective[1], ' ');
    }
  }
  let amount: number | undefined;
  const money = AMOUNT.exec(rest);
  if (money) {
    amount = Number((money[1] ?? money[2]).replace(',', '.'));
    rest = rest.replace(money[0], ' ');
  }
  return { rest, amount, repeat };
}

/**
 * Capisce una scadenza scritta in una riga: "Bollo auto 31/1 180€", "Passaporto entro il 5 marzo 2030",
 * "Netflix tra 10 giorni ogni mese". La data può stare ovunque nel testo; il tipo si indovina dalle parole.
 */
export function parseQuickAdd(text: string, now: number): QuickAdd {
  const today = toDateKey(now);
  const { rest, amount, repeat } = extras(text);
  const words = rest.trim().split(/\s+/).filter(Boolean);
  const kept: string[] = [];
  let date: DateKey | undefined;

  for (let i = 0; i < words.length; i++) {
    const found = date ? undefined : dateAt(words, i, today);
    if (!found) {
      kept.push(words[i]);
      continue;
    }
    date = found.date;
    i += found.used - 1;
    while (kept.length && FILLERS.has(kept[kept.length - 1].toLowerCase())) kept.pop();
  }
  return { title: kept.join(' '), date, kind: guessKind(text), amount, repeat };
}
