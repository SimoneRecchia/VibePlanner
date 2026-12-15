import {
  addDaysKey,
  atTime,
  fromDateKey,
  isProductCode,
  type CalendarEvent,
  type Doc,
  type ModuleContext,
  type ModuleDefinition,
  type ModuleSummary,
  type NotificationSpec,
  type NowItem,
} from '@vibeplanner/core';

import { pantryApi, type PantryApi, type PantryService } from './api';
import { expiryText } from './format';
import { translations } from './i18n';
import { expiryOf } from './logic/stock';
import type { Product } from './logic/types';
import { EditProductScreen } from './screens/EditProduct';
import { HomeScreen } from './screens/Home';
import { ImportScreen } from './screens/Import';
import { ScanScreen } from './screens/Scan';

export type { PantryService };

/** Prodotti in casa con la scadenza passata o vicina, dal più urgente. */
function expiring(api: PantryApi, now: number) {
  return api.products
    .all()
    .map((product) => ({ product, ...expiryOf(product, now, api.warnDays()) }))
    .filter((x) => x.status === 'expired' || x.status === 'today' || x.status === 'soon')
    .sort((a, b) => a.days - b.days);
}

function buildSummary(ctx: ModuleContext, api: PantryApi, now: Date): ModuleSummary {
  const inHouse = api.products.all().filter((p) => p.qty > 0).length;
  const soon = expiring(api, now.getTime());
  if (soon.length) return { text: ctx.t('summary.expiring', { count: soon.length }), tone: soon[0].days < 0 ? 'danger' : 'warning', badge: soon.length };
  return { text: inHouse ? ctx.t('summary.count', { count: inHouse }) : ctx.t('summary.empty') };
}

function buildNow(ctx: ModuleContext, api: PantryApi, nowDate: Date): NowItem[] {
  const now = nowDate.getTime();
  return expiring(api, now)
    .slice(0, 6)
    .map(({ product, status }) => ({
      id: `exp:${product.id}`,
      title: product.name,
      reason: expiryText(ctx, product, now),
      score: status === 'expired' ? 76 : status === 'today' ? 70 : 42,
      tone: status === 'expired' ? 'danger' : 'warning',
      icon: 'hourglass-outline',
      // Consumato o buttato: in entrambi i casi non c'è più.
      primary: { label: ctx.t('actions.finished'), icon: 'checkmark', run: () => api.change(product.id, -product.qty) },
      onPress: () => ctx.nav.open('edit', { id: product.id }),
    }));
}

function buildCalendar(ctx: ModuleContext, api: PantryApi, from: Date, to: Date): CalendarEvent[] {
  const now = Date.now();
  const events: CalendarEvent[] = [];
  for (const product of api.products.all()) {
    if (!product.expiry || product.qty <= 0) continue;
    const at = fromDateKey(product.expiry).getTime();
    if (at < from.getTime() || at > to.getTime()) continue;
    events.push({
      id: `exp:${product.id}`,
      title: ctx.t('calendar.expiry', { name: product.name }),
      at,
      allDay: true,
      icon: 'hourglass-outline',
      tone: expiryOf(product, now, 0).status === 'expired' ? 'danger' : 'warning',
      onPress: () => ctx.nav.open('edit', { id: product.id }),
    });
  }
  return events;
}

/** Un avviso per giorno, con dentro tutti i prodotti: qualche giorno prima e il giorno stesso. */
function buildNotifications(ctx: ModuleContext, api: PantryApi): NotificationSpec[] {
  const now = Date.now();
  const time = ctx.settings.get<string>('notifyTime');
  const warn = api.warnDays();
  const byDay = new Map<string, Doc<Product>[]>();
  for (const product of api.products.all()) {
    if (product.expiry && product.qty > 0) byDay.set(product.expiry, [...(byDay.get(product.expiry) ?? []), product]);
  }
  const specs: NotificationSpec[] = [];
  const names = (list: Doc<Product>[]) =>
    list
      .slice(0, 5)
      .map((p) => p.name)
      .join(', ') + (list.length > 5 ? '…' : '');
  for (const [day, list] of byDay) {
    const before = atTime(addDaysKey(day, -warn), time);
    if (before > now) specs.push({ id: `soon:${day}`, title: ctx.t('notif.soon', { count: warn }), body: names(list), trigger: { type: 'date', at: before }, route: { screen: 'home' }, priority: 2 });
    const onDay = atTime(day, time);
    if (onDay > now) specs.push({ id: `today:${day}`, title: ctx.t('notif.today'), body: names(list), trigger: { type: 'date', at: onDay }, route: { screen: 'home' }, priority: 3 });
  }
  return specs.sort((a, b) => (a.trigger.type === 'date' && b.trigger.type === 'date' ? a.trigger.at - b.trigger.at : 0)).slice(0, 30);
}

