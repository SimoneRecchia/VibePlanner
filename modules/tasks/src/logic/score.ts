import { addDaysKey, atTime, DAY_MS, daysBetween, toDateKey, type DateKey, type Doc } from '@vibeplanner/core';

import { DURATION_MIN, type Task } from './types';

/**
 * Le stime di durata sono sistematicamente ottimistiche ("fallacia della pianificazione",
 * Buehler, Griffin e Ross 1994): aggiungiamo un margine del 50%.
 */
export const BUFFER = 1.5;
/** Minuti al giorno che si riescono a dedicare agli impegni, se l'utente non dice altro. */
export const DEFAULT_FOCUS_MIN = 120;

export type ReasonKey =
  | 'overdue'
  | 'dueToday'
  | 'dueTomorrow'
  | 'dueIn'
  | 'atRisk'
  | 'startToday'
  | 'startBy'
  | 'plannedNow'
  | 'quick'
  | 'started'
  | 'highPriority'
  | 'frog'
  | 'aging'
  | 'noDate';

export interface Reason {
  key: ReasonKey;
  params?: Record<string, string | number>;
}

export interface Scored {
  task: Doc<Task>;
  /** 0–100: più alto = da fare prima. */
  score: number;
  reasons: Reason[];
  tone: 'normal' | 'warning' | 'danger';
  /** Ultimo giorno utile per iniziare e finire comodi entro la scadenza. */
  latestStart?: DateKey;
  /** Giorni alla scadenza (negativo = in ritardo). */
  daysLeft?: number;
  /** Margine in giorni tra il tempo che resta e quello che serve. */
  slack?: number;
}

export function progress(task: Task): number {
  if (!task.steps?.length) return 0;
  return task.steps.filter((s) => s.done).length / task.steps.length;
}

/** Minuti di lavoro che restano, margine incluso. */
export function remainingMinutes(task: Task): number {
  return DURATION_MIN[task.duration] * (1 - progress(task)) * BUFFER;
}

export function deadline(task: Task): number | undefined {
  return task.due ? atTime(task.due, task.dueTime ?? '23:59') : undefined;
}

/** Si può fare adesso? (non completato, non rimandato, già iniziabile, non pianificato per un altro giorno) */
export function isActionable(task: Task, now: number): boolean {
  if (task.done) return false;
  const overdue = (deadline(task) ?? Infinity) < now;
  if (overdue) return true;
  const today = toDateKey(now);
  if (task.start && task.start > today) return false;
  if (task.snoozedUntil && task.snoozedUntil > now) return false;
  if (task.planned && toDateKey(task.planned) > today) return false;
  return true;
}

/**
 * Punteggio di un impegno.
 *
 * - Urgenza: non conta quanto manca alla scadenza ma quanto *margine* resta una volta tolto
 *   il tempo che serve (stima + 50%). Cresce in modo iperbolico quando il margine si azzera:
 *   è la stessa curva con cui le persone "sentono" le scadenze (teoria motivazionale temporale,
 *   Steel e König 2006), ma anticipata del lavoro necessario.
 * - Importanza: la priorità pesa sempre, così ciò che è urgente ma poco importante non scavalca
 *   in automatico ciò che conta ("effetto mera urgenza", Zhu, Yang e Hsee 2018).
 * - Piccoli correttivi: cose da 5 minuti (regola dei 2 minuti), cose già iniziate, il compito
 *   più pesante al mattino, cose in lista da molto tempo.
 */
