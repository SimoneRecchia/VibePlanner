import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Disclosure,
  Field,
  Icon,
  IconButton,
  Input,
  radius,
  Row,
  Screen,
  SwitchRow,
  TimeField,
  todayKey,
  Txt,
  useCore,
  useModule,
  useTheme,
  type IconName,
  type ModuleScreen,
} from '@vibeplanner/core';

import { habitsApi } from '../api';
import { bestStreak, rate, streak } from '../logic/streak';
import { ALL_DAYS, ICONS, sameDays, WEEK_ORDER, WEEKEND, WORKDAYS, type Habit } from '../logic/types';

/** Scorciatoie per i giorni: la chiave è anche quella del testo (`days.<chiave>`). */
const SHORTCUTS: [string, number[]][] = [
  ['every', ALL_DAYS],
  ['workdays', WORKDAYS],
  ['weekend', WEEKEND],
];

function Stat(props: { value: string; label: string; testID?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Txt variant="h2" testID={props.testID}>
        {props.value}
      </Txt>
      <Txt variant="small" muted style={{ textAlign: 'center' }}>
        {props.label}
      </Txt>
    </View>
  );
}

/** I giorni arrivati come parametro ("135" = lun, mer, ven), se validi. */
function daysParam(text: string | undefined): number[] | undefined {
  const days = ALL_DAYS.filter((d) => text?.includes(String(d)));
  return days.length ? days : undefined;
}

export const EditHabitScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const core = useCore();
  const theme = useTheme();
  const api = habitsApi(ctx);
  const existing = params.id ? api.habits.get(params.id) : undefined;

  const [title, setTitle] = useState(existing?.title ?? params.title ?? '');
  const [days, setDays] = useState<number[]>(existing?.days ?? daysParam(params.days) ?? ALL_DAYS);
  const [reminder, setReminder] = useState(existing ? existing.reminder : params.reminder);
  const [icon, setIcon] = useState<IconName | undefined>(existing?.icon);
  const [archived, setArchived] = useState(existing?.archived ?? false);
  const [error, setError] = useState(false);

  const toggleDay = (day: number) => setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);

  const save = () => {
    const draft: Habit = {
      title: title.trim(),
      days: ALL_DAYS.filter((d) => days.includes(d)),
      reminder,
      icon,
      archived: archived || undefined,
    };
    if (!draft.title || !draft.days.length) {
      setError(true);
      return;
    }
    if (existing) api.habits.update(existing.id, draft);
    else api.add(draft);
    ctx.nav.back();
  };

  const today = todayKey();
  const done = existing ? api.doneDays(existing.id) : undefined;
  const share = existing && done ? rate(existing, done, today) : undefined;

  return (
    <Screen
      title={ctx.t(existing ? 'edit.editTitle' : 'edit.newTitle')}
      footer={<Button label={core.t('common.save')} onPress={save} color={ctx.color} testID="habit-save" />}
      headerRight={
        existing ? (
          <IconButton
            icon="trash-outline"
            label={ctx.t('edit.delete')}
            color={theme.colors.danger}
            onPress={() => {
              api.remove(existing.id);
              ctx.nav.back();
            }}
            testID="habit-delete"
          />
        ) : undefined
      }
    >
      <Field label={ctx.t('edit.title')} hint={error && !title.trim() ? ctx.t('edit.missingTitle') : undefined}>
        <Input value={title} onChangeText={setTitle} placeholder={ctx.t('edit.titlePlaceholder')} autoFocus={!existing} testID="habit-title" />
      </Field>

      <Field label={ctx.t('edit.days')} hint={error && !days.length ? ctx.t('edit.missingDays') : undefined}>
        <Row wrap gap={6}>
          {WEEK_ORDER.map((day) => (
            <Chip
              key={day}
              label={ctx.t(`days.letter.${day}`)}
              selected={days.includes(day)}
              onPress={() => toggleDay(day)}
              color={ctx.color}
              testID={`habit-day-${day}`}
            />
          ))}
        </Row>
        <Row wrap gap={6}>
          {SHORTCUTS.map(([key, preset]) => (
            <Chip
              key={key}
              label={ctx.t(`days.${key}`)}
              selected={sameDays(days, preset)}
              onPress={() => setDays(preset)}
              color={ctx.color}
              testID={`habit-days-${key}`}
            />
          ))}
        </Row>
      </Field>

      <Field label={ctx.t('edit.reminder')} hint={ctx.t('edit.reminderHint')}>
        <TimeField value={reminder} onChange={setReminder} placeholder={ctx.t('edit.noReminder')} clearable testID="habit-reminder" />
      </Field>

      {existing && done ? (
        <Card testID="habit-stats">
          <Row style={{ alignItems: 'flex-start' }}>
            <Stat value={String(streak(existing, done, today))} label={ctx.t('stats.streak')} testID="habit-stat-streak" />
            <Stat value={String(bestStreak(existing, done, today))} label={ctx.t('stats.best')} testID="habit-stat-best" />
            <Stat value={share === undefined ? '–' : `${Math.round(share * 100)}%`} label={ctx.t('stats.rate')} testID="habit-stat-rate" />
          </Row>
        </Card>
      ) : null}

      <Disclosure title={ctx.t('edit.more')} summary={ctx.t(existing ? 'edit.moreHint' : 'edit.icon')} initiallyOpen={!!(existing?.icon || existing?.archived)} testID="habit-more">
        <Field label={ctx.t('edit.icon')}>
          <Row wrap>
            {ICONS.map((name) => {
              const selected = icon === name;
              return (
                // Come un Chip, ma con la sola icona: un secondo tocco la toglie.
                <Pressable
                  key={name}
                  onPress={() => setIcon(selected ? undefined : name)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={name}
                  testID={`habit-icon-${name}`}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? ctx.color : theme.colors.cardAlt,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Icon name={name} size={22} color={selected ? theme.colors.onPrimary : theme.colors.text} />
                </Pressable>
              );
            })}
          </Row>
        </Field>
        {existing ? (
          <SwitchRow label={ctx.t('edit.paused')} description={ctx.t('edit.pausedHint')} value={archived} onChange={setArchived} testID="habit-paused" />
        ) : null}
      </Disclosure>
    </Screen>
  );
};