export const pantryModule: ModuleDefinition = {
  manifest: {
    id: 'pantry',
    version: '0.1.0',
    icon: 'nutrition-outline',
    color: '#5E9E2E',
    integrates: ['shopping'],
  },
  translations,

  setup(ctx) {
    const api = pantryApi(ctx);

    ctx.settings.define([
      { key: 'confirmAfterScan', type: 'boolean', default: true, label: ctx.t('settings.confirmAfterScan'), description: ctx.t('settings.confirmAfterScanHint') },
      { key: 'warnDays', type: 'number', default: 3, min: 1, max: 14, step: 1, unit: ctx.t('settings.warnDaysUnit'), label: ctx.t('settings.warnDays') },
      { key: 'notifyTime', type: 'time', default: '09:00', label: ctx.t('settings.notifyTime') },
      {
        key: 'autoShopping',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.autoShopping'),
        description: ctx.t('settings.autoShoppingHint'),
        visible: () => ctx.modules.isInstalled('shopping'),
      },
    ]);

    ctx.registerScreens({ home: HomeScreen, edit: EditProductScreen, scan: ScanScreen, import: ImportScreen }, 'home');

    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeNow((now) => buildNow(ctx, api, now));
    ctx.contributeCalendar((from, to) => buildCalendar(ctx, api, from, to));
    ctx.contributeQuickAdd({
      id: 'product',
      label: ctx.t('quick.label'),
      icon: 'nutrition-outline',
      placeholder: ctx.t('home.quickAdd'),
      add: (text) => void api.addText(text),
    });
    ctx.contributeRelated((text) =>
      /dispensa|\bfrigo|freezer|\bpantry\b|fridge/i.test(text) ? [{ label: ctx.t('related.open'), icon: 'nutrition-outline', run: () => ctx.nav.open('home') }] : [],
    );
    ctx.contributeSuggestions(() =>
      api.products.all().length && !ctx.modules.isInstalled('shopping') ? [{ moduleId: 'shopping', reason: ctx.t('suggest.shopping') }] : [],
    );

    // Un codice a barre qualsiasi è con ogni probabilità un prodotto da mettere in dispensa.
    ctx.contributeScanner({
      id: 'pantry',
      title: ctx.t('scan.handler'),
      match(scan) {
        const code = scan.data.trim();
        if (!isProductCode(code)) return 0;
        return api.products.all().some((p) => p.barcode === code) ? 70 : 20;
      },
      handle(scan) {
        const code = scan.data.trim();
        const known = api.products.all().find((p) => p.barcode === code);
        if (ctx.settings.get<boolean>('confirmAfterScan')) {
          ctx.nav.open('scan', { code });
          return;
        }
        // Senza conferma: una confezione in più, subito.
        if (known) {
          const doc = api.load({ name: known.name, barcode: code, qty: 1 });
          ctx.toast(ctx.t('scan.plusOne', { name: doc.name, count: doc.qty }), { label: ctx.t('undo'), run: () => api.change(doc.id, -1) });
          return;
        }
        void ctx.products.lookup(code).then((product) => {
          if (!product) {
            ctx.nav.open('scan', { code });
            return;
          }
          const doc = api.load({ name: product.name, brand: product.brand, barcode: code, qty: 1 });
          ctx.toast(ctx.t('scan.added', { name: doc.name }), { label: ctx.t('scan.details'), run: () => ctx.nav.open('edit', { id: doc.id }) });
        });
      },
    });

    const service: PantryService = { openImport: api.openImport, addProducts: api.addProducts, has: api.has };
    ctx.services.provide('pantry', service);

    ctx.onRefresh(() => ctx.notifications.sync(buildNotifications(ctx, api)));
  },
};
