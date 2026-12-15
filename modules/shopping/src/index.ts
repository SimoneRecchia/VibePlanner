import {
  addDaysKey,
  atTime,
  daysBetween,
  formatDay,
  fromDateKey,
  todayKey,
  type CalendarEvent,
  type ModuleContext,
  type ModuleDefinition,
  type ModuleSummary,
  type NotificationSpec,
  type NowItem,
} from '@vibeplanner/core';

import { shoppingApi, type ShoppingApi, type ShoppingService } from './api';
import { translations } from './i18n';
import { advancePlan } from './logic/list';
import { HomeScreen } from './screens/Home';

export type { ShoppingService };

/** Con Impegni installato (e se l'utente vuole) "Fare la spesa" compare lì: qui sarebbe un doppione. */
function tripTasks(ctx: ModuleContext, api: ShoppingApi) {
  return ctx.settings.get<boolean>('createTask') ? api.tasks() : undefined;
}

/** Tiene allineato l'impegno "Fare la spesa" con la lista e con il giorno scelto. */
/** Il giorno per cui "Fare la spesa" è tra gli impegni, se lo è. */
function tripTaskDay(ctx: ModuleContext, api: ShoppingApi): string | undefined {
  const due = api.due();
  return api.tasks() && tripTasks(ctx, api) && due && api.open().length && due !== api.plan().doneFor ? due : undefined;
}

function syncTrip(ctx: ModuleContext, api: ShoppingApi) {
  const tasks = api.tasks();
  if (!tasks) return;
  const due = tripTaskDay(ctx, api);
  const count = api.open().length;
  if (!due) {
    tasks.removeExternal('shopping', 'trip');
    return;
  }
  const planned = api.plan().date === due;
  tasks.upsertExternal({
    source: 'shopping',
    key: 'trip',
    title: ctx.t('trip.taskTitle', { count }),
    due,
    // Il giorno scelto per la spesa è un appuntamento: prima di allora non è una cosa da fare adesso.
    start: planned ? due : undefined,
    dueTime: planned ? api.plan().time : undefined,
    priority: due <= todayKey() ? 3 : 2,
    duration: 's',
    notes: ctx.t('trip.taskNotes'),
  });
}

function buildSummary(ctx: ModuleContext, api: ShoppingApi, now: Date): ModuleSummary {
  const open = api.open().length;
  const cart = api.cart().length;
  if (!open) return cart ? { text: ctx.t('summary.cart', { count: cart }), tone: 'info' } : { text: ctx.t('summary.empty') };
  const due = api.due();
  const today = due !== undefined && due <= todayKey(now);
  return { text: ctx.t('summary.open', { count: open }), tone: today ? 'warning' : 'normal', badge: today ? open : undefined };
}

function buildNow(ctx: ModuleContext, api: ShoppingApi, nowDate: Date): NowItem[] {
  if (tripTasks(ctx, api)) return [];
  const now = nowDate.getTime();
  const today = todayKey(now);
  const open = api.open();
  const items: NowItem[] = [];
  const openList = () => ctx.nav.open('home');
  const plan = api.plan();
  if (plan.date && plan.date <= today && open.length) {
    items.push({
      id: 'trip',
      title: ctx.t('trip.nowTitle'),
      reason: ctx.t('trip.nowReason', { count: open.length }),
      score: plan.time && atTime(plan.date, plan.time) <= now ? 80 : 70,
      tone: 'info',
      icon: 'cart-outline',
      primary: { label: ctx.t('trip.open'), icon: 'list-outline', run: openList },
      onPress: openList,
    });
  }
  for (const item of open) {
    if (!item.due) continue;
    const days = daysBetween(now, fromDateKey(item.due));
    if (days > 1) continue;
    items.push({
      id: `due:${item.id}`,
      title: ctx.t('due.nowTitle', { name: item.name }),
      reason: days < 0 ? ctx.t('due.late') : ctx.t('due.by', { day: formatDay(fromDateKey(item.due), ctx.lang(), now).toLowerCase() }),
      score: days < 0 ? 88 : days === 0 ? 78 : 58,
      tone: days < 0 ? 'danger' : 'warning',
      icon: item.category === 'pharmacy' ? 'medkit-outline' : 'cart-outline',
      primary: { label: ctx.t('due.bought'), icon: 'checkmark', run: () => api.toggle(item.id) },
      onPress: openList,
    });
  }
  return items;
}

function buildCalendar(ctx: ModuleContext, api: ShoppingApi, from: Date, to: Date): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const inRange = (ts: number) => ts >= from.getTime() && ts <= to.getTime();
  const open = api.open();
  const onPress = () => ctx.nav.open('home');
  const plan = api.plan();
  const mirrored = tripTaskDay(ctx, api);
  if (plan.date) {
    // Una spesa settimanale si ripete sul calendario anche nelle settimane successive.
    for (let day = plan.date, i = 0; i < (plan.weekly ? 12 : 1); i++, day = addDaysKey(day, 7)) {
      const at = atTime(day, plan.time ?? '00:00');
      if (at > to.getTime()) break;
      if (!inRange(at)) continue;
      // Se quel giorno "Fare la spesa" è già tra gli impegni, sul calendario basta quello.
      if (day === mirrored) continue;
      events.push({
        id: `trip:${day}`,
        title: i === 0 && open.length ? ctx.t('trip.calendarCount', { count: open.length }) : ctx.t('trip.calendar'),
        at,
        allDay: !plan.time,
        icon: 'cart-outline',
        onPress,
      });
    }
  }
  for (const item of open) {
    // Le voci degli altri moduli hanno già il loro posto sul calendario (es. le medicine).
    if (!item.due || !(item.onCalendar ?? !item.external)) continue;
    const at = fromDateKey(item.due).getTime();
    if (inRange(at)) events.push({ id: `due:${item.id}`, title: ctx.t('due.calendar', { name: item.name }), at, allDay: true, icon: 'pricetag-outline', tone: 'warning', onPress });
  }
  return events;
}

