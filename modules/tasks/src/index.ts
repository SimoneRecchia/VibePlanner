import {
  addDaysKey,
  atTime,
  DAY_MS,
  formatDay,
  fromDateKey,
  todayKey,
  toDateKey,
  type CalendarEvent,
  type ModuleContext,
  type ModuleDefinition,
  type ModuleSummary,
  type NotificationSpec,
  type Tip,
} from '@vibeplanner/core';

import { tasksApi, type TasksApi, type TasksService } from './api';
import { translations } from './i18n';
import { buildSections } from './list';
import { parseQuickAdd } from './logic/quickAdd';
import { deadline, findOverload, progress, scoreTask } from './logic/score';
import { EditTaskScreen } from './screens/EditTask';
import { GuideScreen } from './screens/Guide';
import { HomeScreen } from './screens/Home';

export type { TasksService };

/** Parole che fanno pensare a un altro modulo: se esiste e non è installato, lo proponiamo. */
const MODULE_HINTS: { moduleId: string; pattern: RegExp }[] = [
  { moduleId: 'pills', pattern: /farmac|medicin|pastigli|compress|ricetta medica|pharmacy|medicine|pills?\b/i },
  { moduleId: 'shopping', pattern: /\bspesa\b|supermercato|grocer/i },
  { moduleId: 'pantry', pattern: /dispensa|pantry/i },
];

function buildCalendar(ctx: ModuleContext, api: TasksApi, from: Date, to: Date): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const now = Date.now();
  const inRange = (ts: number) => ts >= from.getTime() && ts <= to.getTime();
  for (const task of api.col.all()) {
    const open = () => ctx.nav.open('edit', { id: task.id });
    if (task.due) {
      const at = atTime(task.due, task.dueTime ?? '00:00');
      if (inRange(at)) {
        events.push({
          id: `due:${task.id}`,
          title: task.title,
          subtitle: `${ctx.t('calendar.due')} · ${ctx.t(`duration.${task.duration}`)}`,
          at,
          allDay: !task.dueTime,
          icon: 'flag-outline',
          done: task.done,
          tone: !task.done && (deadline(task) ?? 0) < now ? 'danger' : 'normal',
          onPress: open,
        });
      }
    }
    if (task.done) continue;
    if (task.planned && inRange(task.planned)) {
      events.push({ id: `plan:${task.id}`, title: task.title, subtitle: ctx.t('calendar.planned'), at: task.planned, icon: 'time-outline', onPress: open });
    }
    const { latestStart } = scoreTask(task, now, api.focusMin());
    if (latestStart && task.due && latestStart < task.due && latestStart >= toDateKey(now) && (!task.start || latestStart >= task.start)) {
      const at = fromDateKey(latestStart).getTime();
      if (inRange(at)) {
        events.push({
          id: `start:${task.id}`,
          title: ctx.t('calendar.start', { title: task.title }),
          at,
          allDay: true,
          icon: 'play-outline',
          marker: false,
          onPress: open,
        });
      }
    }
  }
  return events;
}

/** Due parole sullo stato degli impegni: prima i ritardi, poi quelli di oggi. */
function buildSummary(ctx: ModuleContext, api: TasksApi, now: Date): ModuleSummary {
  const count = (id: string, sections = buildSections(ctx, api, now)) => sections.find((s) => s.id === id)?.items.length ?? 0;
  const overdue = count('overdue');
  if (overdue) return { text: ctx.t('summary.overdue', { count: overdue }), tone: 'danger', badge: overdue };
  const today = count('today');
  if (today) return { text: ctx.t('summary.today', { count: today }), tone: 'warning', badge: today };
  const open = api.col.all().filter((t) => !t.done).length;
  return open ? { text: ctx.t('summary.open', { count: open }) } : { text: ctx.t('summary.none'), tone: 'success' };
}

