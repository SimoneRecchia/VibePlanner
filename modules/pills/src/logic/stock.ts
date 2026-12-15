import { addDaysKey, DAY_MS, fromDateKey, toDateKey, type DateKey } from '@vibeplanner/core';

import { dailyRate, occurrences } from './schedule';
import type { Batch, CountMode, IntakeLog, Medicine, Supply } from './types';

/** Fin dove guardiamo avanti per capire quando finisce la scorta. */
const HORIZON_DAYS = 550;

export type StockStatus = 'ok' | 'soon' | 'urgent' | 'out';

export interface Forecast {
  /** Unità disponibili adesso. */
  stock: number;
  /** Prima presa che la scorta non copre. Assente se non è prevedibile o è molto lontana. */
  runOutAt?: number;
  /** Giorni (anche frazioni) da adesso a `runOutAt`. */
  daysLeft?: number;
  /** Giorni di anticipo applicati (scelti dall'utente o calcolati). */
  leadDays: number;
  /** true se l'anticipo è quello calcolato dall'app. */
  autoLead: boolean;
  /** Giorno in cui muoversi per ricomprare. */
  reorderOn?: DateKey;
  status: StockStatus;
}

type Log = Pick<IntakeLog, 'medId' | 'at' | 'status' | 'qty' | 'scheduled'>;

function logsOf(med: { id?: string }, logs: Log[]): Log[] {
  return med.id ? logs.filter((l) => l.medId === med.id) : [];
}

/**
 * Scorta attuale. In modalità "auto" ogni presa programmata si considera fatta, a meno che
 * sia segnata come saltata; in modalità "confirmed" contano solo le prese confermate.
 */
export function currentStock(med: Medicine & { id?: string }, logs: Log[], now: number, mode: CountMode): number {
  const mine = logsOf(med, logs).filter((l) => l.at > med.stockAt);
  let used = 0;
  if (mode === 'auto' && !med.paused) {
    const byTime = new Map(mine.filter((l) => l.scheduled).map((l) => [l.at, l]));
    for (const occ of occurrences(med.schedule, med.stockAt, now)) {
      const log = byTime.get(occ.at);
      used += log ? (log.status === 'taken' ? log.qty : 0) : occ.qty;
      byTime.delete(occ.at);
    }
    // Prese confermate in anticipo o che non corrispondono più al programma.
    for (const log of byTime.values()) if (log.status === 'taken') used += log.qty;
    for (const log of mine) if (!log.scheduled && log.status === 'taken') used += log.qty;
  } else {
    for (const log of mine) if (log.status === 'taken') used += log.qty;
  }
  return Math.max(0, Math.round((med.stock - used) * 100) / 100);
}

/** Giorni che servono in media per procurarsi il prodotto, secondo il regime di fornitura. */
export function procurementDays(supply: Supply | undefined): number {
  switch (supply) {
    case 'otc':
    case 'sop':
      return 2;
    case 'rx':
      return 4;
    case 'rxOnce':
    case 'rxSpecial':
      return 5;
    case 'rxSpecialist':
    case 'hospital':
      return 7;
    default:
      return 3;
  }
}

/**
 * Anticipo predefinito dell'avviso, in giorni prima che la scorta finisca.
 *
 * - si parte dal tempo che serve per procurarsela (di più se ci vuole la ricetta);
 * - si aggiunge un decimo della durata di una confezione, fino a 5 giorni: chi compra
 *   ogni tre mesi ha bisogno di più preavviso di chi compra ogni settimana;
 * - non si supera il 40% della durata della confezione, altrimenti con confezioni brevi
 *   l'avviso sarebbe sempre acceso;
 * - se il farmaco risulta carente si aggiungono 5 giorni.
 */