function buildNotifications(ctx: ModuleContext, api: ShoppingApi): NotificationSpec[] {
  // Se "Fare la spesa" è tra gli impegni, gli avvisi arrivano già da lì.
  if (tripTasks(ctx, api)) return [];
  const now = Date.now();
  const open = api.open();
  if (!open.length) return [];
  const specs: NotificationSpec[] = [];
  const time = ctx.settings.get<string>('tripTime');
  const route = { screen: 'home' };
  const names = (list: { name: string }[]) =>
    list
      .slice(0, 6)
      .map((i) => i.name)
      .join(', ') + (list.length > 6 ? '…' : '');
  const plan = api.plan();
  if (plan.date) {
    const at = atTime(plan.date, plan.time ?? time);
    if (at > now) specs.push({ id: `trip:${plan.date}`, title: ctx.t('trip.notifTitle', { count: open.length }), body: names(open), trigger: { type: 'date', at }, route, priority: 3 });
  }
  const byDue = new Map<string, { name: string }[]>();
  for (const item of open) if (item.due) byDue.set(item.due, [...(byDue.get(item.due) ?? []), item]);
  for (const [day, list] of byDue) {
    const at = atTime(day, time);
    if (at > now) specs.push({ id: `due:${day}`, title: ctx.t('due.notifTitle'), body: names(list), trigger: { type: 'date', at }, route, priority: 4 });
  }
  return specs.slice(0, 20);
}

export const shoppingModule: ModuleDefinition = {
  manifest: {
    id: 'shopping',
    version: '0.1.0',
    icon: 'cart-outline',
    color: '#2B7DE5',
    integrates: ['pantry', 'tasks', 'pills'],
  },
  translations,

  setup(ctx) {
    const api = shoppingApi(ctx);

    ctx.settings.define([
      { key: 'tripTime', type: 'time', default: '09:00', label: ctx.t('settings.tripTime'), description: ctx.t('settings.tripTimeHint') },
      {
        key: 'askPantry',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.askPantry'),
        description: ctx.t('settings.askPantryHint'),
        visible: () => ctx.modules.isInstalled('pantry'),
      },
      {
        key: 'createTask',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.createTask'),
        description: ctx.t('settings.createTaskHint'),
        visible: () => ctx.modules.isInstalled('tasks'),
      },
    ]);

    ctx.registerScreens({ home: HomeScreen }, 'home');

    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeNow((now) => buildNow(ctx, api, now));
    ctx.contributeCalendar((from, to) => buildCalendar(ctx, api, from, to));
    ctx.contributeQuickAdd({
      id: 'item',
      label: ctx.t('quick.label'),
      icon: 'cart-outline',
      placeholder: ctx.t('home.quickAdd'),
      add: (text) => void api.addText(text),
    });

    // Un impegno "fare la spesa" scritto in Impegni porta dritto alla lista.
    ctx.contributeRelated((text) =>
      /\bspesa\b|supermercat|grocer|\bshopping\b/i.test(text)
        ? [{ label: ctx.t('related.open', { count: api.open().length }), icon: 'cart-outline', run: () => ctx.nav.open('home') }]
        : [],
    );

    ctx.contributeSuggestions(() =>
      api.history.all().length && !ctx.modules.isInstalled('pantry') ? [{ moduleId: 'pantry', reason: ctx.t('suggest.pantry') }] : [],
    );

    // Al supermercato: il codice letto spunta la voce o mette il prodotto nel carrello.
    ctx.contributeScanner({
      id: 'shopping',
      title: ctx.t('scan.handler'),
      match(scan) {
        const code = scan.data.trim();
        if (!/^\d{8,14}$/.test(code)) return 0;
        return api.open().some((i) => i.barcode === code) ? 85 : 10;
      },
      handle: (scan) => api.scanned(scan.data.trim()),
    });

    const service: ShoppingService = {
      upsertExternal: api.upsertExternal,
      removeExternal: api.removeExternal,
      hasExternal: api.hasExternal,
      add: api.add,
    };
    ctx.services.provide('shopping', service);

    // "Fare la spesa" spuntato dagli impegni: non lo ricreiamo per lo stesso giorno.
    ctx.events.on('tasks.completed', (payload) => {
      const external = (payload as { external?: { source: string; key: string } } | undefined)?.external;
      if (external?.source !== 'shopping') return;
      const due = api.due();
      api.setPlan({ ...advancePlan(api.plan(), todayKey()), doneFor: due });
      if (api.open().length) ctx.toast(ctx.t('trip.doneToast'), { label: ctx.t('trip.open'), run: () => ctx.nav.open('home') });
    });

    ctx.onRefresh(() => {
      ctx.notifications.sync(buildNotifications(ctx, api));
      syncTrip(ctx, api);
    });
  },
};
