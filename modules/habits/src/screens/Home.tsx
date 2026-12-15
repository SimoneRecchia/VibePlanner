import { Pressable, StyleSheet, View } from 'react-native';

import {
  BadgeView,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  ProgressBar,
  QuickAddBar,
  Row,
  Screen,
  Section,
  space,
  todayKey,
  Txt,
  useCollection,
  useCoreVersion,
  useModule,
  useTheme,
  type DateKey,
  type Doc,
  type ModuleScreen,
} from '@vibeplanner/core';

import { habitsApi } from '../api';
import { parseQuickAdd } from '../logic/quickAdd';
import { isScheduled, lastDays, streak, type DayState } from '../logic/streak';
import { PRESETS, type Habit } from '../logic/types';

/** Gli ultimi sette giorni: pieno = fatta, anello rosso = saltata, tenue = non prevista, anello colorato = oggi da fare. */
function Dots(props: { states: DayState[]; color: string; label: string; testID?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 5 }} accessibilityLabel={props.label} testID={props.testID}>
      {props.states.map((state, i) => (
        <View
          key={i}
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            borderWidth: 1.5,
            borderColor: state === 'missed' ? theme.colors.danger : state === 'off' ? theme.colors.border : props.color,
            backgroundColor: state === 'done' ? props.color : state === 'off' ? theme.colors.border : 'transparent',
          }}
        />
      ))}
    </View>
  );
}

/** Un'abitudine di oggi: un tocco sulla spunta la segna fatta, un tocco sul titolo apre la scheda. */
function HabitRow(props: { habit: Doc<Habit>; today: DateKey; first: boolean }) {
  const { habit, today } = props;
  const ctx = useModule();
  const api = habitsApi(ctx);
  const theme = useTheme();
  const done = api.doneDays(habit.id);
  const checked = done.has(today);
  const run = streak(habit, done, today);
  const week = lastDays(habit, done, today);
  return (
    <View
      testID={`habit-row-${habit.id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 12,
        borderTopWidth: props.first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      {/* La spunta del core, ingrandita: è il gesto principale della schermata. */}
      <View testID={`habit-check-${habit.id}`} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ transform: [{ scale: 1.3 }] }}>
          <Checkbox checked={checked} onToggle={() => api.toggle(habit.id, today)} color={ctx.color} label={habit.title} />
        </View>
      </View>
      <Pressable
        style={{ flex: 1, gap: 6 }}
        onPress={() => ctx.nav.open('edit', { id: habit.id })}
        accessibilityRole="button"
        accessibilityLabel={habit.title}
        testID={`habit-open-${habit.id}`}
      >
        <Row gap={6}>
          {habit.icon ? <Icon name={habit.icon} size={16} color={theme.colors.muted} /> : null}
          <Txt style={{ flexShrink: 1 }} color={checked ? theme.colors.muted : theme.colors.text}>
            {habit.title}
          </Txt>
        </Row>
        <Dots
          states={week}
          color={ctx.color}
          label={ctx.t('home.week', { count: week.filter((s) => s === 'done').length })}
          testID={`habit-dots-${habit.id}`}
        />
      </Pressable>
      {run >= 2 ? <BadgeView badge={{ label: String(run), icon: 'flame', tone: 'warning' }} /> : null}
    </View>
  );
}

/** Un'abitudine che oggi non tocca (o in pausa): una riga sola, in tono minore. */
function QuietRow(props: { habit: Doc<Habit>; first: boolean }) {
  const { habit } = props;
  const ctx = useModule();
  const api = habitsApi(ctx);
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => ctx.nav.open('edit', { id: habit.id })}
      accessibilityRole="button"
      testID={`habit-open-${habit.id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingVertical: 9,
        borderTopWidth: props.first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Icon name={habit.icon ?? 'repeat-outline'} size={16} color={theme.colors.faint} />
      <Txt muted numberOfLines={1} style={{ flex: 1 }}>
        {habit.title}
      </Txt>
      <Txt variant="small" color={theme.colors.faint}>
        {habit.archived ? ctx.t('home.paused') : api.daysLabel(habit.days)}
      </Txt>
    </Pressable>
  );
}

/** La schermata delle abitudini: si scrive in alto, si spunta nell'elenco. */
export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const api = habitsApi(ctx);
  const theme = useTheme();
  useCoreVersion(); // a mezzanotte cambia il giorno
  const habits = useCollection(api.habits);
  useCollection(api.checks);
  const today = todayKey();
  const color = ctx.color;

  const due = habits.filter((h) => !h.archived && isScheduled(h, today));
  const others = habits.filter((h) => h.archived || !isScheduled(h, today));
  const done = due.filter((h) => api.doneDays(h.id).has(today)).length;

  // Mostra com'è stato capito il testo e permette di correggerlo subito.
  const create = (input: Partial<Habit> & { title: string }) => {
    const habit = api.add(input);
    ctx.toast(ctx.t('added', { title: habit.title, when: api.whenLabel(habit) }), {
      label: ctx.t('actions.edit'),
      run: () => ctx.nav.open('edit', { id: habit.id }),
    });
  };

  // Gli esempi pronti restano a portata di mano finché l'elenco è corto.
  const titles = new Set(habits.map((h) => h.title));
  const ideas = PRESETS.map((p) => ({ ...p, title: ctx.t(`presets.${p.key}`) })).filter((p) => !titles.has(p.title));
  const presets = (centered: boolean) => (
    <Row wrap style={centered ? { justifyContent: 'center' } : undefined}>
      {ideas.map((p) => (
        <Chip key={p.key} label={p.title} icon={p.icon} onPress={() => create({ title: p.title, icon: p.icon })} testID={`habits-preset-${p.key}`} />
      ))}
    </Row>
  );

  return (
    <Screen
      title={ctx.t('name')}
      subtitle={due.length ? ctx.t('home.subtitle', { done, total: due.length }) : undefined}
      headerRight={<IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="habits-settings" />}
    >
      <QuickAddBar placeholder={ctx.t('list.quickAdd')} onSubmit={(text) => create(parseQuickAdd(text))} color={color} testID="habits-quick" />

      {due.length ? (
        <Row gap={space.md}>
          <View style={{ flex: 1 }}>
            <ProgressBar fraction={done / due.length} color={done === due.length ? theme.colors.success : color} />
          </View>
          <Txt variant="small" muted testID="habits-progress">
            {done}/{due.length}
          </Txt>
        </Row>
      ) : null}

      {habits.length === 0 ? <EmptyState icon="repeat-outline" title={ctx.t('home.emptyTitle')} text={ctx.t('home.emptyText')} action={presets(true)} /> : null}

      {due.length ? (
        <Section title={ctx.t('home.today')}>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            {due.map((habit, i) => (
              <HabitRow key={habit.id} habit={habit} today={today} first={i === 0} />
            ))}
          </Card>
        </Section>
      ) : null}

      {others.length ? (
        <Section title={ctx.t('home.notToday')}>
          <Card style={{ paddingVertical: 2, gap: 0 }}>
            {others.map((habit, i) => (
              <QuietRow key={habit.id} habit={habit} first={i === 0} />
            ))}
          </Card>
        </Section>
      ) : null}

      {habits.length > 0 && habits.length < 4 && ideas.length ? <Section title={ctx.t('home.ideas')}>{presets(false)}</Section> : null}
    </Screen>
  );
};
