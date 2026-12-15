import { addMonths } from 'date-fns';

import {
  fromDateKey,
  toDateKey,
  type Badge,
  type Doc,
  type ListItem,
  type ListSection,
  type ModuleContext,
  type ModuleSummary,
} from '@vibeplanner/core';

import type { DeadlinesApi } from './api';
import { status } from './logic/dates';
import { presetOf, type Deadline } from './logic/types';

function badgesFor(ctx: ModuleContext, api: DeadlinesApi, deadline: Deadline): Badge[] {
  const badges: Badge[] = [];
  if (deadline.repeat) badges.push({ label: api.repeatLabel(deadline.repeat), icon: 'repeat-outline' });
  if (deadline.amount) badges.push({ label: api.amountLabel(deadline.amount), icon: 'cash-outline' });
  badges.push({ label: ctx.t(`kinds.${deadline.kind}`), icon: presetOf(deadline.kind).icon });
  return badges;
}

/** Le scadenze divise per vicinanza: è l'elenco della schermata principale. */
export function buildSections(ctx: ModuleContext, api: DeadlinesApi, nowDate: Date): ListSection[] {
  const now = nowDate.getTime();
  const today = toDateKey(now);
  const monthsEnd = toDateKey(addMonths(fromDateKey(today), 3));
  const groups: Record<'overdue' | 'now' | 'months' | 'later' | 'done', Doc<Deadline>[]> = {
    overdue: [],
    now: [],
    months: [],
    later: [],
    done: [],
  };

  for (const deadline of api.col.all()) {
    const s = status(deadline, today).status;
    if (s === 'done' || s === 'overdue') groups[s].push(deadline);
    else if (s === 'due' || s === 'soon') groups.now.push(deadline);
    else groups[deadline.date <= monthsEnd ? 'months' : 'later'].push(deadline);
  }

  const toItem = (deadline: Doc<Deadline>): ListItem => ({
    id: deadline.id,
    title: deadline.title,
    subtitle: api.whenText(deadline, now),
    checked: !!deadline.done,
    badges: badgesFor(ctx, api, deadline),
    onToggle: () => (deadline.done ? api.reopen(deadline.id) : api.complete(deadline.id)),
    onPress: () => ctx.nav.open('edit', { id: deadline.id }),
  });

  return (Object.keys(groups) as (keyof typeof groups)[]).map((id) => ({
    id,
    title: ctx.t(`sections.${id}`),
    collapsed: id === 'done',
    items: (id === 'done'
      ? groups.done.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, 30)
      : groups[id].sort((a, b) => a.date.localeCompare(b.date))
    ).map(toItem),
  }));
}

/** Due parole sullo stato: prima le scadute, poi quelle in arrivo, poi la prossima. */
export function buildSummary(ctx: ModuleContext, api: DeadlinesApi, nowDate: Date): ModuleSummary {
  const now = nowDate.getTime();
  const today = toDateKey(now);
  let overdue = 0;
  let soon = 0;
  let next: string | undefined;
  for (const deadline of api.col.all()) {
    const s = status(deadline, today).status;
    if (s === 'overdue') overdue++;
    else if (s === 'due' || s === 'soon') soon++;
    else if (s === 'later' && (!next || deadline.date < next)) next = deadline.date;
  }
  if (overdue) return { text: ctx.t('summary.overdue', { count: overdue }), tone: 'danger', badge: overdue };
  if (soon) return { text: ctx.t('summary.soon', { count: soon }), tone: 'warning', badge: soon };
  if (next) return { text: ctx.t('summary.next', { day: api.shortDay(next, now) }) };
  return { text: ctx.t('summary.none') };
}
