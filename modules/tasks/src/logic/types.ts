import type { DateKey } from '@vibeplanner/core';

export type Duration = 'xs' | 's' | 'm' | 'l' | 'xl';
export type Priority = 1 | 2 | 3;

/** Stima in minuti di ciascuna taglia. */
export const DURATION_MIN: Record<Duration, number> = { xs: 5, s: 30, m: 120, l: 300, xl: 900 };
export const DURATIONS: Duration[] = ['xs', 's', 'm', 'l', 'xl'];

export interface Step {
  id: string;
  title: string;
  done: boolean;
}

export interface Repeat {
  every: number;
  unit: 'day' | 'week' | 'month';
}

export interface Task {
  title: string;
  notes?: string;
  /** Scadenza. */
  due?: DateKey;
  dueTime?: string;
  /** Non iniziabile prima di questo giorno. */
  start?: DateKey;
  /** "Quando lo faccio": il momento che l'utente si è dato. */
  planned?: number;
  duration: Duration;
  priority: Priority;
  steps?: Step[];
  repeat?: Repeat;
  done: boolean;
  doneAt?: number;
  snoozedUntil?: number;
  /** Impegno creato da un altro modulo (es. "comprare una medicina"). */
  external?: { source: string; key: string };
}
