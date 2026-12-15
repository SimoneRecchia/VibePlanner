import {
  formatDay,
  fromDateKey,
  todayKey,
  type Collection,
  type DateKey,
  type Doc,
  type ModuleContext,
} from '@vibeplanner/core';

import { nextOccurrence } from './logic/repeat';
import { DEFAULT_FOCUS_MIN, rankTasks, remainingMinutes, type Scored } from './logic/score';
import type { Duration, Priority, Task } from './logic/types';

/** Servizio offerto agli altri moduli (che lo usano solo se "tasks" è installato). */
export interface TasksService {
  upsertExternal(input: {
    source: string;
    key: string;
    title: string;
    due?: DateKey;
    dueTime?: string;
    /** "Non prima di": per le cose che hanno un giorno preciso (es. il giorno della spesa). */
    start?: DateKey;
    priority?: Priority;
    duration?: Duration;
    notes?: string;
  }): string;
  completeExternal(source: string, key: string): void;
  removeExternal(source: string, key: string): void;
}

export interface TasksApi extends TasksService {
  col: Collection<Task>;
  focusMin(): number;
  rank(now: number): Scored[];
  add(task: Partial<Task> & { title: string }): Doc<Task>;
  complete(id: string): void;
  reopen(id: string): void;
  snooze(id: string, hours?: number): void;
  effortLabel(task: Task): string;
  reasonText(scored: Scored): string;
}

const apis = new WeakMap<ModuleContext, TasksApi>();

export function tasksApi(ctx: ModuleContext): TasksApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

function create(ctx: ModuleContext): TasksApi {
  const col = ctx.collection<Task>('tasks');
  const findExternal = (source: string, key: string) =>
    col.all().find((t) => !t.done && t.external?.source === source && t.external.key === key);

  const api: TasksApi = {
    col,
    focusMin: () => Number(ctx.settings.get<string>('focusHours') || 2) * 60 || DEFAULT_FOCUS_MIN,
    rank: (now) => rankTasks(col.all(), now, api.focusMin()),

    add(task) {
      return col.insert({ ...task, duration: task.duration ?? 's', priority: task.priority ?? 2, done: false });
    },

    complete(id) {
      const task = col.get(id);
      if (!task || task.done) return;
      col.update(id, { done: true, doneAt: Date.now() });
      const next = nextOccurrence(task, todayKey());
      const created = next ? col.insert(next) : undefined;
      ctx.events.emit('tasks.completed', { id, title: task.title, external: task.external });
      const message =
        created && created.due
          ? ctx.t('nextCreated', { day: formatDay(fromDateKey(created.due), ctx.lang()) })
          : ctx.t('completed', { title: task.title });
      ctx.toast(message, {
        label: ctx.t('actions.undo'),
        run: () => {
          if (created) col.remove(created.id);
          api.reopen(id);
        },
      });
    },

    reopen(id) {
      col.update(id, { done: false, doneAt: undefined });
    },

    snooze(id, hours = 3) {
      col.update(id, { snoozedUntil: Date.now() + hours * 3_600_000 });
      ctx.toast(ctx.t('snoozed'), { label: ctx.t('actions.undo'), run: () => void col.update(id, { snoozedUntil: undefined }) });
    },

    effortLabel(task) {
      const minutes = remainingMinutes(task);
      if (minutes < 60) return ctx.t('effort.minutes', { count: Math.max(5, Math.round(minutes / 5) * 5) });
      const hours = Math.round(minutes / 30) / 2;
      return ctx.t('effort.hours', { count: ctx.lang() === 'it' ? String(hours).replace('.', ',') : hours });
    },

    reasonText(scored) {
      return scored.reasons
        .slice(0, 2)
        .map((r) => ctx.t(`reasons.${r.key === 'dueToday' && r.params?.time ? 'dueTodayAt' : r.key}`, r.params))
        .join(' · ');
    },

    upsertExternal(input) {
      const existing = findExternal(input.source, input.key);
      const data = {
        title: input.title,
        due: input.due,
        dueTime: input.due ? input.dueTime : undefined,
        start: input.start,
        notes: input.notes,
        priority: input.priority ?? 2,
        duration: input.duration ?? 's',
      };
      if (existing) {
        // Chi ci chiama lo fa a ogni aggiornamento: scriviamo solo se qualcosa è cambiato.
        const changed = (Object.keys(data) as (keyof typeof data)[]).some((k) => existing[k] !== data[k]);
        if (changed) col.update(existing.id, data);
        return existing.id;
      }
      return api.add({ ...data, external: { source: input.source, key: input.key } }).id;
    },

    completeExternal(source, key) {
      const task = findExternal(source, key);
      if (task) col.update(task.id, { done: true, doneAt: Date.now() });
    },

    removeExternal(source, key) {
      const task = findExternal(source, key);
      if (task) col.remove(task.id);
    },
  };
  return api;
}
