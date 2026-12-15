import {
  addDaysKey,
  atTime,
  DAY_MS,
  formatDay,
  fromDateKey,
  startOfDay,
  todayKey,
  toDateKey,
  type CalendarEvent,
  type Doc,
  type ModuleContext,
  type ModuleDefinition,
  type ModuleSummary,
  type NotificationSpec,
  type NotificationTrigger,
  type NowItem,
  type Tip,
} from '@vibeplanner/core';

import { latestSlot, pillsApi, type DoseSlot, type PillsApi } from './api';
import { translations } from './i18n';
import { parseScan } from './logic/barcode';
import { occurrences } from './logic/schedule';
import { activeBatches } from './logic/stock';
import type { Medicine } from './logic/types';
import { createFromScan, defaultUnits, addToExisting, resolveScan } from './scan';
import { EditMedicineScreen } from './screens/EditMedicine';
import { HomeScreen } from './screens/Home';
import { MedicineScreen } from './screens/Medicine';
import { ScanScreen } from './screens/Scan';

const HOUR = 3_600_000;

/**
 * Dove finisce "da ricomprare" quando ci sono altri moduli: nella lista della spesa (sotto Farmacia)
 * se c'è Spesa, altrimenti tra gli impegni. Sempre e solo se l'utente lo vuole.
 */
function restockTarget(ctx: ModuleContext, api: PillsApi): 'shopping' | 'tasks' | undefined {
  if (ctx.settings.get<boolean>('addToShopping') && api.shopping()) return 'shopping';
  if (ctx.settings.get<boolean>('createTask') && api.tasks()) return 'tasks';
  return undefined;
}

/** `quiet`: la segnalazione arriva da un altro modulo, quindi niente cambio di schermata. */
function bought(ctx: ModuleContext, api: PillsApi, med: Doc<Medicine>, quiet = false) {
  const update = () => ctx.nav.open('med', { id: med.id, update: '1' });
  if (med.packageSize) api.addStock(med.id, med.packageSize);
  else if (quiet) {
    // Non si sa quante unità ha la confezione: resta da dire la scorta, senza richiederla di nuovo alla lista.
    api.meds.update(med.id, { boughtAt: Date.now() });
    ctx.toast(ctx.t('restock.updateStock', { name: med.name }), { label: ctx.t('restock.update'), run: update });
  } else update();
}

/** Comprata da poco, in attesa che l'utente dica quante unità ha adesso. */
function awaitingStock(med: Medicine, now: number): boolean {
  return !!med.boughtAt && med.boughtAt > med.stockAt && now - med.boughtAt < 3 * DAY_MS;
}

