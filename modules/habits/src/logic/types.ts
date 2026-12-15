import type { DateKey, IconName } from '@vibeplanner/core';

export interface Habit {
  title: string;
  icon?: IconName;
  /** Giorni della settimana in cui va fatta: 0 = domenica … 6 = sabato, come Date.getDay(). Tutti e 7 = ogni giorno. */
  days: number[];
  /** Promemoria, "HH:mm". */
  reminder?: string;
  /** In pausa: resta in elenco ma non viene contata né ricordata. */
  archived?: boolean;
}

/** Una spunta: quel giorno l'abitudine è stata fatta. L'id è `${habitId}:${day}`; togliere il documento = non fatta. */
export interface Check {
  habitId: string;
  day: DateKey;
}

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WORKDAYS = [1, 2, 3, 4, 5];
export const WEEKEND = [0, 6];
/** La settimana come si legge in Italia: da lunedì a domenica. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function sameDays(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((d) => b.includes(d));
}

/** Le icone tra cui scegliere nella scheda. */
export const ICONS: IconName[] = [
  'water-outline',
  'walk-outline',
  'book-outline',
  'bed-outline',
  'barbell-outline',
  'leaf-outline',
  'restaurant-outline',
  'brush-outline',
  'musical-notes-outline',
  'heart-outline',
  'sunny-outline',
  'moon-outline',
];

/** Abitudini già pronte, proposte finché l'elenco è corto: il titolo è in `presets.<key>`. */
export const PRESETS: { key: string; icon: IconName }[] = [
  { key: 'water', icon: 'water-outline' },
  { key: 'walk', icon: 'walk-outline' },
  { key: 'read', icon: 'book-outline' },
  { key: 'tidy', icon: 'brush-outline' },
  { key: 'stretch', icon: 'barbell-outline' },
  { key: 'bed', icon: 'bed-outline' },
];
