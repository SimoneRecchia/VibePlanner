import {
  addDaysKey,
  atTime,
  fromDateKey,
  toDateKey,
  todayKey,
  type CalendarEvent,
  type ModuleContext,
  type ModuleDefinition,
  type NotificationSpec,
  type NowItem,
} from '@vibeplanner/core';

import { deadlinesApi, TASK_SOURCE, type DeadlinesApi } from './api';
import { translations } from './i18n';
import { buildSummary } from './list';
import { occurrencesBetween, status, urgency } from './logic/dates';
import { parseQuickAdd } from './logic/quickAdd';
import { presetOf } from './logic/types';
import { EditDeadlineScreen } from './screens/EditDeadline';
import { HomeScreen } from './screens/Home';

function buildNow(ctx: ModuleContext, api: DeadlinesApi, nowDate: Date): NowItem[] {
  // Se le scadenze vicine sono già tra gli impegni, qui sarebbero dei doppioni.
  if (api.tasksActive()) return [];
  const today = toDateKey(nowDate);
  const items: NowItem[] = [];
  for (const deadline of api.col.all()) {
    const score = urgency(deadline, today);
    if (score === undefined) continue;
    const { status: s, days } = status(deadline, today);
    items.push({
      id: deadline.id,
      title: deadline.title,
      reason:
        s === 'overdue'
          ? ctx.t('reasons.overdue', { count: -days })
          : s === 'due'
            ? ctx.t('reasons.today')
            : ctx.t('reasons.soon', { count: days }),
      score,
      tone: s === 'overdue' ? 'danger' : s === 'due' ? 'warning' : 'normal',
      icon: presetOf(deadline.kind).icon,
      primary: { label: ctx.t('actions.done'), icon: 'checkmark', run: () => api.complete(deadline.id) },
      onPress: () => ctx.nav.open('edit', { id: deadline.id }),
    });
  }
  return items;
}

function buildCalendar(ctx: ModuleContext, api: DeadlinesApi, from: Date, to: Date): CalendarEvent[] {
  const today = todayKey();
  const events: CalendarEvent[] = [];
  for (const deadline of api.col.all()) {
    const s = status(deadline, today).status;
    const details = [ctx.t(`kinds.${deadline.kind}`), deadline.amount ? api.amountLabel(deadline.amount) : undefined];
    for (const date of occurrencesBetween(deadline, toDateKey(from), toDateKey(to))) {
      // Solo la prossima scadenza può essere in ritardo o vicina: le ripetizioni dopo sono semplici date.
      const current = date === deadline.date;
      events.push({
        id: `${deadline.id}:${date}`,
        title: deadline.title,
        subtitle: details.filter(Boolean).join(' · '),
        at: fromDateKey(date).getTime(),
        allDay: true,
        icon: presetOf(deadline.kind).icon,
        done: !!deadline.done,
        tone: current && s === 'overdue' ? 'danger' : current && (s === 'due' || s === 'soon') ? 'warning' : 'normal',
        onPress: () => ctx.nav.open('edit', { id: deadline.id }),
      });
    }
  }
  return events;
}

/** Tre avvisi per scadenza: all'inizio del preavviso, il giorno prima e il giorno stesso. */
function buildNotifications(ctx: ModuleContext, api: DeadlinesApi): NotificationSpec[] {
  const now = Date.now();
  const time = ctx.settings.get<string>('notifyTime');
  const specs: NotificationSpec[] = [];
  for (const deadline of api.col.all()) {
    if (deadline.done) continue;
    const { id, title, notice } = deadline;
    const amount = deadline.amount ? api.amountLabel(deadline.amount) : undefined;
    const steps = [
      { before: 0, title: ctx.t('notif.today', { title }), priority: 4 },
      { before: 1, title: ctx.t('notif.tomorrow', { title }), priority: 3 },
    ];
    if (notice > 1) steps.push({ before: notice, title: ctx.t('notif.before', { count: notice, title }), priority: 3 });
    for (const step of steps) {
      if (step.before > notice) continue;
      const at = atTime(addDaysKey(deadline.date, -step.before), time);
      if (at <= now) continue;
      specs.push({
        id: `${id}:${step.before}`,
        title: step.title,
        // "Oggi" e "domani" sono già nel titolo: il giorno si scrive solo negli avvisi dati con più anticipo.
        body: [step.before > 1 ? api.dayText(deadline.date, at) : undefined, amount].filter(Boolean).join(' · ') || undefined,
        trigger: { type: 'date', at },
        route: { screen: 'edit', params: { id } },
        priority: step.priority,
      });
    }
  }
  const at = (spec: NotificationSpec) => (spec.trigger.type === 'date' ? spec.trigger.at : 0);
  return specs.sort((a, b) => at(a) - at(b)).slice(0, 40);
}

export const deadlinesModule: ModuleDefinition = {
  manifest: {
    id: 'deadlines',
    version: '0.1.0',
    icon: 'alarm-outline',
    color: '#D6336C',
    integrates: ['tasks'],
  },
  translations,

  setup(ctx) {
    const api = deadlinesApi(ctx);

    ctx.settings.define([
      { key: 'notifyTime', type: 'time', default: '09:00', label: ctx.t('settings.notifyTime') },
      {
        key: 'createTask',
        type: 'boolean',
        default: true,
        label: ctx.t('settings.createTask'),
        description: ctx.t('settings.createTaskHint'),
        visible: () => ctx.modules.isInstalled('tasks'),
      },
    ]);

    ctx.registerScreens({ home: HomeScreen, edit: EditDeadlineScreen }, 'home');

    ctx.contributeNow((now) => buildNow(ctx, api, now));
    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeQuickAdd({
      id: 'deadline',
      label: ctx.t('quick.label'),
      icon: 'alarm-outline',
      placeholder: ctx.t('list.quickAdd'),
      // Una scadenza ha bisogno di una data certa: dal testo si prosegue nella scheda, già compilata.
      form: (text) => {
        const parsed = text ? parseQuickAdd(text, Date.now()) : undefined;
        ctx.nav.open('edit', parsed ? { title: parsed.title, date: parsed.date, kind: parsed.kind } : undefined);
      },
    });
    ctx.contributeCalendar((from, to) => buildCalendar(ctx, api, from, to));

    ctx.contributeSuggestions(() =>
      api.col.all().length && !ctx.modules.isInstalled('tasks') ? [{ moduleId: 'tasks', reason: ctx.t('suggest.tasks') }] : [],
    );

    // Impegno creato da una scadenza segnato come fatto → è fatta anche la scadenza.
    ctx.events.on('tasks.completed', (payload) => {
      const external = (payload as { external?: { source: string; key: string } } | undefined)?.external;
      if (external?.source !== TASK_SOURCE) return;
      const cut = external.key.lastIndexOf(':');
      const deadline = api.col.get(external.key.slice(0, cut));
      // La chiave porta la data: un vecchio impegno spuntato di nuovo non sposta una scadenza già andata avanti.
      if (deadline && deadline.date === external.key.slice(cut + 1)) api.complete(deadline.id, { quiet: true });
    });

    ctx.onRefresh(() => {
      ctx.notifications.sync(buildNotifications(ctx, api));
      api.syncTasks();
    });
  },
};
