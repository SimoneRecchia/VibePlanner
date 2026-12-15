import {
  addDaysKey,
  daysBetween,
  formatDay,
  fromDateKey,
  toDateKey,
  type Badge,
  type Doc,
  type ListItem,
  type ListSection,
  type ModuleContext,
} from '@vibeplanner/core';

import type { TasksApi } from './api';
import { deadline, scoreTask, type Scored } from './logic/score';
import type { Task } from './logic/types';

function badgesFor(ctx: ModuleContext, task: Doc<Task>, now: number): Badge[] {
  const badges: Badge[] = [];
  if (task.due) {
    const days = daysBetween(now, fromDateKey(task.due));
    const label = formatDay(fromDateKey(task.due), ctx.lang(), now) + (task.dueTime ? ` ${task.dueTime}` : '');
    badges.push({
      label,
      icon: 'flag-outline',
      tone: task.done ? 'normal' : days < 0 ? 'danger' : days === 0 ? 'warning' : 'normal',
    });
  }
  badges.push({ label: ctx.t(`duration.${task.duration}`), icon: 'hourglass-outline' });
  if (task.priority === 3) badges.push({ label: ctx.t('priority.3'), icon: 'alert-circle-outline', tone: 'danger' });
  if (task.steps?.length) {
    badges.push({ label: `${task.steps.filter((s) => s.done).length}/${task.steps.length}`, icon: 'list-outline', tone: 'info' });
  }
  if (task.repeat) badges.push({ label: ctx.t('repeat.badge'), icon: 'repeat-outline' });
  return badges;
}

/** Gli impegni divisi per urgenza: è l'elenco della schermata principale. */
export function buildSections(ctx: ModuleContext, api: TasksApi, nowDate: Date): ListSection[] {
  const now = nowDate.getTime();
  const today = toDateKey(now);
  const weekEnd = addDaysKey(today, 7);
  const focusMin = api.focusMin();
  const groups: Record<string, { scored: Scored; item: ListItem }[]> = {
    overdue: [],
    today: [],
    week: [],
    later: [],
    noDate: [],
    notYet: [],
  };
  const done: Doc<Task>[] = [];

  const toItem = (task: Doc<Task>, subtitle?: string): ListItem => ({
    id: task.id,
    title: task.title,
    subtitle,
    checked: task.done,
    badges: badgesFor(ctx, task, now),
    onToggle: () => (task.done ? api.reopen(task.id) : api.complete(task.id)),
    onPress: () => ctx.nav.open('edit', { id: task.id }),
  });

  for (const task of api.col.all()) {
    if (task.done) {
      done.push(task);
      continue;
    }
    const scored = scoreTask(task, now, focusMin);
    const dl = deadline(task);
    const plannedDay = task.planned ? toDateKey(task.planned) : undefined;
    let group: keyof typeof groups;
    if (dl !== undefined && dl < now) group = 'overdue';
    else if (task.start && task.start > today) group = 'notYet';
    else if (task.due === today || plannedDay === today || (scored.latestStart && scored.latestStart <= today)) group = 'today';
    else if (task.due && task.due <= weekEnd) group = 'week';
    else if (task.due) group = 'later';
    else group = 'noDate';
    // In "Oggi" spieghiamo perché una cosa che scade più avanti è già qui.
    const explain = group === 'today' && task.due !== today ? api.reasonText(scored) : undefined;
    groups[group].push({ scored, item: toItem(task, explain) });
  }

  const sections: ListSection[] = (Object.keys(groups) as (keyof typeof groups)[]).map((id) => ({
    id,
    title: ctx.t(`sections.${id}`),
    collapsed: id === 'notYet',
    items: groups[id].sort((a, b) => b.scored.score - a.scored.score).map((x) => x.item),
  }));
  sections.push({
    id: 'done',
    title: ctx.t('sections.done'),
    collapsed: true,
    items: done
      .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
      .slice(0, 30)
      .map((t) => toItem(t)),
  });
  return sections;
}
