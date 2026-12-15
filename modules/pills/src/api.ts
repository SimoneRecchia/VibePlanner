import {
  addDays,
  atTime,
  daysBetween,
  formatDay,
  fromDateKey,
  startOfDay,
  type Collection,
  type DateKey,
  type Doc,
  type ModuleContext,
  type ScanInput,
  type Tone,
} from '@vibeplanner/core';

import { createDrugDb, type DrugDb } from './db';
import type { ParsedScan } from './logic/barcode';
import { occurrences } from './logic/schedule';
import { activeBatches, forecast, nextExpiry, type Forecast, type StockStatus } from './logic/stock';
import type { Batch, CountMode, IntakeLog, Medicine, Schedule, Supply, UnitKind } from './logic/types';

export interface DoseSlot {
  med: Doc<Medicine>;
  at: number;
  qty: number;
  log?: Doc<IntakeLog>;
}

/** Servizio "tasks" visto da qui: dichiarato a mano perché l'altro modulo può non esserci. */
export interface TasksLike {
  upsertExternal(input: { source: string; key: string; title: string; due?: DateKey; priority?: 1 | 2 | 3; duration?: string; notes?: string }): string;
  completeExternal(source: string, key: string): void;
  removeExternal(source: string, key: string): void;
}

/** Servizio "shopping" (modulo Spesa) visto da qui. */
export interface ShoppingLike {
  upsertExternal(input: { source: string; key: string; name: string; qty?: number; category?: string; due?: DateKey; note?: string }): string;
  removeExternal(source: string, key: string): void;
}

export interface PillsApi {
  meds: Collection<Medicine>;
  logs: Collection<IntakeLog>;
  db: DrugDb;
  /** Ultimo codice letto, in attesa della schermata di conferma. */
  lastScan?: ScanInput;
  mode(): CountMode;
  forecast(med: Doc<Medicine>, now?: number): Forecast;
  isShort(med: Medicine): boolean;
  needsPrescription(med: Medicine): boolean;
  expiry(med: Doc<Medicine>, f: Forecast, now?: number): { batch: Batch; days: number } | undefined;

  amount(units: number, unit: UnitKind): string;
  scheduleText(schedule: Schedule): string;
  statusLine(med: Doc<Medicine>, f: Forecast, now?: number): string;
  stockLine(med: Doc<Medicine>, f: Forecast, now?: number): string;
  tone(status: StockStatus): Tone;

  dosesBetween(from: number, to: number): DoseSlot[];
  dosesOn(day: Date | number): DoseSlot[];
  log(slot: DoseSlot, status: 'taken' | 'skipped', opts?: { silent?: boolean }): void;
  unlog(slot: DoseSlot): void;
  takeNow(med: Doc<Medicine>, qty?: number): void;

  create(data: Partial<Medicine> & { name: string }): Doc<Medicine>;
  remove(id: string): void;
  addStock(id: string, units: number, batch?: { date: DateKey; lot?: string }, opts?: { silent?: boolean }): void;
  setStock(id: string, units: number): void;
  findByCode(parsed: ParsedScan): Doc<Medicine> | undefined;
  tasks(): TasksLike | undefined;
  shopping(): ShoppingLike | undefined;
}

const PRESCRIPTION: Supply[] = ['rx', 'rxOnce', 'rxSpecial', 'rxSpecialist', 'hospital'];
const apis = new WeakMap<ModuleContext, PillsApi>();

export function pillsApi(ctx: ModuleContext): PillsApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

