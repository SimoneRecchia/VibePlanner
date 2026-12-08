import { View } from 'react-native';

import {
  Button,
  Card,
  DAY_MS,
  EmptyState,
  ListRow,
  Row,
  Screen,
  Section,
  Txt,
  useCollection,
  useModule,
  useTheme,
  type ModuleScreen,
} from '@vibeplanner/core';

import { tasksApi } from '../api';
import { deadline } from '../logic/score';

function Stat(props: { value: number; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Txt variant="title" color={props.color}>
        {props.value}
      </Txt>
      <Txt variant="small" muted style={{ textAlign: 'center' }}>
        {props.label}
      </Txt>
    </View>
  );
}

export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const theme = useTheme();
  const api = tasksApi(ctx);
  const tasks = useCollection(api.col);
  const now = Date.now();
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => (deadline(t) ?? Infinity) < now).length;
  const doneWeek = tasks.filter((t) => t.done && (t.doneAt ?? 0) > now - 7 * DAY_MS).length;
  const next = api.rank(now).slice(0, 5);

  return (
    <Screen title={ctx.t('name')}>
      <Card>
        <Row>
          <Stat value={open.length} label={ctx.t('home.open')} />
          <Stat value={overdue} label={ctx.t('home.overdue')} color={overdue ? theme.colors.danger : undefined} />
          <Stat value={doneWeek} label={ctx.t('home.doneWeek')} color={doneWeek ? theme.colors.success : undefined} />
        </Row>
      </Card>
      <Button label={ctx.t('home.add')} icon="add" onPress={() => ctx.nav.open('edit')} testID="tasks-add" />

      <Section title={ctx.t('home.next')}>
        {next.length === 0 ? (
          <EmptyState icon="checkmark-done-circle-outline" title={ctx.t('home.nothing')} />
        ) : (
          <Card>
            {next.map((s) => (
              <ListRow
                key={s.task.id}
                icon="checkbox-outline"
                iconColor={s.tone === 'danger' ? theme.colors.danger : undefined}
                title={s.task.title}
                subtitle={api.reasonText(s)}
                onPress={() => ctx.nav.open('edit', { id: s.task.id })}
              />
            ))}
          </Card>
        )}
      </Section>

      <Card>
        <ListRow icon="school-outline" title={ctx.t('home.guide')} subtitle={ctx.t('home.guideHint')} onPress={() => ctx.nav.open('guide')} testID="tasks-guide" />
      </Card>
    </Screen>
  );
};
