import {
  atTime,
  DAY_MS,
  timeOf,
  todayKey,
  type Doc,
  type ModuleContext,
  type ModuleDefinition,
  type ModuleSummary,
  type NotificationSpec,
  type NowItem,
  type Tip,
} from '@vibeplanner/core';

import { habitsApi, type HabitsApi } from './api';
import { translations } from './i18n';
import { parseQuickAdd } from './logic/quickAdd';
import { lastDays, rate, streak } from './logic/streak';
import { ALL_DAYS, sameDays, type Habit } from './logic/types';
import { EditHabitScreen } from './screens/EditHabit';
import { HomeScreen } from './screens/Home';

/** Da quest'ora ciò che manca per oggi inizia a farsi notare. */
const EVENING_HOUR = 18;

/** Due parole sullo stato: quante di oggi sono fatte. La sera, quelle che mancano diventano un avviso. */
function buildSummary(ctx: ModuleContext, api: HabitsApi, now: Date): ModuleSummary {
  if (!api.active().length) return { text: ctx.t('summary.none') };
  const today = api.on(todayKey(now));
  if (!today.length) return { text: ctx.t('summary.nothingToday') };
  const done = today.filter((h) => h.done).length;
  const left = today.length - done;
  if (!left) return { text: ctx.t('summary.allDone'), tone: 'success' };
  const text = ctx.t('summary.progress', { done, total: today.length });
  return now.getHours() >= EVENING_HOUR ? { text, tone: 'warning', badge: left } : { text };
}

/** Le abitudini di oggi ancora da fare: salgono la sera e quando è passata l'ora del loro promemoria. */
function buildNow(ctx: ModuleContext, api: HabitsApi, now: Date): NowItem[] {
  const today = todayKey(now);
  const time = timeOf(now);
  const evening = now.getHours() >= EVENING_HOUR;
  return api
    .on(today)
    .filter((h) => !h.done)
    .map(({ habit }) => ({
      habit,
      run: streak(habit, api.doneDays(habit.id), today),
      score: habit.reminder && habit.reminder <= time ? 62 : evening ? 55 : 30,
    }))
    .sort((a, b) => b.score - a.score || b.run - a.run)
    .slice(0, 4)
    .map(({ habit, run, score }) => ({
      id: habit.id,
      title: habit.title,
      reason: run >= 2 ? ctx.t('now.streak', { count: run }) : habit.reminder ? ctx.t('now.reminder', { time: habit.reminder }) : undefined,
      score,
      icon: habit.icon ?? 'repeat-outline',
      primary: { label: ctx.t('actions.done'), icon: 'checkmark', run: () => api.complete(habit.id) },
      onPress: () => ctx.nav.open('home'),
    }));
}

function buildNotifications(ctx: ModuleContext, api: HabitsApi): NotificationSpec[] {
  const now = Date.now();
  const today = todayKey(now);
  const specs: NotificationSpec[] = [];

  // Promemoria di ogni abitudine: avvisi ripetuti dal sistema, così continuano anche se l'app non viene aperta.
  for (const habit of api.active()) {
    if (!habit.reminder) continue;
    const [hour, minute] = habit.reminder.split(':').map(Number);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) continue;
    const base = {
      title: ctx.t('notif.reminderTitle', { title: habit.title }),
      category: 'habit',
      data: { habitId: habit.id },
      route: { screen: 'home' },
      priority: 3,
    };
    if (sameDays(habit.days, ALL_DAYS)) {
      specs.push({ ...base, id: `rem:${habit.id}`, trigger: { type: 'daily', hour, minute } });
    } else {
      // Per le notifiche la settimana inizia da 1 = domenica.
      for (const day of habit.days) specs.push({ ...base, id: `rem:${habit.id}:${day}`, trigger: { type: 'weekly', weekday: day + 1, hour, minute } });
    }
  }

  // La spinta della sera vale solo per oggi: sparisce da sola appena tutto è spuntato.
  if (ctx.settings.get<boolean>('eveningNudge')) {
    const at = atTime(today, ctx.settings.get<string>('eveningTime'));
    const left = api.on(today).filter((h) => !h.done);
    if (at > now && left.length) {
      specs.push({
        id: `evening:${today}`,
        title: ctx.t('notif.eveningTitle', { count: left.length }),
        body: left.map((h) => h.habit.title).join(' · '),
        trigger: { type: 'date', at },
        route: { screen: 'home' },
        priority: 2,
      });
    }
  }
  return specs.slice(0, 40);
}