function buildNotifications(ctx: ModuleContext, api: TasksApi): NotificationSpec[] {
  const now = Date.now();
  const today = todayKey(now);
  const morning = ctx.settings.get<string>('morningTime');
  const specs: NotificationSpec[] = [];
  const open = api.col.all().filter((t) => !t.done);

  for (const task of open) {
    const route = { screen: 'edit', params: { id: task.id } };
    const data = { taskId: task.id };
    if (task.planned && task.planned > now) {
      specs.push({
        id: `plan:${task.id}`,
        title: ctx.t('notif.plannedTitle', { title: task.title }),
        body: ctx.t('notif.plannedBody'),
        trigger: { type: 'date', at: task.planned },
        route,
        data,
        category: 'task',
        priority: 5,
        timeSensitive: true,
      });
    }
    if (!ctx.settings.get<boolean>('reminders') || !task.due) continue;
    const dl = deadline(task)!;
    if (task.dueTime && dl - 3_600_000 > now) {
      specs.push({
        id: `soon:${task.id}`,
        title: ctx.t('notif.dueSoonTitle'),
        body: task.title,
        trigger: { type: 'date', at: dl - 3_600_000 },
        route,
        data,
        category: 'task',
        priority: 4,
      });
    }
    const dueMorning = atTime(task.due, morning);
    if (dueMorning > now) {
      specs.push({ id: `due:${task.id}`, title: ctx.t('notif.dueTitle'), body: task.title, trigger: { type: 'date', at: dueMorning }, route, data, category: 'task', priority: 3 });
    }
    const { latestStart } = scoreTask(task, now, api.focusMin());
    if (latestStart && latestStart < task.due && latestStart >= today) {
      const at = atTime(latestStart, morning);
      if (at > now) {
        specs.push({
          id: `start:${task.id}`,
          title: ctx.t('notif.startTitle'),
          body: ctx.t('notif.startBody', {
            title: task.title,
            day: formatDay(fromDateKey(task.due), ctx.lang(), at).toLowerCase(),
            effort: api.effortLabel(task),
          }),
          trigger: { type: 'date', at },
          route,
          data,
          category: 'task',
          priority: 4,
        });
      }
    }
  }

  if (ctx.settings.get<boolean>('dailyPlan')) {
    for (let d = 0; d < 3; d++) {
      const day = addDaysKey(today, d);
      const at = atTime(day, morning);
      if (at <= now) continue;
      const ranked = api.rank(at);
      if (!ranked.length) continue;
      const top = ranked.slice(0, 3).map((s) => s.task.title);
      const more = ranked.length > 3 ? ctx.t('notif.planMore', { count: ranked.length - 3 }) : '';
      specs.push({ id: `daily:${day}`, title: ctx.t('notif.planTitle'), body: top.join(' · ') + more, trigger: { type: 'date', at }, priority: 2 });
    }
  }
  return specs.sort((a, b) => (a.trigger.type === 'date' && b.trigger.type === 'date' ? a.trigger.at - b.trigger.at : 0)).slice(0, 40);
}

function buildTips(ctx: ModuleContext, api: TasksApi, nowDate: Date): Tip[] {
  const now = nowDate.getTime();
  const lang = ctx.lang();
  const all = api.col.all();
  const open = all.filter((t) => !t.done);
  if (!open.length) return [];
  const ranked = api.rank(now);
  const tips: Tip[] = [];
  const tip = (key: string, params?: Record<string, string | number>, action?: Tip['action']): Tip => {
    const source = ctx.t(`tips.${key}.source`);
    return {
      id: key,
      title: ctx.t(`tips.${key}.title`, params),
      body: ctx.t(`tips.${key}.body`, params),
      source: source.startsWith('tips.') ? undefined : source,
      action,
    };
  };
  const edit = (id: string, label: string) => ({ label, icon: 'create-outline' as const, run: () => ctx.nav.open('edit', { id }) });

  const overload = findOverload(all, now, api.focusMin());
  if (overload) {
    tips.push(tip('overload', { day: formatDay(fromDateKey(overload.by), lang, now).toLowerCase(), hours: Math.round(overload.minutes / 60) }));
  }
  const overdue = open.filter((t) => (deadline(t) ?? Infinity) < now);
  if (overdue.length >= 3) tips.push(tip('overdue', { count: overdue.length }));

  const big = ranked.find((s) => (s.task.duration === 'l' || s.task.duration === 'xl') && !s.task.steps?.length);
  if (big) tips.push(tip('breakDown', { title: big.task.title }, edit(big.task.id, ctx.t('tips.breakDown.action'))));

  const unplanned = ranked.find((s) => s.daysLeft !== undefined && s.daysLeft >= 0 && s.daysLeft <= 3 && !s.task.planned && s.task.duration !== 'xs');
  if (unplanned) tips.push(tip('planWhen', { title: unplanned.task.title }, edit(unplanned.task.id, ctx.t('tips.planWhen.action'))));

  const important = open.find((t) => t.priority === 3 && !t.due && !t.planned);
  if (important && ranked[0] && ranked[0].task.priority < 3) tips.push(tip('urgentVsImportant', { title: important.title }, edit(important.id, ctx.t('tips.planWhen.action'))));

  const stale = open.filter((t) => !t.due && now - t.createdAt > 14 * DAY_MS);
  if (stale.length >= 3) tips.push(tip('setDeadline', { count: stale.length }));

  const quick = open.filter((t) => t.duration === 'xs');
  if (quick.length >= 2) tips.push(tip('twoMinutes', { count: quick.length }));

  const doneToday = all.filter((t) => t.done && t.doneAt && toDateKey(t.doneAt) === toDateKey(now)).length;
  if (doneToday >= 2) tips.push(tip('progress', { count: doneToday }));

  // Se la situazione non suggerisce nulla di specifico, un consiglio generale a rotazione.
  if (!tips.length) tips.push(tip(nowDate.getDate() % 2 ? 'justStart' : 'writeDown'));
  return tips.slice(0, 3);
}

