import { addDaysKey, fromDateKey, toDateKey, type DateKey } from '@vibeplanner/core';

import type { Habit } from './types';

/** Quel che serve di un'abitudine per fare i conti: i giorni previsti e quando è nata. */
export type Scheduled = Pick<Habit, 'days'> & { createdAt?: number };

/** Un giorno nella riga di pallini: fatto, saltato, non previsto, oppure oggi ancora da fare. */
export type DayState = 'done' | 'missed' | 'off' | 'todo';

export function isScheduled(habit: Pick<Habit, 'days'>, day: DateKey): boolean {
  return habit.days.includes(fromDateKey(day).getDay());
}

const pad = (n: number) => String(n).padStart(2, '0');

/** I giorni da `from` a `to` compresi (anche all'indietro, se `to` viene prima), con il giorno della settimana. */
function* walk(from: DateKey, to: DateKey): Generator<{ day: DateKey; weekday: number }> {
  const step = from <= to ? 1 : -1;
  const d = fromDateKey(from);
  // A mezzogiorno, così il cambio dell'ora non fa saltare né ripetere un giorno.
  d.setHours(12);
  for (;;) {
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (step > 0 ? day > to : day < to) return;
    yield { day, weekday: d.getDay() };
    d.setDate(d.getDate() + step);
  }
}

/**
 * Il primo giorno che conta: quello in cui l'abitudine è stata creata, o la prima spunta se viene prima
 * (succede quando un'abitudine eliminata viene ripristinata). Prima di allora nessun giorno è "saltato".
 */
function firstDay(habit: Scheduled, doneDays: ReadonlySet<DateKey>, today: DateKey): DateKey {
  let first = habit.createdAt === undefined ? today : toDateKey(habit.createdAt);
  if (first > today) first = today;
  for (const day of doneDays) if (day < first) first = day;
  return first;
}

/**
 * La serie in corso: quanti giorni previsti di fila sono stati fatti, contando all'indietro da oggi.
 * Oggi non ancora fatto non la interrompe, e i giorni in cui l'abitudine non è prevista si saltano.
 */
export function streak(habit: Scheduled, doneDays: ReadonlySet<DateKey>, today: DateKey): number {
  let count = 0;
  for (const { day, weekday } of walk(today, firstDay(habit, doneDays, today))) {
    if (!habit.days.includes(weekday)) continue;
    if (doneDays.has(day)) count++;
    else if (day !== today) break;
  }
  return count;
}

/** La serie più lunga di sempre, compresa quella in corso. */
export function bestStreak(habit: Scheduled, doneDays: ReadonlySet<DateKey>, today: DateKey): number {
  let best = 0;
  let run = 0;
  for (const { day, weekday } of walk(firstDay(habit, doneDays, today), today)) {
    if (!habit.days.includes(weekday)) continue;
    if (doneDays.has(day)) best = Math.max(best, ++run);
    else if (day !== today) run = 0;
  }
  return best;
}

/**
 * Quanta parte dei giorni previsti è stata fatta (0–1) negli ultimi `windowDays` giorni, da quando l'abitudine
 * esiste. Oggi conta solo se è già fatto. `undefined` finché non c'è ancora nulla da misurare.
 */
export function rate(habit: Scheduled, doneDays: ReadonlySet<DateKey>, today: DateKey, windowDays = 30): number | undefined {
  const first = firstDay(habit, doneDays, today);
  const from = addDaysKey(today, 1 - windowDays);
  let done = 0;
  let scheduled = 0;
  for (const { day, weekday } of walk(from > first ? from : first, today)) {
    if (!habit.days.includes(weekday)) continue;
    if (doneDays.has(day)) done++;
    if (doneDays.has(day) || day !== today) scheduled++;
  }
  return scheduled ? done / scheduled : undefined;
}

/** Gli ultimi `n` giorni, dal più vecchio a oggi: è la riga di pallini accanto a ogni abitudine. */
export function lastDays(habit: Scheduled, doneDays: ReadonlySet<DateKey>, today: DateKey, n = 7): DayState[] {
  const first = firstDay(habit, doneDays, today);
  const states: DayState[] = [];
  for (const { day, weekday } of walk(addDaysKey(today, 1 - n), today)) {
    if (doneDays.has(day)) states.push('done');
    else if (!habit.days.includes(weekday) || day < first) states.push('off');
    else states.push(day === today ? 'todo' : 'missed');
  }
  return states;
}