export function autoLeadDays(args: { rate: number; packUnits: number; supply?: Supply; shortage?: boolean }): number {
  const base = procurementDays(args.supply) + (args.shortage ? 5 : 0);
  if (args.rate <= 0 || args.packUnits <= 0) return base;
  const packDays = args.packUnits / args.rate;
  const lead = Math.min(base + Math.min(5, packDays * 0.1), Math.max(1, packDays * 0.4));
  return Math.max(1, Math.min(21, Math.round(lead)));
}

/** Le farmacie la domenica sono quasi tutte chiuse: l'avviso si anticipa al sabato. */
function avoidSunday(day: DateKey): DateKey {
  return fromDateKey(day).getDay() === 0 ? addDaysKey(day, -1) : day;
}

export function forecast(
  med: Medicine & { id?: string },
  logs: Log[],
  now: number,
  mode: CountMode,
  opts: { shortage?: boolean } = {},
): Forecast {
  const stock = currentStock(med, logs, now, mode);
  const rate = dailyRate(med.schedule);
  // Senza sapere quanto contiene una confezione si ragiona su una da circa tre settimane:
  // altrimenti chi parte con poche unità verrebbe avvisato solo il giorno prima.
  const packUnits = med.packageSize ?? Math.max(med.stock, stock, rate * 20);
  const auto = autoLeadDays({ rate, packUnits, supply: med.supply, shortage: opts.shortage });
  const leadDays = med.leadDays ?? auto;
  const base: Forecast = { stock, leadDays, autoLead: med.leadDays === undefined, status: 'ok' };

  if (med.paused) return base;

  let runOutAt: number | undefined;
  if (med.schedule.kind === 'asNeeded') {
    if (rate > 0) runOutAt = now + (stock / rate) * DAY_MS;
    else {
      // Consumo sconosciuto: ci si regola sulla scorta rimasta (un quinto della confezione).
      // Chi conta poche unità intere (un flacone, due tubetti) viene avvisato solo quando finiscono.
      const full = med.packageSize ?? med.stock;
      const low = full > 5 ? Math.max(2, Math.ceil(full * 0.2)) : 0;
      return { ...base, status: stock <= 0 ? 'out' : stock <= low ? 'soon' : 'ok' };
    }
  } else {
    const done = new Set(logsOf(med, logs).filter((l) => l.scheduled).map((l) => l.at));
    let left = stock;
    for (const occ of occurrences(med.schedule, now, now + HORIZON_DAYS * DAY_MS)) {
      if (done.has(occ.at)) continue; // già registrata in anticipo
      if (left < occ.qty) {
        runOutAt = occ.at;
        break;
      }
      left -= occ.qty;
    }
  }
  if (runOutAt === undefined) return base;

  const daysLeft = Math.max(0, (runOutAt - now) / DAY_MS);
  const urgentDays = Math.min(leadDays, procurementDays(med.supply));
  const status: StockStatus = stock <= 0 ? 'out' : daysLeft <= urgentDays ? 'urgent' : daysLeft <= leadDays ? 'soon' : 'ok';
  const reorderOn = avoidSunday(addDaysKey(toDateKey(runOutAt), -leadDays));
  return { ...base, runOutAt, daysLeft, reorderOn, status };
}

/**
 * Confezioni con scadenza ancora in uso: si presume di consumare prima quelle che scadono
 * prima, quindi la scorta rimasta appartiene alle confezioni con scadenza più lontana.
 */
export function activeBatches(batches: Batch[] | undefined, stock: number): Batch[] {
  if (!batches?.length || stock <= 0) return [];
  const sorted = [...batches].sort((a, b) => b.date.localeCompare(a.date));
  const out: Batch[] = [];
  let left = stock;
  for (const b of sorted) {
    if (left <= 0) break;
    const units = Math.min(b.units, left);
    out.push({ ...b, units });
    left -= units;
  }
  return out.reverse();
}

/** Prossima scadenza tra le confezioni ancora in uso. */
export function nextExpiry(batches: Batch[] | undefined, stock: number): Batch | undefined {
  return activeBatches(batches, stock)[0];
}
