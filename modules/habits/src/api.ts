import { todayKey, type Collection, type DateKey, type Doc, type ModuleContext } from '@vibeplanner/core';

import { isScheduled } from './logic/streak';
import { ALL_DAYS, sameDays, WEEK_ORDER, WEEKEND, WORKDAYS, type Check, type Habit } from './logic/types';

export interface HabitsApi {
  habits: Collection<Habit>;
  checks: Collection<Check>;
  /** Le abitudini in uso (non in pausa). */
  active(): Doc<Habit>[];
  /** I giorni in cui l'abitudine è stata fatta. */
  doneDays(habitId: string): ReadonlySet<DateKey>;
  /** Le abitudini previste quel giorno, con la loro spunta. */
  on(day: DateKey): { habit: Doc<Habit>; done: boolean }[];
  add(habit: Partial<Habit> & { title: string }): Doc<Habit>;
  check(habitId: string, day?: DateKey): void;
  uncheck(habitId: string, day?: DateKey): void;
  toggle(habitId: string, day?: DateKey): void;
  /** Spunta oggi da fuori dall'elenco (schermata Oggi) e offre di annullare. */
  complete(habitId: string): void;
  /** Elimina l'abitudine con le sue spunte e offre di annullare. */
  remove(id: string): void;
  /** "Ogni giorno", "Lun–Ven", "Weekend" oppure "lun · mer · ven". */
  daysLabel(days: number[]): string;
  /** Giorni e promemoria in una riga: "Lun–Ven · 18:00". */
  whenLabel(habit: Habit): string;
}

const apis = new WeakMap<ModuleContext, HabitsApi>();

export function habitsApi(ctx: ModuleContext): HabitsApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

const checkId = (habitId: string, day: DateKey) => `${habitId}:${day}`;

function create(ctx: ModuleContext): HabitsApi {
  const habits = ctx.collection<Habit>('habits');
  const checks = ctx.collection<Check>('checks');

  // Le spunte divise per abitudine. L'elenco delle spunte cambia solo quando cambiano i dati: l'indice si rifà solo allora.
  let indexed: Doc<Check>[] | undefined;
  let index = new Map<string, Set<DateKey>>();
  const none: ReadonlySet<DateKey> = new Set();
  const doneDays = (habitId: string): ReadonlySet<DateKey> => {
    const all = checks.all();
    if (all !== indexed) {
      indexed = all;
      index = new Map();
      for (const check of all) {
        let days = index.get(check.habitId);
        if (!days) index.set(check.habitId, (days = new Set()));
        days.add(check.day);
      }
    }
    return index.get(habitId) ?? none;
  };

  const api: HabitsApi = {
    habits,
    checks,
    active: () => habits.all().filter((h) => !h.archived),
    doneDays,

    on(day) {
      return api
        .active()
        .filter((habit) => isScheduled(habit, day))
        .map((habit) => ({ habit, done: doneDays(habit.id).has(day) }));
    },

    add(habit) {
      return habits.insert({ ...habit, days: habit.days?.length ? habit.days : [...ALL_DAYS] });
    },

    check(habitId, day = todayKey()) {
      const id = checkId(habitId, day);
      if (habits.get(habitId) && !checks.get(id)) checks.put(id, { habitId, day });
    },

    uncheck(habitId, day = todayKey()) {
      checks.remove(checkId(habitId, day));
    },

    toggle(habitId, day = todayKey()) {
      if (checks.get(checkId(habitId, day))) api.uncheck(habitId, day);
      else api.check(habitId, day);
    },

    complete(habitId) {
      const habit = habits.get(habitId);
      const day = todayKey();
      if (!habit || checks.get(checkId(habitId, day))) return;
      api.check(habitId, day);
      ctx.toast(ctx.t('checked', { title: habit.title }), { label: ctx.t('actions.undo'), run: () => api.uncheck(habitId, day) });
    },

    remove(id) {
      const habit = habits.get(id);
      if (!habit) return;
      const mine = checks.all().filter((c) => c.habitId === id);
      mine.forEach((c) => checks.remove(c.id));
      habits.remove(id);
      ctx.toast(ctx.t('deleted', { title: habit.title }), {
        label: ctx.t('actions.undo'),
        run: () => {
          // Rinasce con la data di oggi: per le statistiche fa fede la prima spunta (vedi firstDay in logic/streak).
          habits.put(id, { title: habit.title, icon: habit.icon, days: habit.days, reminder: habit.reminder, archived: habit.archived });
          mine.forEach((c) => checks.put(c.id, { habitId: c.habitId, day: c.day }));
        },
      });
    },

    daysLabel(days) {
      if (sameDays(days, ALL_DAYS)) return ctx.t('days.every');
      if (sameDays(days, WORKDAYS)) return ctx.t('days.workdays');
      if (sameDays(days, WEEKEND)) return ctx.t('days.weekend');
      return WEEK_ORDER.filter((d) => days.includes(d))
        .map((d) => ctx.t(`days.short.${d}`))
        .join(' · ');
    },

    whenLabel(habit) {
      return [api.daysLabel(habit.days), habit.reminder].filter(Boolean).join(' · ');
    },
  };
  return api;
}