function create(ctx: ModuleContext): PillsApi {
  const meds = ctx.collection<Medicine>('medicines');
  const logs = ctx.collection<IntakeLog>('intakes');

  const number = (n: number) => {
    const text = Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
    return ctx.lang() === 'it' ? text.replace('.', ',') : text;
  };
  const day = (ts: number | Date, now: number) => formatDay(ts, ctx.lang(), now).toLowerCase();
  const times = (schedule: Schedule) =>
    schedule.doses.length
      ? [...schedule.doses]
          .sort((a, b) => a.time.localeCompare(b.time))
          .map((d) => (d.qty === 1 ? d.time : `${d.time} (${number(d.qty)})`))
          .join(', ')
      : ctx.t('schedule.noTimes');

  const api: PillsApi = {
    meds,
    logs,
    db: createDrugDb(ctx),
    mode: () => (ctx.settings.get<string>('countMode') === 'confirmed' ? 'confirmed' : 'auto'),
    forecast: (med, now = Date.now()) => forecast(med, logs.all(), now, api.mode(), { shortage: api.isShort(med) }),
    isShort: (med) => !!med.shortage,
    needsPrescription: (med) => !!med.supply && PRESCRIPTION.includes(med.supply),

    expiry(med, f, now = Date.now()) {
      const batch = nextExpiry(med.batches, f.stock);
      return batch ? { batch, days: daysBetween(now, fromDateKey(batch.date)) } : undefined;
    },

    amount: (units, unit) => `${number(units)} ${ctx.t(`units.${unit}`, { count: units })}`,

    scheduleText(schedule) {
      switch (schedule.kind) {
        case 'daily':
          return `${ctx.t('schedule.daily')} · ${times(schedule)}`;
        case 'weekly':
          return `${[...schedule.weekdays]
            .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
            .map((d) => ctx.t(`weekdays.${d}`))
            .join(', ')} · ${times(schedule)}`;
        case 'interval':
          return `${ctx.t('schedule.everyDays', { count: schedule.every })} · ${times(schedule)}`;
        case 'monthly':
          return `${ctx.t('schedule.monthDay', { day: schedule.day })} · ${times(schedule)}`;
        case 'cycle':
          return `${ctx.t('schedule.cycleText', { on: schedule.on, off: schedule.off })} · ${times(schedule)}`;
        case 'asNeeded':
          return schedule.perWeek > 0
            ? `${ctx.t('schedule.asNeeded')} · ${ctx.t('schedule.perWeek', { count: schedule.perWeek })}`
            : ctx.t('schedule.asNeeded');
      }
    },

    statusLine(med, f, now = Date.now()) {
      if (med.paused) return ctx.t('status.paused');
      if (f.status === 'out') return ctx.t('status.out');
      if (f.runOutAt === undefined) return f.status === 'soon' ? ctx.t('status.soon') : ctx.t('status.ok');
      const days = daysBetween(now, f.runOutAt);
      if (days <= 0) return ctx.t('status.runsOutToday');
      if (days > 365) return ctx.t('status.lastsLong');
      return `${ctx.t('status.runsOut', { day: day(f.runOutAt, now) })} · ${ctx.t('status.lasts', { count: days })}`;
    },

    stockLine: (med, f, now) => `${api.amount(f.stock, med.unit)} · ${api.statusLine(med, f, now)}`,

    tone: (status) => (status === 'ok' ? 'success' : status === 'soon' ? 'warning' : 'danger'),

    dosesBetween(from, to) {
      const slots: DoseSlot[] = [];
      for (const med of meds.all()) {
        if (med.paused) continue;
        for (const occ of occurrences(med.schedule, from, to)) {
          slots.push({ med, at: occ.at, qty: occ.qty, log: logs.get(`${med.id}:${occ.at}`) });
        }
      }
      return slots.sort((a, b) => a.at - b.at || a.med.name.localeCompare(b.med.name));
    },

    dosesOn(d) {
      const start = startOfDay(d);
      return api.dosesBetween(start.getTime() - 1, addDays(start, 1).getTime() - 1);
    },

    log(slot, status, opts) {
      logs.put(`${slot.med.id}:${slot.at}`, { medId: slot.med.id, at: slot.at, status, qty: slot.qty, scheduled: true });
      if (!opts?.silent) {
        ctx.toast(ctx.t(status === 'taken' ? 'dose.takenToast' : 'dose.skippedToast', { name: slot.med.name }), {
          label: ctx.t('dose.undo'),
          run: () => api.unlog(slot),
        });
      }
    },

    unlog: (slot) => logs.remove(`${slot.med.id}:${slot.at}`),

    takeNow(med, qty = 1) {
      const entry = logs.insert({ medId: med.id, at: Date.now(), status: 'taken', qty, scheduled: false });
      ctx.toast(ctx.t('dose.takenToast', { name: med.name }), { label: ctx.t('dose.undo'), run: () => logs.remove(entry.id) });
    },

    create(data) {
      return meds.insert({
        unit: 'tablet',
        schedule: { kind: 'asNeeded', doses: [], perWeek: 0 },
        stock: 0,
        stockAt: Date.now(),
        remindIntake: false,
        ...data,
      });
    },

    remove(id) {
      for (const entry of logs.all()) if (entry.medId === id) logs.remove(entry.id);
      meds.remove(id);
      api.tasks()?.removeExternal('pills', `restock:${id}`);
      api.shopping()?.removeExternal('pills', `restock:${id}`);
    },

    addStock(id, units, batch, opts) {
      const med = meds.get(id);
      if (!med || !(units > 0)) return;
      const now = Date.now();
      const before = { stock: med.stock, stockAt: med.stockAt, batches: med.batches };
      const current = api.forecast(med, now).stock;
      const batches = activeBatches(med.batches, current);
      if (batch) batches.push({ date: batch.date, units, lot: batch.lot });
      meds.update(id, { stock: current + units, stockAt: now, batches: batches.length ? batches : undefined });
      if (!opts?.silent) {
        ctx.toast(ctx.t('restock.added', { name: med.name, amount: api.amount(units, med.unit) }), {
          label: ctx.t('dose.undo'),
          run: () => void meds.update(id, before),
        });
      }
    },

    setStock(id, units) {
      const med = meds.get(id);
      if (!med || !(units >= 0)) return;
      const batches = activeBatches(med.batches, units);
      meds.update(id, { stock: units, stockAt: Date.now(), batches: batches.length ? batches : undefined });
    },

    findByCode(parsed) {
      const codes = [parsed.aic, parsed.gtin].filter((c): c is string => !!c);
      return meds.all().find((m) => codes.some((c) => m.aic === c || m.barcodes?.includes(c)));
    },

    tasks: () => (ctx.modules.isInstalled('tasks') ? ctx.services.get<TasksLike>('tasks') : undefined),
    shopping: () => (ctx.modules.isInstalled('shopping') ? ctx.services.get<ShoppingLike>('shopping') : undefined),
  };
  return api;
}

/** Orario programmato più recente per un dato "HH:mm" (oggi, oppure ieri se non è ancora passato). */
export function latestSlot(time: string, now: number): number {
  const today = atTime(new Date(now), time);
  return today <= now + 10 * 60_000 ? today : atTime(addDays(new Date(now), -1), time);
}
