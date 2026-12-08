import {
  addDays,
  differenceInCalendarDays,
  format,
  isSameDay,
  parseISO,
  startOfDay,
} from 'date-fns';
import { enGB, it } from 'date-fns/locale';

import type { Lang } from './types';

/** Giorno come stringa "YYYY-MM-DD" nel fuso del telefono. */
export type DateKey = string;

export const DAY_MS = 86_400_000;

export function toDateKey(d: Date | number): DateKey {
  return format(d, 'yyyy-MM-dd');
}

export function fromDateKey(key: DateKey): Date {
  return startOfDay(parseISO(key));
}

export function todayKey(now: Date | number = new Date()): DateKey {
  return toDateKey(now);
}

export function addDaysKey(key: DateKey, days: number): DateKey {
  return toDateKey(addDays(fromDateKey(key), days));
}

/** Giorni di calendario da `from` a `to` (negativo se `to` è nel passato). */
export function daysBetween(from: Date | number, to: Date | number): number {
  return differenceInCalendarDays(to, from);
}

/** Unisce un giorno e un orario "HH:mm" in un timestamp. */
export function atTime(day: DateKey | Date, time: string): number {
  const d = typeof day === 'string' ? fromDateKey(day) : startOfDay(day);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.getTime();
}

export function timeOf(d: Date | number): string {
  return format(d, 'HH:mm');
}

const locales = { it, en: enGB };

export function formatDate(d: Date | number, lang: Lang, pattern = 'EEE d MMM'): string {
  return format(d, pattern, { locale: locales[lang] });
}

const relative = {
  it: { today: 'Oggi', tomorrow: 'Domani', yesterday: 'Ieri' },
  en: { today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday' },
};

/** "Oggi", "Domani", "Ieri" oppure "mer 16 dic" (con l'anno se diverso da quello corrente). */
export function formatDay(d: Date | number, lang: Lang, now: Date | number = new Date()): string {
  const diff = daysBetween(now, d);
  if (diff === 0) return relative[lang].today;
  if (diff === 1) return relative[lang].tomorrow;
  if (diff === -1) return relative[lang].yesterday;
  const sameYear = new Date(d).getFullYear() === new Date(now).getFullYear();
  return formatDate(d, lang, sameYear ? 'EEE d MMM' : 'd MMM yyyy');
}

export { addDays, isSameDay, startOfDay };
