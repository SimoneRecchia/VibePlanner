import { useState } from 'react';

import {
  Button,
  Choice,
  DateField,
  Disclosure,
  Field,
  IconButton,
  Input,
  Screen,
  useModule,
  useT,
  useTheme,
  type DateKey,
  type ModuleScreen,
} from '@vibeplanner/core';

import { deadlinesApi } from '../api';
import { KINDS, presetOf, type Deadline, type Kind, type Repeat } from '../logic/types';

/** Le ripetizioni proposte (la prima è "mai") e i giorni di preavviso tra cui scegliere. */
const REPEATS: (Repeat | undefined)[] = [
  undefined,
  { every: 1, unit: 'month' },
  { every: 3, unit: 'month' },
  { every: 6, unit: 'month' },
  { every: 1, unit: 'year' },
  { every: 2, unit: 'year' },
];
const NOTICES = [1, 3, 7, 14, 30, 60];

const repeatKey = (repeat: Repeat | undefined) => (repeat ? `${repeat.every}${repeat.unit}` : 'none');
const isDateKey = (value: string | undefined): value is DateKey => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

export const EditDeadlineScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const t = useT();
  const theme = useTheme();
  const api = deadlinesApi(ctx);
  const existing = params.id ? api.col.get(params.id) : undefined;
  const startKind: Kind = existing?.kind ?? (KINDS.includes(params.kind as Kind) ? (params.kind as Kind) : 'other');

  const [title, setTitle] = useState(existing?.title ?? params.title ?? '');
  const [kind, setKind] = useState<Kind>(startKind);
  const [date, setDate] = useState<DateKey | undefined>(existing?.date ?? (isDateKey(params.date) ? params.date : undefined));
  const [repeat, setRepeat] = useState<Repeat | undefined>(existing ? existing.repeat : presetOf(startKind).repeat);
  const [notice, setNotice] = useState(existing?.notice ?? presetOf(startKind).notice);
  const [amount, setAmount] = useState(existing?.amount ? String(existing.amount).replace('.', ctx.lang() === 'it' ? ',' : '.') : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  // Ciò che l'utente ha scelto a mano non viene più toccato quando cambia il tipo.
  const [chosen, setChosen] = useState({ repeat: false, notice: false });
  const [error, setError] = useState(false);

  const changeKind = (next: Kind) => {
    setKind(next);
    // Su una scadenza nuova il tipo porta con sé la ripetizione e il preavviso più comuni.
    if (existing) return;
    if (!chosen.repeat) setRepeat(presetOf(next).repeat);
    if (!chosen.notice) setNotice(presetOf(next).notice);
  };

  // Oltre alle scelte fisse restano visibili il valore attuale e quello tipico del tipo (es. 5 giorni per le bollette).
  const repeats = [...REPEATS, existing?.repeat].filter((r, i, all) => all.findIndex((x) => repeatKey(x) === repeatKey(r)) === i);
  const notices = [...new Set([...NOTICES, presetOf(kind).notice, existing?.notice ?? notice, notice])].sort((a, b) => a - b);

  const amountValue = Number(amount.trim().replace(',', '.'));
  const cleanTitle = title.trim();

  const save = () => {
    if (!cleanTitle || !date) {
      setError(true);
      return;
    }
    const data: Deadline = {
      title: cleanTitle,
      kind,
      date,
      repeat,
      notice,
      amount: amountValue > 0 ? Math.round(amountValue * 100) / 100 : undefined,
      notes: notes.trim() || undefined,
      // "Fatta" vale solo per le scadenze che non si ripetono.
      done: repeat ? undefined : existing?.done,
      doneAt: repeat ? undefined : existing?.doneAt,
    };
    if (existing) api.save(existing.id, data);
    else api.add(data);
    ctx.nav.back();
  };

  return (
    <Screen
      title={ctx.t(existing ? 'edit.editTitle' : 'edit.newTitle')}
      footer={<Button label={t('common.save')} onPress={save} testID="deadline-save" />}
      headerRight={
        existing ? (
          <>
            {existing.done ? null : (
              <IconButton
                icon="checkmark-circle-outline"
                label={ctx.t('edit.done')}
                onPress={() => {
                  api.complete(existing.id);
                  ctx.nav.back();
                }}
                testID="deadline-done"
              />
            )}
            <IconButton
              icon="trash-outline"
              label={ctx.t('edit.delete')}
              color={theme.colors.danger}
              onPress={() => {
                api.remove(existing.id);
                ctx.nav.back();
              }}
              testID="deadline-delete"
            />
          </>
        ) : undefined
      }
    >
      <Field label={ctx.t('edit.title')} hint={error && !cleanTitle ? ctx.t('edit.missingTitle') : undefined}>
        <Input
          value={title}
          onChangeText={setTitle}
          placeholder={ctx.t('edit.titlePlaceholder')}
          autoFocus={!existing && !params.title}
          testID="deadline-title"
        />
      </Field>

      <Field label={ctx.t('edit.kind')}>
        <Choice<Kind>
          value={kind}
          options={KINDS.map((k) => ({ value: k, label: ctx.t(`kinds.${k}`), icon: presetOf(k).icon }))}
          onChange={changeKind}
          testID="deadline-kind"
        />
      </Field>

      <Field label={ctx.t('edit.date')} hint={error && !date ? ctx.t('edit.missingDate') : undefined}>
        <DateField value={date} onChange={setDate} placeholder={ctx.t('edit.datePlaceholder')} clearable={false} testID="deadline-date" />
      </Field>

      <Field label={ctx.t('edit.repeat')}>
        <Choice
          value={repeatKey(repeat)}
          options={repeats.map((r) => ({ value: repeatKey(r), label: api.repeatLabel(r) }))}
          onChange={(key) => {
            setRepeat(repeats.find((r) => repeatKey(r) === key));
            setChosen({ ...chosen, repeat: true });
          }}
          testID="deadline-repeat"
        />
      </Field>

      <Field label={ctx.t('edit.notice')} hint={ctx.t('edit.noticeHint')}>
        <Choice
          value={notice}
          options={notices.map((days) => ({ value: days, label: ctx.t('notice.days', { count: days }) }))}
          onChange={(days) => {
            setNotice(days);
            setChosen({ ...chosen, notice: true });
          }}
          testID="deadline-notice"
        />
      </Field>

      <Disclosure
        title={ctx.t('edit.more')}
        summary={ctx.t('edit.moreHint')}
        initiallyOpen={!!(existing?.amount || existing?.notes)}
        testID="deadline-more"
      >
        <Field label={ctx.t('edit.amount')}>
          <Input
            value={amount}
            onChangeText={setAmount}
            placeholder={ctx.t('edit.amountPlaceholder')}
            keyboardType="decimal-pad"
            testID="deadline-amount"
          />
        </Field>

        <Field label={ctx.t('edit.notes')}>
          <Input value={notes} onChangeText={setNotes} multiline testID="deadline-notes" />
        </Field>
      </Disclosure>
    </Screen>
  );
};
