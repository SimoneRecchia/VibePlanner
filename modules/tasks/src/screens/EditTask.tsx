import { useState } from 'react';
import { View } from 'react-native';

import {
  atTime,
  Button,
  Card,
  Checkbox,
  Choice,
  DateField,
  Disclosure,
  Field,
  formatDay,
  fromDateKey,
  IconButton,
  Input,
  newId,
  Row,
  Screen,
  Section,
  timeOf,
  TimeField,
  toDateKey,
  Txt,
  useCore,
  useModule,
  useTheme,
  type Doc,
  type ModuleScreen,
} from '@vibeplanner/core';

import { tasksApi } from '../api';
import { scoreTask } from '../logic/score';
import { DURATIONS, type Duration, type Priority, type Repeat, type Step, type Task } from '../logic/types';

type RepeatChoice = 'none' | Repeat['unit'];

export const EditTaskScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const core = useCore();
  const theme = useTheme();
  const api = tasksApi(ctx);
  const existing = params.id ? api.col.get(params.id) : undefined;

  const [title, setTitle] = useState(existing?.title ?? params.title ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [due, setDue] = useState(existing?.due ?? params.due);
  const [dueTime, setDueTime] = useState(existing?.dueTime);
  const [start, setStart] = useState(existing?.start);
  const [plannedDay, setPlannedDay] = useState(existing?.planned ? toDateKey(existing.planned) : undefined);
  const [plannedTime, setPlannedTime] = useState(existing?.planned ? timeOf(existing.planned) : undefined);
  const [duration, setDuration] = useState<Duration>(existing?.duration ?? 's');
  const [priority, setPriority] = useState<Priority>(existing?.priority ?? 2);
  const [steps, setSteps] = useState<Step[]>(existing?.steps ?? []);
  const [stepDraft, setStepDraft] = useState('');
  const [repeat, setRepeat] = useState<RepeatChoice>(existing?.repeat?.unit ?? 'none');
  const [error, setError] = useState(false);

  const draft: Task = {
    title: title.trim(),
    notes: notes.trim() || undefined,
    due,
    dueTime: due ? dueTime : undefined,
    start,
    planned: plannedDay ? atTime(plannedDay, plannedTime ?? '09:00') : undefined,
    duration,
    priority,
    steps: steps.length ? steps : undefined,
    repeat: repeat === 'none' ? undefined : { every: 1, unit: repeat },
    done: existing?.done ?? false,
    doneAt: existing?.doneAt,
    external: existing?.external,
  };

  // Anteprima di ciò che l'app ne ricaverà: entro quando conviene iniziare.
  const now = Date.now();
  const preview = due
    ? scoreTask({ ...draft, id: 'draft', createdAt: existing?.createdAt ?? now, updatedAt: now } as Doc<Task>, now, api.focusMin())
    : undefined;
  const insight =
    preview && preview.slack !== undefined && !draft.done && duration !== 'xs' && duration !== 's'
      ? preview.slack < 0
        ? { text: ctx.t('edit.insightRisk', { effort: api.effortLabel(draft) }), warn: true }
        : preview.latestStart
          ? {
              text: ctx.t('edit.insightStart', {
                effort: api.effortLabel(draft),
                day: formatDay(fromDateKey(preview.latestStart), ctx.lang()).toLowerCase(),
              }),
              warn: preview.latestStart <= toDateKey(now),
            }
          : undefined
      : undefined;

  // Azioni offerte dagli altri moduli per questo impegno (es. "fare la spesa" → apri la lista).
  const related = existing ? ctx.related(existing.title) : [];

  const addStep = () => {
    const text = stepDraft.trim();
    if (!text) return;
    setSteps([...steps, { id: newId(), title: text, done: false }]);
    setStepDraft('');
  };

  const save = () => {
    if (!draft.title) {
      setError(true);
      return;
    }
    if (existing) api.col.update(existing.id, draft);
    else api.col.insert(draft);
    ctx.nav.back();
  };

  return (
    <Screen
      title={ctx.t(existing ? 'edit.editTitle' : 'edit.newTitle')}
      footer={<Button label={core.t('common.save')} onPress={save} testID="task-save" />}
      headerRight={
        existing ? (
          <IconButton
            icon="trash-outline"
            label={ctx.t('edit.delete')}
            color={theme.colors.danger}
            onPress={() => {
              api.col.remove(existing.id);
              ctx.nav.back();
            }}
            testID="task-delete"
          />
        ) : undefined
      }
    >
      {existing?.external ? (
        <Txt variant="small" muted>
          {ctx.t('edit.fromModule', {
            name: core.isAvailable(existing.external.source) ? core.moduleName(existing.external.source) : existing.external.source,
          })}
        </Txt>
      ) : null}

      <Field label={ctx.t('edit.title')} hint={error && !draft.title ? ctx.t('edit.missingTitle') : undefined}>
        <Input value={title} onChangeText={setTitle} placeholder={ctx.t('edit.titlePlaceholder')} autoFocus={!existing} testID="task-title" />
      </Field>

      <Field label={ctx.t('edit.duration')}>
        <Choice
          value={duration}
          options={DURATIONS.map((d) => ({ value: d, label: ctx.t(`duration.${d}`) }))}
          onChange={setDuration}
          color={theme.colors.primary}
          testID="task-duration"
        />
      </Field>

      <Field label={ctx.t('edit.priority')}>
        <Choice<Priority>
          value={priority}
          options={([1, 2, 3] as Priority[]).map((p) => ({ value: p, label: ctx.t(`priority.${p}`) }))}
          onChange={setPriority}
          testID="task-priority"
        />
      </Field>

      <Field label={ctx.t('edit.due')}>
        <Row>
          <View style={{ flex: 3 }}>
            <DateField value={due} onChange={setDue} testID="task-due" />
          </View>
          {due ? (
            <View style={{ flex: 2 }}>
              <TimeField value={dueTime} onChange={setDueTime} placeholder={ctx.t('edit.dueTime')} clearable />
            </View>
          ) : null}
        </Row>
      </Field>

      {insight ? (
        <Card accent={insight.warn ? theme.colors.warning : theme.colors.info} testID="task-insight">
          <Txt variant="small">{insight.text}</Txt>
        </Card>
      ) : null}

      {related.length ? (
        <Row wrap>
          {related.map((action) => (
            <Button key={action.label} label={action.label} icon={action.icon} small variant="secondary" onPress={action.run} />
          ))}
        </Row>
      ) : null}

      <Disclosure
        title={ctx.t('edit.more')}
        summary={ctx.t('edit.moreHint')}
        initiallyOpen={!!(existing?.planned || existing?.steps?.length || existing?.start || existing?.repeat || existing?.notes)}
        testID="task-more"
      >
        <Field label={ctx.t('edit.planned')} hint={ctx.t('edit.plannedHint')}>
          <Row>
            <View style={{ flex: 3 }}>
              <DateField value={plannedDay} onChange={setPlannedDay} testID="task-planned" />
            </View>
            {plannedDay ? (
              <View style={{ flex: 2 }}>
                <TimeField value={plannedTime ?? '09:00'} onChange={(v) => setPlannedTime(v ?? '09:00')} />
              </View>
            ) : null}
          </Row>
        </Field>

        <Section title={ctx.t('edit.steps')}>
          {steps.map((step) => (
            <Row key={step.id} gap={12}>
              <Checkbox
                checked={step.done}
                label={step.title}
                onToggle={() => setSteps(steps.map((s) => (s.id === step.id ? { ...s, done: !s.done } : s)))}
              />
              <Txt style={{ flex: 1 }}>{step.title}</Txt>
              <IconButton icon="close" label={core.t('common.delete')} onPress={() => setSteps(steps.filter((s) => s.id !== step.id))} />
            </Row>
          ))}
          <Row>
            <Input
              style={{ flex: 1 }}
              value={stepDraft}
              onChangeText={setStepDraft}
              placeholder={ctx.t('edit.stepPlaceholder')}
              onSubmitEditing={addStep}
              submitBehavior="submit"
              testID="task-step"
            />
            <IconButton icon="add-circle" label={core.t('common.add')} onPress={addStep} color={theme.colors.primary} testID="task-step-add" />
          </Row>
          {steps.length === 0 && (duration === 'l' || duration === 'xl') ? (
            <Txt variant="small" muted>
              {ctx.t('edit.stepsHint')}
            </Txt>
          ) : null}
        </Section>

        <Field label={ctx.t('edit.start')} hint={ctx.t('edit.startHint')}>
          <DateField value={start} onChange={setStart} />
        </Field>

        <Field label={ctx.t('edit.repeat')}>
          <Choice<RepeatChoice>
            value={repeat}
            options={(['none', 'day', 'week', 'month'] as RepeatChoice[]).map((r) => ({ value: r, label: ctx.t(`repeat.${r}`) }))}
            onChange={setRepeat}
          />
        </Field>

        <Field label={ctx.t('edit.notes')}>
          <Input value={notes} onChangeText={setNotes} multiline />
        </Field>
      </Disclosure>
    </Screen>
  );
};
