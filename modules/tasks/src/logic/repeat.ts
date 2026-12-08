import { addDays, addMonths, addWeeks } from 'date-fns';

import { fromDateKey, toDateKey, type DateKey } from '@vibeplanner/core';

import type { Repeat, Task } from './types';

export function shift(day: DateKey, repeat: Repeat, times = 1): DateKey {
  const d = fromDateKey(day);
  const n = repeat.every * times;
  return toDateKey(repeat.unit === 'day' ? addDays(d, n) : repeat.unit === 'week' ? addWeeks(d, n) : addMonths(d, n));
}

/**
 * Prossima occorrenza di un impegno ricorrente appena completato: la scadenza avanza
 * dal giorno previsto (non da oggi) finché non cade nel futuro.
 */
export function nextOccurrence(task: Task, today: DateKey): Task | undefined {
  if (!task.repeat) return undefined;
  let due = shift(task.due ?? today, task.repeat);
  while (due <= today) due = shift(due, task.repeat);
  return {
    title: task.title,
    notes: task.notes,
    due,
    dueTime: task.dueTime,
    duration: task.duration,
    priority: task.priority,
    repeat: task.repeat,
    steps: task.steps?.map((s) => ({ ...s, done: false })),
    external: task.external,
    done: false,
  };
}
