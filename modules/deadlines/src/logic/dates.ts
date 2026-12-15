import { addMonths, addWeeks, addYears, getDaysInMonth } from 'date-fns';

import { daysBetween, fromDateKey, toDateKey, type DateKey } from '@vibeplanner/core';

import type { Deadline, Repeat } from './types';

export type Status = 'overdue' | 'due' | 'soon' | 'later' | 'done';

/** Il giorno da ricordare per le scadenze di fine mese (29, 30, 31); negli altri casi non serve. */
export function anchorOf(date: DateKey): number | undefined {
  const day = Number(date.slice(8, 10));
  return day > 28 ? day : undefined;
}

/**
 * La data dopo un intervallo di ripetizione. Se il mese d'arrivo è più corto ci si ferma al suo
 * ultimo giorno (31 gen + 1 mese → 28 o 29 feb); con `anchor` si torna al giorno scelto appena
 * il mese lo permette (28 feb → 31 mar).
 */
export function nextOccurrence(date: DateKey, repeat: Repeat, anchor?: number): DateKey {
  // Un intervallo nullo o rovinato non deve bloccare chi avanza "finché non è nel futuro".
  const every = Math.max(1, Math.round(repeat.every) || 1);
  const from = fromDateKey(date);
  if (repeat.unit === 'week') return toDateKey(addWeeks(from, every));
  const next = repeat.unit === 'month' ? addMonths(from, every) : addYears(from, every);
  if (anchor && anchor > next.getDate()) next.setDate(Math.min(anchor, getDaysInMonth(next)));
  return toDateKey(next);
}

/** La prima occorrenza dopo oggi: è dove va una scadenza ricorrente quando viene segnata come fatta. */
export function nextAfter(date: DateKey, repeat: Repeat, today: DateKey, anchor?: number): DateKey {
  let next = nextOccurrence(date, repeat, anchor);
  while (next <= today) next = nextOccurrence(next, repeat, anchor);
  return next;
}

/** A che punto è una scadenza e quanti giorni mancano (negativi se è passata). */
export function status(deadline: Deadline, today: DateKey): { status: Status; days: number } {
  const days = daysBetween(fromDateKey(today), fromDateKey(deadline.date));
  if (deadline.done) return { status: 'done', days };
  if (days < 0) return { status: 'overdue', days };
  if (days === 0) return { status: 'due', days };
  return { status: days <= deadline.notice ? 'soon' : 'later', days };
}

/**
 * Quanto è urgente adesso (0–100), o undefined se non c'è ancora niente da fare:
 * dentro il preavviso sale da 45 (appena entrata) a 80 (domani), poi 85 il giorno stesso e 92 da scaduta.
 */
export function urgency(deadline: Deadline, today: DateKey): number | undefined {
  const { status: s, days } = status(deadline, today);
  if (s === 'overdue') return 92;
  if (s === 'due') return 85;
  if (s !== 'soon') return undefined;
  return deadline.notice > 1 ? Math.round(45 + (35 * (deadline.notice - days)) / (deadline.notice - 1)) : 80;
}

/**
 * I giorni in cui la scadenza cade dentro un intervallo (estremi compresi), ripetizioni future
 * incluse: serve al calendario. Si parte dalla prossima scadenza, quelle passate non tornano.
 */
export function occurrencesBetween(deadline: Deadline, from: DateKey, to: DateKey, max = 60): DateKey[] {
  const out: DateKey[] = [];
  let date = deadline.date;
  // Qualche passo in più del massimo: le prime occorrenze possono cadere prima dell'intervallo.
  for (let step = 0; step < 2000 && date <= to && out.length < max; step++) {
    if (date >= from) out.push(date);
    if (!deadline.repeat || deadline.done) break;
    date = nextOccurrence(date, deadline.repeat, deadline.anchor);
  }
  return out;
}
