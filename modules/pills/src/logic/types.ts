import type { DateKey } from '@vibeplanner/core';

import type { UnitKind } from './package';

export type { UnitKind };

/** Una presa: a che ora e quante unità. */
export interface Dose {
  time: string; // "HH:mm"
  qty: number;
}

/**
 * Quando si prende. `doses` sono le prese di un giorno "attivo"; il resto dice quali giorni lo sono.
 * "asNeeded" non ha orari: `perWeek` è una stima del consumo (0 = non lo so).
 */
export type Schedule =
  | { kind: 'daily'; doses: Dose[] }
  | { kind: 'weekly'; doses: Dose[]; weekdays: number[] } // 0 = domenica … 6 = sabato
  | { kind: 'interval'; doses: Dose[]; every: number; anchor: DateKey }
  | { kind: 'monthly'; doses: Dose[]; day: number }
  | { kind: 'cycle'; doses: Dose[]; on: number; off: number; anchor: DateKey }
  | { kind: 'asNeeded'; doses: Dose[]; perWeek: number };

export type ScheduleKind = Schedule['kind'];

/** Regime di fornitura (dalla banca dati AIFA). */
export type Supply = 'otc' | 'sop' | 'rx' | 'rxOnce' | 'rxSpecial' | 'rxSpecialist' | 'hospital' | 'unknown';

/** Confezione con scadenza: `units` sono quelle che conteneva quando è stata aggiunta. */
export interface Batch {
  date: DateKey;
  units: number;
  lot?: string;
}

export interface Medicine {
  name: string;
  /** Dosaggio e forma, es. "20 mg compresse". */
  detail?: string;
  unit: UnitKind;
  /** Unità in una confezione integra. */
  packageSize?: number;
  schedule: Schedule;
  /** Scorta contata al momento `stockAt`; quella di oggi si calcola dalle prese successive. */
  stock: number;
  stockAt: number;
  /** Giorni di anticipo dell'avviso di riacquisto. Assente = calcolato dall'app. */
  leadDays?: number;
  remindIntake: boolean;
  batches?: Batch[];
  notes?: string;
  paused?: boolean;
  /** Comprata (spuntata nella lista della spesa) ma la scorta non è ancora stata aggiornata. */
  boughtAt?: number;

  // Dalla banca dati
  aic?: string;
  /** Altri codici a barre che l'utente ha associato a questo prodotto. */
  barcodes?: string[];
  ingredient?: string;
  holder?: string;
  holderCode?: string;
  supply?: Supply;
  /** Segnalazione AIFA di carenza, aggiornata periodicamente. */
  shortage?: { from?: string; until?: string; equivalent: boolean };
}

/** Presa registrata. Per le prese programmate l'id del documento è `${medId}:${at}`. */
export interface IntakeLog {
  medId: string;
  /** Orario programmato (o reale, per le prese fuori programma). */
  at: number;
  status: 'taken' | 'skipped';
  qty: number;
  scheduled: boolean;
}

export type CountMode = 'auto' | 'confirmed';
