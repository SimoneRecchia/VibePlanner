import type { Core } from '@vibeplanner/core';
import { Platform } from 'react-native';

import LevelsWidget from './LevelsWidget';
import NowWidget from './NowWidget';
import type { LevelsWidgetProps, NowWidgetProps, WidgetHandle } from './types';

const HOUR = 3_600_000;

function nowProps(core: Core, at: Date): NowWidgetProps {
  return {
    title: core.t('today.focus'),
    empty: core.t('today.emptyTitle'),
    items: core
      .nowItems(at)
      .slice(0, 7)
      .map((i) => ({ title: i.title, reason: i.reason ?? '', tone: i.tone ?? 'normal' })),
  };
}

function levelsProps(core: Core, at: Date): LevelsWidgetProps {
  return {
    title: core.t('widgets.levels'),
    empty: core.t('widgets.levelsEmpty'),
    items: core
      .levels(at)
      .slice(0, 4)
      .map((l) => ({ label: l.label, value: l.value, fraction: Math.round(l.fraction * 100) / 100, tone: l.tone ?? 'normal' })),
  };
}

/**
 * iOS disegna il widget da una "timeline": calcoliamo già adesso come sarà nelle prossime ore,
 * così cambia all'ora giusta anche ad app chiusa. Android mostra l'ultima fotografia.
 */
function publish<P>(widget: WidgetHandle<P>, build: (at: Date) => P) {
  const now = Date.now();
  if (Platform.OS !== 'ios') {
    widget.updateSnapshot(build(new Date(now)));
    return;
  }
  const entries: { date: Date; props: P }[] = [];
  let previous = '';
  for (const hours of [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 36, 48]) {
    const date = new Date(now + hours * HOUR);
    const props = build(date);
    const key = JSON.stringify(props);
    if (key !== previous) entries.push({ date, props });
    previous = key;
  }
  widget.updateTimeline(entries);
}

let last = '';

export function pushWidgets(core: Core) {
  try {
    const key = JSON.stringify([nowProps(core, new Date()), levelsProps(core, new Date())]);
    if (key === last) return;
    last = key;
    publish(NowWidget, (at) => nowProps(core, at));
    publish(LevelsWidget, (at) => levelsProps(core, at));
  } catch (e) {
    console.warn('[widget] aggiornamento non riuscito', e);
  }
}

/** Tiene i widget allineati ai dati mentre l'app è aperta. */
export function startWidgets(core: Core) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  core.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => pushWidgets(core), 800);
  });
  pushWidgets(core);
}