function buildNow(ctx: ModuleContext, api: PillsApi, nowDate: Date): NowItem[] {
  const now = nowDate.getTime();
  const items: NowItem[] = [];

  // Prese da fare: da mezz'ora prima fino a qualche ora dopo (di più se la scorta scala solo su conferma).
  const back = api.mode() === 'confirmed' ? 18 * HOUR : 4 * HOUR;
  const bySlot = new Map<number, DoseSlot[]>();
  for (const slot of api.dosesBetween(now - back, now + HOUR / 2)) {
    if (!slot.med.remindIntake || slot.log) continue;
    bySlot.set(slot.at, [...(bySlot.get(slot.at) ?? []), slot]);
  }
  for (const [at, slots] of bySlot) {
    const time = formatTime(at);
    const single = slots.length === 1 ? slots[0] : undefined;
    items.push({
      id: `dose:${at}`,
      title: single ? ctx.t('dose.nowTitle', { name: single.med.name }) : ctx.t('dose.nowTitleMany', { time }),
      reason: single
        ? ctx.t('dose.nowReason', { amount: api.amount(single.qty, single.med.unit), time })
        : slots.map((s) => s.med.name).join(', '),
      score: at <= now ? 96 : 82,
      tone: 'info',
      icon: 'medkit-outline',
      primary: {
        label: ctx.t(single ? 'dose.take' : 'dose.takeAll'),
        icon: 'checkmark',
        run: () => {
          slots.forEach((s) => api.log(s, 'taken', { silent: !single }));
          if (!single) ctx.toast(ctx.t('dose.takenAllToast'));
        },
      },
      secondary: [{ label: ctx.t('dose.skip'), icon: 'close', run: () => slots.forEach((s) => api.log(s, 'skipped', { silent: !single })) }],
      onPress: () => (single ? ctx.nav.open('med', { id: single.med.id }) : ctx.nav.open('home')),
    });
  }

  const elsewhere = restockTarget(ctx, api) !== undefined;
  const expiryDays = ctx.settings.get<number>('expiryDays');
  for (const med of api.meds.all()) {
    if (med.paused) continue;
    const f = api.forecast(med, now);
    const open = () => ctx.nav.open('med', { id: med.id });
    // Se il riacquisto è già nella lista della spesa o tra gli impegni, qui sarebbe un doppione.
    if (f.status !== 'ok' && awaitingStock(med, now)) {
      items.push({
        id: `stock:${med.id}`,
        title: ctx.t('restock.updateStock', { name: med.name }),
        reason: api.statusLine(med, f, now),
        score: 70,
        tone: 'info',
        icon: 'create-outline',
        primary: { label: ctx.t('restock.update'), icon: 'create-outline', run: () => ctx.nav.open('med', { id: med.id, update: '1' }) },
        onPress: open,
      });
    } else if (f.status !== 'ok' && !elsewhere) {
      items.push({
        id: `restock:${med.id}`,
        title: ctx.t(api.needsPrescription(med) ? 'restock.nowTitleRx' : 'restock.nowTitle', { name: med.name }),
        reason:
          f.status === 'out'
            ? ctx.t('restock.reasonOut')
            : ctx.t('restock.reasonLeft', { amount: api.amount(f.stock, med.unit), when: api.statusLine(med, f, now).toLowerCase() }),
        score: f.status === 'out' ? 90 : f.status === 'urgent' ? 85 : 60,
        tone: api.tone(f.status),
        icon: 'cart-outline',
        primary: { label: ctx.t('restock.bought'), icon: 'checkmark', run: () => bought(ctx, api, med) },
        onPress: open,
      });
    }
    const exp = api.expiry(med, f, now);
    if (exp && exp.days <= expiryDays) {
      const day = formatDay(fromDateKey(exp.batch.date), ctx.lang(), now).toLowerCase();
      items.push({
        id: `expiry:${med.id}`,
        title: med.name,
        reason: ctx.t(exp.days < 0 ? 'status.expired' : 'status.expires', { day }),
        score: exp.days < 0 ? 70 : 45,
        tone: exp.days < 0 ? 'danger' : 'warning',
        icon: 'hourglass-outline',
        onPress: open,
      });
    }
  }
  return items;
}