export const tasksModule: ModuleDefinition = {
  manifest: {
    id: 'tasks',
    version: '0.1.0',
    icon: 'checkbox-outline',
    color: '#E5622B',
    integrates: ['pills', 'shopping'],
  },
  translations,

  setup(ctx) {
    const api = tasksApi(ctx);

    ctx.settings.define([
      { key: 'dailyPlan', type: 'boolean', default: true, label: ctx.t('settings.dailyPlan'), description: ctx.t('settings.dailyPlanHint') },
      { key: 'reminders', type: 'boolean', default: true, label: ctx.t('settings.reminders'), description: ctx.t('settings.remindersHint') },
      { key: 'morningTime', type: 'time', default: '08:30', label: ctx.t('settings.morningTime') },
      {
        key: 'focusHours',
        type: 'select',
        default: '2',
        label: ctx.t('settings.focus'),
        description: ctx.t('settings.focusHint'),
        options: ['1', '2', '4', '8'].map((h) => ({ value: h, label: ctx.t('settings.focusOption', { count: h }) })),
      },
    ]);

    ctx.registerScreens({ home: HomeScreen, edit: EditTaskScreen, guide: GuideScreen }, 'home');

    ctx.contributeNow((now) =>
      api
        .rank(now.getTime())
        .slice(0, 15)
        .map((s) => ({
          id: s.task.id,
          title: s.task.title,
          reason: api.reasonText(s),
          score: s.score,
          tone: s.tone,
          icon: s.task.duration === 'xs' ? 'flash-outline' : s.task.external ? 'link-outline' : 'checkbox-outline',
          primary: { label: ctx.t('actions.done'), icon: 'checkmark', run: () => api.complete(s.task.id) },
          // Se un altro modulo ha qualcosa a che fare con questo impegno ("fare la spesa" → la lista), lo offriamo qui.
          secondary: [...ctx.related(s.task.title).slice(0, 1), { label: ctx.t('actions.snooze'), icon: 'time-outline', run: () => api.snooze(s.task.id) }],
          onPress: () => ctx.nav.open('edit', { id: s.task.id }),
        })),
    );

    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeQuickAdd({
      id: 'task',
      label: ctx.t('quick.label'),
      icon: 'checkbox-outline',
      placeholder: ctx.t('list.quickAdd'),
      add: (text) => void api.add(parseQuickAdd(text, Date.now())),
      form: (text) => ctx.nav.open('edit', text ? { title: text } : undefined),
    });

    ctx.contributeCalendar((from, to) => buildCalendar(ctx, api, from, to));
    ctx.contributeTips((now) => buildTips(ctx, api, now));

    ctx.contributeSuggestions(() => {
      const open = api.col.all().filter((t) => !t.done);
      return MODULE_HINTS.flatMap(({ moduleId, pattern }) => {
        const match = open.find((t) => pattern.test(t.title));
        if (!match) return [];
        const key = `suggest.${moduleId}`;
        const text = ctx.t(key, { title: match.title });
        return [{ moduleId, reason: text === key ? ctx.t('suggest.generic', { title: match.title }) : text }];
      });
    });

    const service: TasksService = {
      upsertExternal: api.upsertExternal,
      completeExternal: api.completeExternal,
      removeExternal: api.removeExternal,
    };
    ctx.services.provide('tasks', service);

    ctx.notifications.defineCategory('task', [
      { id: 'done', label: ctx.t('actions.done') },
      { id: 'snooze', label: ctx.t('actions.snooze') },
    ]);
    ctx.notifications.onResponse(({ actionId, data }) => {
      const id = data.taskId as string | undefined;
      if (!id) return;
      if (actionId === 'done') api.complete(id);
      if (actionId === 'snooze') api.snooze(id);
    });
    ctx.onRefresh(() => ctx.notifications.sync(buildNotifications(ctx, api)));
  },
};

// Esportati per i test.
export { progress };
