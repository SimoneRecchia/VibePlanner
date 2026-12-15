import { addDaysKey, parseNamedQuantities, type DateKey } from '@vibeplanner/core';

import { normalize } from './categorize';
import type { HistoryEntry, Plan, ShoppingItem } from './types';

/** "latte, 2 pane, uova x6" → tre voci con la loro quantità. */
export const parseItems = parseNamedQuantities;

/** Radici delle parole che contano di un nome (niente "di", "al", numeri…). */
function stems(name: string): string[] {
  return normalize(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !/^\d/.test(w))
    .map((w) => w.slice(0, 5));
}

/** Il prodotto letto dal codice a barre è quello scritto in lista? ("latte" ↔ "Latte parzialmente scremato"). */
export function matchesProduct(itemName: string, productName: string): boolean {
  const wanted = stems(itemName);
  if (!wanted.length) return false;
  const found = new Set(stems(productName));
  return wanted.every((w) => found.has(w) || [...found].some((f) => f.startsWith(w.slice(0, 4)) && w.startsWith(f.slice(0, 4))));
}

/** Cose comprate altre volte che non sono già in lista: le più frequenti, o quelle che iniziano come il testo scritto. */
export function suggest<H extends HistoryEntry>(history: H[], open: Pick<ShoppingItem, 'name'>[], query: string, limit = 8): H[] {
  const inList = new Set(open.map((i) => normalize(i.name)));
  const q = normalize(query.split(/[,;\n]/).pop() ?? '');
  return history
    .filter((h) => !inList.has(normalize(h.name)))
    .filter((h) => !q || normalize(h.name).split(' ').some((w) => w.startsWith(q)) || normalize(h.name).startsWith(q))
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
    .slice(0, limit);
}

/**
 * Dopo una spesa: quella prevista per oggi o domani è fatta (se è settimanale si passa alla prossima,
 * altrimenti il giorno si cancella). Una spesa prevista più avanti resta dov'è.
 */
export function advancePlan(plan: Plan, today: DateKey): Plan {
  const done = addDaysKey(today, 1);
  if (!plan.date || plan.date > done) return plan;
  if (!plan.weekly) return { ...plan, date: undefined, time: undefined };
  let date = plan.date;
  while (date <= done) date = addDaysKey(date, 7);
  return { ...plan, date };
}

/** Entro quando va fatta la spesa: il giorno scelto o, se viene prima, la prima cosa che serve entro una data. */
export function tripDue(plan: Plan, open: Pick<ShoppingItem, 'due'>[]): DateKey | undefined {
  const dates = [plan.date, ...open.map((i) => i.due)].filter((d): d is DateKey => !!d);
  return dates.length ? dates.sort()[0] : undefined;
}