function buildTips(ctx: ModuleContext, api: HabitsApi, nowDate: Date): Tip[] {
  const now = nowDate.getTime();
  const today = todayKey(nowDate);
  const habits = api.active();
  const tips: Tip[] = [];
  const tip = (key: string, habit: Doc<Habit>, action?: Tip['action']): Tip => ({
    id: `${key}:${habit.id}`,
    title: ctx.t(`tips.${key}.title`),
    body: ctx.t(`tips.${key}.body`, { title: habit.title }),
    source: ctx.t(`tips.${key}.source`),
    action,
  });

  // Ieri è saltata, ma l'abitudine c'è: meglio dirlo subito, prima che un giorno diventi "ormai ho smesso".
  const missed = habits.find((h) => api.doneDays(h.id).size >= 3 && lastDays(h, api.doneDays(h.id), today, 2)[0] === 'missed');
  if (missed) tips.push(tip('missedOne', missed));

  // Senza orario e fatta meno di una volta su due (dopo almeno una settimana, per avere qualcosa da misurare).
  const loose = habits.find((h) => !h.reminder && now - h.createdAt >= 7 * DAY_MS && (rate(h, api.doneDays(h.id), today) ?? 1) < 0.5);
  if (loose) {
    tips.push(tip('anchor', loose, { label: ctx.t('tips.anchor.action'), icon: 'time-outline', run: () => ctx.nav.open('edit', { id: loose.id }) }));
  }

  const young = habits.find((h) => now - h.createdAt < 14 * DAY_MS);
  if (young) tips.push(tip('takesTime', young));

  return tips.slice(0, 2);
}

export const habitsModule: ModuleDefinition = {
  manifest: {
    id: 'habits',
    version: '0.1.0',
    icon: 'repeat-outline',
    color: '#7C4DFF',
  },
  translations,

  setup(ctx) {
    const api = habitsApi(ctx);

    ctx.settings.define([
      { key: 'eveningNudge', type: 'boolean', default: true, label: ctx.t('settings.eveningNudge'), description: ctx.t('settings.eveningNudgeHint') },
      { key: 'eveningTime', type: 'time', default: '20:30', label: ctx.t('settings.eveningTime') },
    ]);

    ctx.registerScreens({ home: HomeScreen, edit: EditHabitScreen }, 'home');

    ctx.contributeSummary((now) => buildSummary(ctx, api, now));
    ctx.contributeNow((now) => buildNow(ctx, api, now));
    ctx.contributeQuickAdd({
      id: 'habit',
      label: ctx.t('quick.label'),
      icon: 'repeat-outline',
      placeholder: ctx.t('list.quickAdd'),
      add: (text) => void api.add(parseQuickAdd(text)),
      // Nella scheda arriva già ciò che è stato capito dal testo: titolo, giorni e orario.
      form: (text) => {
        if (!text) return ctx.nav.open('edit');
        const { title, days, reminder } = parseQuickAdd(text);
        ctx.nav.open('edit', { title, days: days.join(''), reminder });
      },
    });
    ctx.contributeTips((now) => buildTips(ctx, api, now));

    ctx.notifications.defineCategory('habit', [{ id: 'done', label: ctx.t('notif.done') }]);
    ctx.notifications.onResponse(({ actionId, data }) => {
      const id = data.habitId as string | undefined;
      if (id && actionId === 'done') api.check(id);
    });
    ctx.onRefresh(() => ctx.notifications.sync(buildNotifications(ctx, api)));
  },
};