function formatTime(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildCalendar(ctx: ModuleContext, api: PillsApi, from: Date, to: Date): CalendarEvent[] {
  const now = Date.now();
  const today = todayKey(now);
  const events: CalendarEvent[] = [];
  const inRange = (ts: number) => ts >= from.getTime() && ts <= to.getTime();
  const auto = api.mode() === 'auto';

  for (const med of api.meds.all()) {
    if (med.paused) continue;
    const open = () => ctx.nav.open('med', { id: med.id });
    if (med.remindIntake) {
      for (const occ of occurrences(med.schedule, from.getTime() - 1, to.getTime(), 400)) {
        const log = api.logs.get(`${med.id}:${occ.at}`);
        events.push({
          id: `dose:${med.id}:${occ.at}`,
          title: med.name,
          subtitle: log?.status === 'skipped' ? ctx.t('dose.skipped') : api.amount(occ.qty, med.unit),
          at: occ.at,
          icon: 'medkit-outline',
          done: log ? log.status === 'taken' : auto && occ.at <= now,
          marker: false,
          onPress: open,
        });
      }
    }
    const f = api.forecast(med, now);
    if (f.reorderOn && f.reorderOn >= today && inRange(fromDateKey(f.reorderOn).getTime())) {
      events.push({
        id: `buy:${med.id}`,
        title: ctx.t('calendar.reorder', { name: med.name }),
        at: fromDateKey(f.reorderOn).getTime(),
        allDay: true,
        icon: 'cart-outline',
        tone: 'warning',
        onPress: open,
      });
    }
    if (f.runOutAt && inRange(startOfDay(f.runOutAt).getTime())) {
      events.push({
        id: `out:${med.id}`,
        title: ctx.t('calendar.runOut', { name: med.name }),
        at: startOfDay(f.runOutAt).getTime(),
        allDay: true,
        icon: 'alert-circle-outline',
        tone: 'danger',
        onPress: open,
      });
    }
    for (const batch of activeBatches(med.batches, f.stock)) {
      const at = fromDateKey(batch.date).getTime();
      if (inRange(at)) {
        events.push({ id: `exp:${med.id}:${batch.date}`, title: ctx.t('calendar.expiry', { name: med.name }), at, allDay: true, icon: 'hourglass-outline', tone: 'warning', onPress: open });
      }
    }
  }
  return events;
}

function buildNotifications(ctx: ModuleContext, api: PillsApi): NotificationSpec[] {
  const now = Date.now();
  const today = todayKey(now);
  const restockTime = ctx.settings.get<string>('restockTime');
  const expiryDays = ctx.settings.get<number>('expiryDays');
  const specs: NotificationSpec[] = [];
  const meds = api.meds.all().filter((m) => !m.paused);

  // --- prese: un avviso per orario, con dentro tutte le medicine di quell'orario -----------
  type Entry = { med: Doc<Medicine>; qty: number };
  const groups = new Map<string, { trigger: NotificationTrigger; time: string; entries: Entry[] }>();
  const add = (key: string, trigger: NotificationTrigger, time: string, entry: Entry) => {
    const group = groups.get(key) ?? { trigger, time, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  };
  for (const med of meds) {
    if (!med.remindIntake) continue;
    const s = med.schedule;
    const hm = (time: string) => ({ hour: Number(time.slice(0, 2)), minute: Number(time.slice(3, 5)) });
    // Gli orari fissi usano avvisi ripetuti dal sistema: continuano anche se l'app non viene aperta.
    if (s.kind === 'daily') {
      for (const d of s.doses) add(`d:${d.time}`, { type: 'daily', ...hm(d.time) }, d.time, { med, qty: d.qty });
    } else if (s.kind === 'weekly') {
      for (const wd of s.weekdays) for (const d of s.doses) add(`w:${wd}:${d.time}`, { type: 'weekly', weekday: wd + 1, ...hm(d.time) }, d.time, { med, qty: d.qty });
    } else if (s.kind !== 'asNeeded') {
      for (const occ of occurrences(s, now, now + 21 * DAY_MS, 8)) add(`t:${occ.at}`, { type: 'date', at: occ.at }, formatTime(occ.at), { med, qty: occ.qty });
    }
  }
  for (const [key, group] of groups) {
    const one = group.entries.length === 1 ? group.entries[0] : undefined;
    specs.push({
      id: `in:${key}`,
      title: one ? ctx.t('notif.intakeTitle', { name: one.med.name }) : ctx.t('notif.intakeTitleMany'),
      body: one ? api.amount(one.qty, one.med.unit) : group.entries.map((e) => `${e.med.name} (${api.amount(e.qty, e.med.unit)})`).join(', '),
      trigger: group.trigger,
      category: 'intake',
      data: { kind: 'intake', time: group.time },
      route: { screen: 'home' },
      priority: 5,
      timeSensitive: true,
    });
  }

  // --- scorte e scadenze --------------------------------------------------------------------
  for (const med of meds) {
    const f = api.forecast(med, now);
    const route = { screen: 'med', params: { id: med.id } };
    const title = ctx.t(api.needsPrescription(med) ? 'notif.restockTitleRx' : 'notif.restockTitle', { name: med.name });
    if (f.runOutAt && f.reorderOn) {
      // Dal giorno dell'avviso in poi, un promemoria al giorno finché non si ricompra.
      let day = f.reorderOn < today ? today : f.reorderOn;
      for (let i = 0, n = 0; i < 6 && n < 3; i++, day = addDaysKey(day, 1)) {
        const at = atTime(day, restockTime);
        if (at <= now) continue;
        if (at > f.runOutAt + DAY_MS) break;
        const days = Math.round((f.runOutAt - at) / DAY_MS);
        specs.push({
          id: `restock:${med.id}:${n}`,
          title,
          body: days <= 0 ? ctx.t('notif.restockBodyOut') : ctx.t('notif.restockBody', { count: days }),
          trigger: { type: 'date', at },
          route,
          priority: n === 0 ? 4 : 3,
        });
        n++;
      }
    } else if (f.status !== 'ok') {
      const todayAt = atTime(today, restockTime);
      specs.push({
        id: `restock:${med.id}:low`,
        title,
        body: ctx.t('notif.restockBodyLow', { amount: api.amount(f.stock, med.unit) }),
        trigger: { type: 'date', at: todayAt > now ? todayAt : atTime(addDaysKey(today, 1), restockTime) },
        route,
        priority: 3,
      });
    }
    const exp = api.expiry(med, f, now);
    if (exp) {
      [expiryDays, 0].forEach((before, i) => {
        const at = atTime(addDaysKey(exp.batch.date, -before), restockTime);
        if (at <= now) return;
        specs.push({
          id: `exp:${med.id}:${i}`,
          title: ctx.t('notif.expiryTitle', { name: med.name }),
          body: ctx.t('notif.expiryBody', { day: formatDay(fromDateKey(exp.batch.date), ctx.lang(), at).toLowerCase() }),
          trigger: { type: 'date', at },
          route,
          priority: 2,
        });
      });
    }
  }
  return specs;
}

function buildTips(ctx: ModuleContext, api: PillsApi, nowDate: Date): Tip[] {
  const now = nowDate.getTime();
  const tips: Tip[] = [];
  const tip = (key: string, med: Doc<Medicine>): Tip => ({
    id: `${key}:${med.id}`,
    title: ctx.t(`tips.${key}.title`, { name: med.name }),
    body: ctx.t(`tips.${key}.body`, { name: med.name }),
    source: ctx.t(`tips.${key}.source`) || undefined,
    action: { label: med.name, icon: 'medkit-outline', run: () => ctx.nav.open('med', { id: med.id }) },
  });
  for (const med of api.meds.all()) {
    if (med.paused) continue;
    const f = api.forecast(med, now);
    const exp = api.expiry(med, f, now);
    if (exp && exp.days < 0) tips.push(tip('expired', med));
    else if (api.isShort(med)) tips.push(tip('shortage', med));
    else if (f.status !== 'ok' && api.needsPrescription(med)) tips.push(tip('prescription', med));
  }
  return tips.slice(0, 2);
}

/** Tiene allineate la lista della spesa o gli impegni "Compra …" con lo stato delle scorte. */
function syncRestock(ctx: ModuleContext, api: PillsApi) {
  const tasks = api.tasks();
  const shopping = api.shopping();
  if (!tasks && !shopping) return;
  const target = restockTarget(ctx, api);
  const now = Date.now();
  for (const med of api.meds.all()) {
    const key = `restock:${med.id}`;
    const f = med.paused ? undefined : api.forecast(med, now);
    const needed = !!f && f.status !== 'ok' && !awaitingStock(med, now);
    const rx = api.needsPrescription(med);
    // Da fare entro l'ultimo giorno coperto dalla scorta.
    const due = f?.runOutAt ? toDateKey(Math.max(now, f.runOutAt - DAY_MS)) : undefined;

    if (tasks) {
      if (target !== 'tasks' || !f) tasks.removeExternal('pills', key);
      else if (!needed) tasks.completeExternal('pills', key);
      else {
        tasks.upsertExternal({
          source: 'pills',
          key,
          title: ctx.t(rx ? 'restock.taskTitleRx' : 'restock.taskTitle', { name: med.name }),
          due,
          priority: f.status === 'soon' ? 2 : 3,
          duration: 's',
          notes: ctx.t('restock.taskNotes'),
        });
      }
    }
    if (shopping) {
      if (target === 'shopping' && needed) {
        shopping.upsertExternal({ source: 'pills', key, name: med.name, category: 'pharmacy', due, note: rx ? ctx.t('restock.shoppingNoteRx') : undefined });
      } else shopping.removeExternal('pills', key);
    }
  }
}

/** Due parole sullo stato: prese in sospeso, poi scorte, poi la prossima presa di oggi. */
function buildSummary(ctx: ModuleContext, api: PillsApi, nowDate: Date): ModuleSummary {
  const now = nowDate.getTime();
  const meds = api.meds.all().filter((m) => !m.paused);
  if (!meds.length) return { text: ctx.t('summary.empty') };
  const waiting = (from: number, to: number) => api.dosesBetween(from, to).filter((s) => s.med.remindIntake && !s.log);
  const pending = waiting(now - 4 * HOUR, now).length;
  if (pending) return { text: ctx.t('summary.doses', { count: pending }), tone: 'info', badge: pending };
  const low = meds.filter((m) => api.forecast(m, now).status !== 'ok').length;
  if (low) return { text: ctx.t('summary.low', { count: low }), tone: 'warning', badge: low };
  const next = waiting(now, startOfDay(nowDate).getTime() + DAY_MS)[0];
  if (next) return { text: ctx.t('summary.next', { time: formatTime(next.at) }) };
  return { text: ctx.t('summary.ok'), tone: 'success' };
}

/** Aggiorna le segnalazioni di carenza AIFA sulle medicine collegate alla banca dati. */
async function refreshShortages(api: PillsApi) {
  if (!api.meds.all().some((m) => m.aic)) return;
  const file = await api.db.shortages();
  if (!file) return;
  const soon = addDaysKey(todayKey(), 14);
  for (const med of api.meds.all()) {
    if (!med.aic) continue;
    const item = file.items[med.aic];
    const next = item && (!item[0] || item[0] <= soon) ? { from: item[0] || undefined, until: item[1] || undefined, equivalent: item[2] === 1 } : undefined;
    if (JSON.stringify(next) !== JSON.stringify(med.shortage)) api.meds.update(med.id, { shortage: next });
  }
}

export const pillsModule: ModuleDefinition = {
  manifest: {
    id: 'pills',
    version: '0.1.0',
    icon: 'medkit-outline',
    color: '#0E9F8E',
    integrates: ['shopping', 'tasks'],
  },
  translations,

  setup(ctx) {
    const api = pillsApi(ctx);

    ctx.settings.define([
      { key: 'confirmAfterScan', type: 'boolean', default: true, label: ctx.t('settings.confirmAfterScan'), description: ctx.t('settings.confirmAfterScanHint') },
      {
        key: 'countMode',
        type: 'select',
        default: 'auto',
        label: ctx.t('settings.countMode'),
        description: ctx.t('settings.countModeHint'),
        options: [
          { value: 'auto', label: ctx.t('settings.countAuto') },
          { value: 'confirmed', label: ctx.t('settings.countConfirmed') },
        ],
      },
      { key: 'restockTime', type: 'time', default: '10:00', label: ctx.t('settings.restockTime') },
      { key: 'expiryDays', type: 'number', default: 30, min: 7, max: 90, step: 1, unit: ctx.t('settings.expiryDaysUnit'), label: ctx.t('settings.expiryDays') },
      {
        key: 'createTask',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.createTask'),
        description: ctx.t('settings.createTaskHint'),
        visible: () => ctx.modules.isInstalled('tasks'),
      },
      {
        key: 'addToShopping',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.addToShopping'),
        description: ctx.t('settings.addToShoppingHint'),
        visible: () => ctx.modules.isInstalled('shopping'),
      },
    ]);

    ctx.registerScreens({ home: HomeScreen, med: MedicineScreen, edit: EditMedicineScreen, scan: ScanScreen }, 'home');

    ctx.contributeNow((now) => buildNow(ctx, api, now));
    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeQuickAdd({
      id: 'medicine',
      label: ctx.t('quick.label'),
      icon: 'medkit-outline',
      placeholder: ctx.t('quick.placeholder'),
      // Una medicina ha bisogno di dosi e scorta: dal nome si prosegue nella scheda completa.
      form: (text) => ctx.nav.open('edit', text ? { name: text } : undefined),
    });
    ctx.contributeRelated((text) =>
      /farmaci|medicin|pastigli|compress|pharmacy|\bpills?\b/i.test(text)
        ? [{ label: ctx.t('related.open'), icon: 'medkit-outline', run: () => ctx.nav.open('home') }]
        : [],
    );
    ctx.contributeCalendar((from, to) => buildCalendar(ctx, api, from, to));
    ctx.contributeTips((now) => buildTips(ctx, api, now));

    ctx.contributeLevels((now) =>
      api.meds
        .all()
        .filter((m) => !m.paused)
        .map((med) => {
          const f = api.forecast(med, now.getTime());
          const full = med.packageSize ?? Math.max(med.stock, f.stock, 1);
          return {
            order: f.daysLeft ?? (f.status === 'ok' ? 9999 : 0),
            item: {
              id: med.id,
              label: med.name,
              value: f.daysLeft !== undefined ? ctx.t('status.days', { count: Math.floor(f.daysLeft) }) : api.amount(f.stock, med.unit),
              fraction: Math.max(0, Math.min(1, f.stock / full)),
              tone: api.tone(f.status),
            },
          };
        })
        .sort((a, b) => a.order - b.order)
        .map((x) => x.item),
    );

    ctx.contributeSuggestions(() => {
      if (!api.meds.all().length || api.shopping() || api.tasks()) return [];
      return [
        { moduleId: 'shopping', reason: ctx.t('suggest.shopping') },
        { moduleId: 'tasks', reason: ctx.t('suggest.tasks') },
      ];
    });

    ctx.contributeScanner({
      id: 'pills',
      title: ctx.t('scan.handler'),
      match(scan) {
        const parsed = parseScan(scan);
        if (!parsed) return 0;
        if (parsed.aic) return 90;
        if (api.findByCode(parsed)) return 80;
        // DataMatrix con scadenza o lotto: quasi certamente un farmaco. Un EAN qualsiasi può essere un integratore.
        return parsed.expiry || parsed.lot ? 60 : 15;
      },
      handle(scan) {
        api.lastScan = scan;
        const parsed = parseScan(scan);
        // Un codice mai visto va cercato in rete: meglio mostrarne l'attesa nella schermata di conferma.
        const known = parsed && (parsed.aic || api.findByCode(parsed));
        if (ctx.settings.get<boolean>('confirmAfterScan') || !known) {
          ctx.nav.open('scan');
          return;
        }
        // Senza conferma: la confezione intera va subito in scorta.
        void resolveScan(api, scan).then((res) => {
          if (!res) return;
          const units = defaultUnits(res);
          if (res.existing) addToExisting(api, res, res.existing, units);
          else if (res.pkg || res.product) {
            const med = createFromScan(api, res, units);
            ctx.toast(ctx.t('scan.addedNew', { name: med.name, amount: api.amount(units, med.unit) }), {
              label: ctx.t('scan.setup'),
              run: () => ctx.nav.open('edit', { id: med.id }),
            });
          } else ctx.nav.open('scan');
        });
      },
    });

    ctx.notifications.defineCategory('intake', [
      { id: 'taken', label: ctx.t('dose.take') },
      { id: 'skip', label: ctx.t('dose.skip') },
    ]);
    ctx.notifications.onResponse(({ actionId, data }) => {
      if (data.kind !== 'intake' || !actionId) return;
      const at = latestSlot(String(data.time), Date.now());
      for (const slot of api.dosesBetween(at - 1, at)) {
        if (slot.med.remindIntake && !slot.log) api.log(slot, actionId === 'taken' ? 'taken' : 'skipped', { silent: true });
      }
    });

    // Impegno "Compra …" segnato come fatto → la confezione entra in scorta.
    ctx.events.on('tasks.completed', (payload) => {
      const external = (payload as { external?: { source: string; key: string } } | undefined)?.external;
      if (external?.source !== 'pills' || !external.key.startsWith('restock:')) return;
      const med = api.meds.get(external.key.slice('restock:'.length));
      if (med && api.forecast(med).status !== 'ok') bought(ctx, api, med);
    });

    // Comprata durante la spesa (era nella lista sotto Farmacia) → la confezione entra in scorta.
    ctx.events.on('shopping.bought', (payload) => {
      const items = (payload as { items?: { external?: { source: string; key: string } }[] } | undefined)?.items ?? [];
      for (const { external } of items) {
        if (external?.source !== 'pills' || !external.key.startsWith('restock:')) continue;
        const med = api.meds.get(external.key.slice('restock:'.length));
        if (med && api.forecast(med).status !== 'ok') bought(ctx, api, med, true);
      }
    });

    let shortagesAt = 0;
    const checkShortages = () => {
      if (Date.now() - shortagesAt < 12 * HOUR) return;
      shortagesAt = Date.now();
      void refreshShortages(api);
    };
    ctx.events.on('core.tick', checkShortages);
    ctx.events.on('pills.linked', () => {
      shortagesAt = 0;
      checkShortages();
    });
    checkShortages();

    ctx.onRefresh(() => {
      ctx.notifications.sync(buildNotifications(ctx, api));
      syncRestock(ctx, api);
    });
  },
};
