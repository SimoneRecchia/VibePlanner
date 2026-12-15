import {
  formatDate,
  formatDay,
  fromDateKey,
  todayKey,
  type Collection,
  type DateKey,
  type Doc,
  type ModuleContext,
} from '@vibeplanner/core';

import { anchorOf, nextAfter, status } from './logic/dates';
import type { Deadline, Repeat } from './logic/types';

/** Servizio "tasks" (modulo Impegni) visto da qui: può non esserci. */
export interface TasksLike {
  upsertExternal(input: {
    source: string;
    key: string;
    title: string;
    due?: DateKey;
    priority?: 1 | 2 | 3;
    duration?: 'xs' | 's' | 'm' | 'l' | 'xl';
    notes?: string;
  }): string;
  completeExternal(source: string, key: string): void;
  removeExternal(source: string, key: string): void;
}

/** Con questo nome gli impegni creati da qui tornano indietro nell'evento `tasks.completed`. */
export const TASK_SOURCE = 'deadlines';

/** Un impegno per ogni occorrenza: quando la scadenza passa alla volta dopo, la chiave cambia. */
export const taskKey = (deadline: Doc<Deadline>) => `${deadline.id}:${deadline.date}`;

export interface DeadlinesApi {
  col: Collection<Deadline>;
  /** Il servizio degli impegni, se il modulo è installato. */
  tasks(): TasksLike | undefined;
  /** Vero se le scadenze vicine diventano impegni (modulo presente e impostazione attiva). */
  tasksActive(): boolean;
  add(data: Deadline): Doc<Deadline>;
  save(id: string, data: Deadline): void;
  /** `quiet`: la segnalazione arriva da un altro modulo, che mostra già il suo messaggio. */
  complete(id: string, opts?: { quiet?: boolean }): void;
  reopen(id: string): void;
  remove(id: string): void;
  syncTasks(): void;
  /** "tra 12 giorni · sab 31 gen", "scaduta da 3 giorni · gio 10 dic", "scade oggi". */
  whenText(deadline: Deadline, now?: number): string;
  dayText(date: DateKey, now?: number): string;
  /** "31 gen", con l'anno se non è quello corrente. */
  shortDay(date: DateKey, now?: number): string;
  repeatLabel(repeat: Repeat | undefined): string;
  amountLabel(amount: number): string;
}

const apis = new WeakMap<ModuleContext, DeadlinesApi>();

export function deadlinesApi(ctx: ModuleContext): DeadlinesApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

function create(ctx: ModuleContext): DeadlinesApi {
  const col = ctx.collection<Deadline>('items');
  const undo = (run: () => void) => ({ label: ctx.t('actions.undo'), run });

  const api: DeadlinesApi = {
    col,
    tasks: () => ctx.services.get<TasksLike>('tasks'),
    tasksActive: () => !!api.tasks() && ctx.settings.get<boolean>('createTask'),

    add(data) {
      return col.insert({ ...data, anchor: anchorOf(data.date) });
    },

    save(id, data) {
      const before = col.get(id);
      if (!before) return;
      const moved = before.date !== data.date;
      // La chiave dell'impegno collegato contiene la data: se cambia, quello vecchio va tolto.
      if (moved) api.tasks()?.removeExternal(TASK_SOURCE, taskKey(before));
      col.update(id, { ...data, anchor: moved ? anchorOf(data.date) : before.anchor });
    },

    complete(id, opts) {
      const deadline = col.get(id);
      if (!deadline || deadline.done) return;
      // L'impegno collegato (se c'è) è fatto anche lui.
      api.tasks()?.completeExternal(TASK_SOURCE, taskKey(deadline));
      if (deadline.repeat) {
        // Ricorrente: non si chiude, passa alla prossima volta.
        const next = nextAfter(deadline.date, deadline.repeat, todayKey(), deadline.anchor);
        col.update(id, { date: next });
        if (!opts?.quiet) {
          ctx.toast(
            ctx.t('nextDate', { day: api.dayText(next) }),
            undo(() => void col.update(id, { date: deadline.date })),
          );
        }
      } else {
        col.update(id, { done: true, doneAt: Date.now() });
        if (!opts?.quiet) ctx.toast(ctx.t('completed', { title: deadline.title }), undo(() => api.reopen(id)));
      }
    },

    reopen(id) {
      col.update(id, { done: false, doneAt: undefined });
    },

    remove(id) {
      const deadline = col.get(id);
      if (!deadline) return;
      col.remove(id);
      api.tasks()?.removeExternal(TASK_SOURCE, taskKey(deadline));
      // Torna con lo stesso id, così chi la conosceva (notifiche, impegno collegato) la ritrova.
      ctx.toast(ctx.t('deleted', { title: deadline.title }), undo(() => void col.insert(deadline, id)));
    },

    syncTasks() {
      const tasks = api.tasks();
      if (!tasks) return;
      const active = api.tasksActive();
      const today = todayKey();
      for (const deadline of col.all()) {
        const key = taskKey(deadline);
        const { status: s, days } = status(deadline, today);
        // Fatta: il suo impegno è già stato chiuso, e se l'utente lo riapre a mano resta dov'è.
        if (s === 'done') continue;
        if (active && (s === 'overdue' || s === 'due' || s === 'soon')) {
          tasks.upsertExternal({
            source: TASK_SOURCE,
            key,
            title: deadline.title,
            due: deadline.date,
            priority: days <= 3 ? 3 : 2,
            duration: 's',
            notes: deadline.notes,
          });
        } else tasks.removeExternal(TASK_SOURCE, key);
      }
    },

    whenText(deadline, now = Date.now()) {
      const day = api.dayText(deadline.date, now);
      const { status: s, days } = status(deadline, todayKey(now));
      if (s === 'done') return day;
      if (days === 0) return ctx.t('when.today');
      if (days === 1) return ctx.t('when.tomorrow');
      if (days === -1) return ctx.t('when.overdue', { count: 1 });
      if (days < 0) return `${ctx.t('when.overdue', { count: -days })} · ${day}`;
      // Oltre i due mesi i giorni non dicono più niente: si passa a mesi e anni.
      const months = Math.round(days / 30.44);
      const distance =
        days <= 60
          ? ctx.t('when.days', { count: days })
          : months < 24
            ? ctx.t('when.months', { count: months })
            : ctx.t('when.years', { count: Math.round(days / 365.25) });
      return `${distance} · ${day}`;
    },

    dayText: (date, now = Date.now()) => formatDay(fromDateKey(date), ctx.lang(), now),

    shortDay(date, now = Date.now()) {
      const d = fromDateKey(date);
      return formatDate(d, ctx.lang(), d.getFullYear() === new Date(now).getFullYear() ? 'd MMM' : 'd MMM yyyy');
    },

    repeatLabel: (repeat) => (repeat ? ctx.t(`repeat.${repeat.unit}`, { count: repeat.every }) : ctx.t('repeat.none')),

    amountLabel(amount) {
      const text = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
      return ctx.t('amount', { amount: ctx.lang() === 'it' ? text.replace('.', ',') : text });
    },
  };
  return api;
}
