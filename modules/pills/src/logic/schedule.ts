import { addDays, atTime, daysBetween, fromDateKey, startOfDay } from '@vibeplanner/core';

import type { Dose, Schedule } from './types';

export interface Occurrence {
  at: number;
  qty: number;
}

function lastDayOfMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** Il giorno è uno di quelli in cui la medicina si prende? */
export function isActiveDay(schedule: Schedule, day: Date): boolean {
  switch (schedule.kind) {
    case 'daily':
      return true;
    case 'weekly':
      return schedule.weekdays.includes(day.getDay());
    case 'interval': {
      const diff = daysBetween(fromDateKey(schedule.anchor), day);
      return diff >= 0 && diff % Math.max(1, schedule.every) === 0;
    }
    case 'monthly':
      // "Il 31" nei mesi corti diventa l'ultimo giorno.
      return day.getDate() === Math.min(schedule.day, lastDayOfMonth(day));
    case 'cycle': {
      const diff = daysBetween(fromDateKey(schedule.anchor), day);
      const length = Math.max(1, schedule.on + schedule.off);
      return diff >= 0 && diff % length < schedule.on;
    }
    case 'asNeeded':
      return false;
  }
}

/** Prese programmate con `from < orario <= to`, in ordine di tempo. */
export function occurrences(schedule: Schedule, from: number, to: number, limit = Infinity): Occurrence[] {
  const out: Occurrence[] = [];
  if (schedule.kind === 'asNeeded' || !schedule.doses.length || to <= from) return out;
  const doses = [...schedule.doses].sort((a, b) => a.time.localeCompare(b.time));
  let day = startOfDay(from);
  const end = startOfDay(to).getTime();
  while (day.getTime() <= end && out.length < limit) {
    if (isActiveDay(schedule, day)) {
      for (const dose of doses) {
        const at = atTime(day, dose.time);
        if (at > from && at <= to) out.push({ at, qty: dose.qty });
      }
    }
    day = addDays(day, 1);
  }
  return out.slice(0, limit === Infinity ? undefined : limit);
}

/** Unità consumate in media al giorno. */
export function dailyRate(schedule: Schedule): number {
  const perDay = schedule.doses.reduce((sum: number, d: Dose) => sum + d.qty, 0);
  switch (schedule.kind) {
    case 'daily':
      return perDay;
    case 'weekly':
      return (perDay * schedule.weekdays.length) / 7;
    case 'interval':
      return perDay / Math.max(1, schedule.every);
    case 'monthly':
      return perDay / 30.44;
    case 'cycle':
      return (perDay * schedule.on) / Math.max(1, schedule.on + schedule.off);
    case 'asNeeded':
      return schedule.perWeek / 7;
  }
}