export function scoreTask(task: Doc<Task>, now: number, focusMin = DEFAULT_FOCUS_MIN): Scored {
  const reasons: Reason[] = [];
  const daysNeeded = remainingMinutes(task) / focusMin;
  const dl = deadline(task);
  const prog = progress(task);
  const hour = new Date(now).getHours();
  let urgency: number;
  let tone: Scored['tone'] = 'normal';
  let latestStart: DateKey | undefined;
  let daysLeft: number | undefined;
  let slack: number | undefined;
  let bonus = 0;

  if (dl === undefined) {
    const age = Math.max(0, (now - task.createdAt) / DAY_MS);
    urgency = 0.08 + Math.min(age / 90, 1) * 0.22;
  } else {
    const exactDaysLeft = (dl - now) / DAY_MS;
    daysLeft = daysBetween(now, dl);
    slack = exactDaysLeft - daysNeeded;
    latestStart = toDateKey(dl - Math.ceil(daysNeeded) * DAY_MS);
    if (exactDaysLeft < 0) {
      urgency = 1;
      tone = 'danger';
      bonus += Math.min(-daysLeft, 5) * 2;
      reasons.push({ key: 'overdue', params: { count: Math.max(1, -daysLeft) } });
    } else {
      urgency = 1 / (1 + Math.max(slack, 0) / 2);
      const today = toDateKey(now);
      if (daysLeft === 0) {
        tone = 'warning';
        reasons.push({ key: 'dueToday', params: task.dueTime ? { time: task.dueTime } : undefined });
      } else if (slack < 0) {
        tone = 'warning';
        reasons.push({ key: 'atRisk', params: { count: daysLeft } });
      } else if (latestStart <= today) {
        tone = 'warning';
        reasons.push({ key: 'startToday', params: { count: daysLeft } });
      } else if (daysLeft === 1) {
        reasons.push({ key: 'dueTomorrow' });
      } else if (latestStart === addDaysKey(today, 1)) {
        reasons.push({ key: 'startBy', params: { count: daysLeft } });
      } else {
        reasons.push({ key: 'dueIn', params: { count: daysLeft } });
      }
    }
  }

  const importance = task.priority === 3 ? 1 : task.priority === 2 ? 0.6 : 0.3;

  if (task.planned && task.planned <= now + 30 * 60_000 && task.planned >= now - 3 * 3_600_000) {
    bonus += 25;
    reasons.unshift({ key: 'plannedNow' });
  }
  if (task.duration === 'xs') {
    bonus += 6;
    reasons.push({ key: 'quick' });
  }
  if (prog > 0 && prog < 1) {
    bonus += 5;
    const steps = task.steps ?? [];
    reasons.push({ key: 'started', params: { done: steps.filter((s) => s.done).length, total: steps.length } });
  }
  const heavy = task.duration === 'm' || task.duration === 'l' || task.duration === 'xl';
  if (hour >= 5 && hour < 12 && heavy && task.priority === 3) {
    bonus += 5;
    reasons.push({ key: 'frog' });
  } else if (hour >= 19) {
    if (task.duration === 'l' || task.duration === 'xl') bonus -= 8;
    else if (!heavy) bonus += 3;
  }
  if (task.priority === 3 && !reasons.some((r) => r.key === 'frog')) reasons.push({ key: 'highPriority' });
  if (dl === undefined) {
    const age = Math.floor((now - task.createdAt) / DAY_MS);
    reasons.push(age >= 14 ? { key: 'aging', params: { count: age } } : { key: 'noDate' });
  }

  const score = Math.max(0, Math.min(100, Math.round(100 * (0.6 * urgency + 0.4 * importance) + bonus)));
  return { task, score, reasons, tone, latestStart, daysLeft, slack };
}

/** Impegni fattibili adesso, dal più al meno urgente. */
export function rankTasks(tasks: Doc<Task>[], now: number, focusMin = DEFAULT_FOCUS_MIN): Scored[] {
  return tasks
    .filter((t) => isActionable(t, now))
    .map((t) => scoreTask(t, now, focusMin))
    .sort((a, b) => b.score - a.score || a.task.createdAt - b.task.createdAt);
}

export interface Overload {
  /** Giorno entro cui il lavoro non ci sta. */
  by: DateKey;
  /** Minuti stimati (margine incluso) da fare entro quel giorno. */
  minutes: number;
  /** Minuti realisticamente disponibili entro quel giorno. */
  capacity: number;
}

/**
 * Cerca, nei prossimi `horizon` giorni, la prima scadenza entro la quale il lavoro
 * accumulato supera il tempo disponibile.
 */
export function findOverload(
  tasks: Doc<Task>[],
  now: number,
  focusMin = DEFAULT_FOCUS_MIN,
  horizon = 10,
): Overload | undefined {
  const open = tasks
    .filter((t) => !t.done && t.due)
    .map((t) => ({ days: Math.max(0, daysBetween(now, deadline(t)!)), minutes: remainingMinutes(t), due: t.due! }))
    .filter((t) => t.days <= horizon)
    .sort((a, b) => a.days - b.days);
  let total = 0;
  for (const t of open) {
    total += t.minutes;
    const capacity = (t.days + 1) * focusMin * 1.5;
    if (total > capacity && total >= 240) return { by: t.due, minutes: Math.round(total), capacity };
  }
  return undefined;
}
