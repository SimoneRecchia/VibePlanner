import { View } from 'react-native';

import {
  Checklist,
  DAY_MS,
  EmptyState,
  Fab,
  IconButton,
  QuickAddBar,
  Screen,
  useCollection,
  useCoreVersion,
  useModule,
  type ModuleScreen,
} from '@vibeplanner/core';

import { tasksApi } from '../api';
import { buildSections } from '../list';
import { parseQuickAdd } from '../logic/quickAdd';

/** La schermata degli impegni: si scrive in alto, si spunta nell'elenco. */
export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const api = tasksApi(ctx);
  useCoreVersion(); // l'ora che passa sposta gli impegni tra le sezioni
  const tasks = useCollection(api.col);
  const now = new Date();
  const sections = buildSections(ctx, api, now);
  const open = tasks.filter((t) => !t.done).length;
  const doneWeek = tasks.filter((t) => t.done && (t.doneAt ?? 0) > now.getTime() - 7 * DAY_MS).length;
  const color = ctx.color;

  const quickAdd = (text: string) => {
    const task = api.add(parseQuickAdd(text, Date.now()));
    // Mostra com'è stato capito il testo e permette di correggerlo subito.
    ctx.toast(ctx.t('added', { title: task.title }), { label: ctx.t('actions.edit'), run: () => ctx.nav.open('edit', { id: task.id }) });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={ctx.t('name')}
        subtitle={tasks.length ? ctx.t('home.subtitle', { open, done: doneWeek }) : undefined}
        headerRight={
          <>
            <IconButton icon="school-outline" label={ctx.t('home.guide')} onPress={() => ctx.nav.open('guide')} testID="tasks-guide" />
            <IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="tasks-settings" />
          </>
        }
      >
        <QuickAddBar placeholder={ctx.t('list.quickAdd')} onSubmit={quickAdd} color={color} testID="tasks-quick" />
        {tasks.length === 0 ? (
          <EmptyState icon="checkbox-outline" title={ctx.t('home.emptyTitle')} text={ctx.t('home.emptyText')} />
        ) : (
          <Checklist sections={sections} color={color} />
        )}
        <View style={{ height: 64 }} />
      </Screen>
      <Fab icon="add" label={ctx.t('home.add')} onPress={() => ctx.nav.open('edit')} color={color} testID="tasks-add" />
    </View>
  );
};
