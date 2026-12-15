import { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Choice,
  DateField,
  Field,
  formatDay,
  fromDateKey,
  IconButton,
  Input,
  ListRow,
  Row,
  Screen,
  Section,
  Sheet,
  Stepper,
  SwitchRow,
  TimeField,
  todayKey,
  Txt,
  useCore,
  useModule,
  useTheme,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pillsApi } from '../api';
import { packagingDetail, shortDetail, type DrugPackage } from '../logic/drugdb';
import { UNIT_KINDS } from '../logic/package';
import { dailyRate } from '../logic/schedule';
import { activeBatches, autoLeadDays, forecast, nextExpiry } from '../logic/stock';
import type { Dose, Medicine, Schedule, ScheduleKind, Supply, UnitKind } from '../logic/types';
import { formatExpiry, parseExpiry, titleCase } from '../scan';
import { NumberInput, toNumber } from './parts';

const KINDS: ScheduleKind[] = ['daily', 'weekly', 'interval', 'monthly', 'cycle', 'asNeeded'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];

function nextTime(doses: Dose[]): string {
  if (!doses.length) return '08:00';
  if (doses.length === 1) return doses[0].time < '14:00' ? '20:00' : '08:00';
  const last = [...doses].sort((a, b) => a.time.localeCompare(b.time)).at(-1)!;
  return `${String((Number(last.time.slice(0, 2)) + 4) % 24).padStart(2, '0')}:${last.time.slice(3)}`;
}

export const EditMedicineScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const core = useCore();
  const theme = useTheme();
  const api = pillsApi(ctx);
  const [existing] = useState(() => (params.id ? api.meds.get(params.id) : undefined));
  const [initialStock] = useState(() => (existing ? api.forecast(existing).stock : toNumber(params.stock ?? '')));
  const old = existing?.schedule;

  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [detail, setDetail] = useState(existing?.detail ?? '');
  const [unit, setUnit] = useState<UnitKind>(existing?.unit ?? 'tablet');
  const [packageSize, setPackageSize] = useState(existing?.packageSize ? String(existing.packageSize) : '');
  const [stock, setStock] = useState(initialStock !== undefined ? String(initialStock) : '');
  const [kind, setKind] = useState<ScheduleKind>(old?.kind ?? 'daily');
  const [doses, setDoses] = useState<Dose[]>(old && old.doses.length ? old.doses : [{ time: '08:00', qty: 1 }]);
  const [weekdays, setWeekdays] = useState<number[]>(old?.kind === 'weekly' ? old.weekdays : [1, 3, 5]);
  const [every, setEvery] = useState(old?.kind === 'interval' ? old.every : 2);
  const [anchor, setAnchor] = useState(old?.kind === 'interval' || old?.kind === 'cycle' ? old.anchor : todayKey());
  const [monthDay, setMonthDay] = useState(old?.kind === 'monthly' ? old.day : new Date().getDate());
  const [on, setOn] = useState(old?.kind === 'cycle' ? old.on : 21);
  const [off, setOff] = useState(old?.kind === 'cycle' ? old.off : 7);
  const [perWeek, setPerWeek] = useState(old?.kind === 'asNeeded' && old.perWeek ? String(old.perWeek) : '');
  const [remindIntake, setRemindIntake] = useState(existing?.remindIntake ?? true);
  const [leadAuto, setLeadAuto] = useState(existing?.leadDays === undefined);
  const [leadDays, setLeadDays] = useState(existing?.leadDays ?? 5);
  const [expiry, setExpiry] = useState(() => formatExpiry(existing ? nextExpiry(existing.batches, initialStock ?? 0)?.date : undefined));
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [paused, setPaused] = useState(existing?.paused ?? false);
  const [error, setError] = useState(false);

  // Collegamento alla banca dati
  const [link, setLink] = useState<{ aic?: string; ingredient?: string; holder?: string; holderCode?: string; supply?: Supply }>({
    aic: existing?.aic,
    ingredient: existing?.ingredient,
    holder: existing?.holder,
    holderCode: existing?.holderCode,
    supply: existing?.supply,
  });
  // Arrivando dall'aggiunta rapida il nome c'è già: si cerca subito nella banca dati.
  const [typed, setTyped] = useState(!existing && !!params.name);
  const [suggestions, setSuggestions] = useState<[string, string][]>([]);
  const [packages, setPackages] = useState<DrugPackage[] | null>(null);

  useEffect(() => {
    if (!typed || link.aic || name.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => void api.db.search(name).then((found) => alive && setSuggestions(found)), 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [api, name, typed, link.aic]);

  const choosePackage = (p: DrugPackage) => {
    setName(titleCase(p.name));
    setDetail(shortDetail(p.description));
    setUnit(p.unit);
    setPackageSize(String(p.units));
    if (!stock) setStock(String(p.units));
    setLink({ aic: p.aic, ingredient: p.ingredient ? titleCase(p.ingredient) : undefined, holder: p.holder || undefined, holderCode: p.holderCode || undefined, supply: p.supply });
    setPackages(null);
    setSuggestions([]);
  };

  const schedule: Schedule =
    kind === 'daily'
      ? { kind, doses }
      : kind === 'weekly'
        ? { kind, doses, weekdays }
        : kind === 'interval'
          ? { kind, doses, every, anchor }
          : kind === 'monthly'
            ? { kind, doses, day: monthDay }
            : kind === 'cycle'
              ? { kind, doses, on, off, anchor }
              : { kind, doses: [], perWeek: toNumber(perWeek) ?? 0 };

  const now = Date.now();
  const stockValue = toNumber(stock) ?? 0;
  const packValue = toNumber(packageSize) || undefined;
  const autoLead = autoLeadDays({ rate: dailyRate(schedule), packUnits: packValue ?? stockValue, supply: link.supply, shortage: !!existing?.shortage });
  const draft: Medicine = {
    name: name.trim(),
    detail: detail.trim() || undefined,
    unit,
    packageSize: packValue,
    schedule,
    stock: stockValue,
    stockAt: now,
    leadDays: leadAuto ? undefined : leadDays,
    remindIntake: kind !== 'asNeeded' && remindIntake,
    notes: notes.trim() || undefined,
    paused: paused || undefined,
    ...link,
  };
  const preview = paused ? undefined : forecast(draft, [], now, api.mode(), { shortage: !!existing?.shortage });
  const day = (ts: number | Date) => formatDay(ts, ctx.lang(), now).toLowerCase();

  const save = () => {
    if (!draft.name) {
      setError(true);
      return;
    }
    const date = parseExpiry(expiry);
    if (existing) {
      const recount =
        stockValue !== initialStock || JSON.stringify(schedule) !== JSON.stringify(existing.schedule) || !!paused !== !!existing.paused;
      // Se cambia il modo di prenderla, il conteggio riparte da adesso con la nuova regola.
      const base = recount ? draft : { ...draft, stock: existing.stock, stockAt: existing.stockAt };
      const current = nextExpiry(existing.batches, stockValue)?.date;
      const batches = date && date !== current ? [{ date, units: stockValue }] : !expiry.trim() ? [] : activeBatches(existing.batches, stockValue);
      api.meds.update(existing.id, { ...base, batches: batches.length ? batches : undefined, barcodes: existing.barcodes });
    } else {
      api.create({ ...draft, batches: date ? [{ date, units: stockValue }] : undefined, barcodes: params.barcode ? [params.barcode] : undefined });
    }
    if (link.aic) ctx.events.emit('pills.linked');
    ctx.nav.back();
  };

  const qty = (n: number) => (ctx.lang() === 'it' ? String(n).replace('.', ',') : String(n));

  return (
    <Screen
      title={ctx.t(existing ? 'edit.editTitle' : 'edit.newTitle')}
      footer={<Button label={core.t('common.save')} onPress={save} testID="med-save" />}
      headerRight={
        existing ? (
          <IconButton
            icon="trash-outline"
            label={ctx.t('edit.delete')}
            color={theme.colors.danger}
            testID="med-delete"
            onPress={() => {
              api.remove(existing.id);
              ctx.nav.replace('home');
            }}
          />
        ) : undefined
      }
    >
      {params.fresh === '1' ? (
        <Card accent={theme.colors.info}>
          <Txt variant="small">{ctx.t('edit.setSchedule')}</Txt>
        </Card>
      ) : null}

      <Field label={ctx.t('edit.name')} hint={error && !draft.name ? ctx.t('edit.missingName') : undefined}>
        <Input
          value={name}
          onChangeText={(text) => {
            setName(text);
            setTyped(true);
          }}
          placeholder={ctx.t('edit.namePlaceholder')}
          autoFocus={!existing && !params.barcode}
          autoCorrect={false}
          testID="med-name"
        />
      </Field>
      {suggestions.length ? (
        <Card testID="med-suggestions">
          {suggestions.map(([label, code]) => (
            <ListRow
              key={label + code}
              icon="search-outline"
              title={titleCase(label)}
              onPress={() => void api.db.packagesOf(code).then((list) => setPackages(list))}
              testID={`med-suggestion-${code}`}
            />
          ))}
        </Card>
      ) : null}
      {link.aic ? (
        <Row>
          <Txt variant="small" muted style={{ flex: 1 }}>
            {ctx.t('edit.fromDb')} · AIC {link.aic}
          </Txt>
          <Button small variant="ghost" label={ctx.t('edit.unlink')} onPress={() => setLink({})} />
        </Row>
      ) : null}

      <Field label={ctx.t('edit.detail')}>
        <Input value={detail} onChangeText={setDetail} placeholder={ctx.t('edit.detailPlaceholder')} />
      </Field>

      <Field label={ctx.t('edit.unit')}>
        <Choice value={unit} options={UNIT_KINDS.map((u) => ({ value: u, label: ctx.t(`units.${u}`, { count: 2 }) }))} onChange={setUnit} />
      </Field>

      <Row>
        <View style={{ flex: 1 }}>
          <Field label={ctx.t('edit.stock')}>
            <NumberInput value={stock} onChange={setStock} placeholder="0" testID="med-stock-input" />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label={ctx.t('edit.packageSize')}>
            <NumberInput value={packageSize} onChange={setPackageSize} placeholder="30" testID="med-pack-input" />
          </Field>
        </View>
      </Row>

      <Section title={ctx.t('edit.scheduleTitle')}>
        <Choice value={kind} options={KINDS.map((k) => ({ value: k, label: ctx.t(`schedule.${k}`) }))} onChange={setKind} testID="med-kind" />

        {kind === 'weekly' ? (
          <Row wrap>
            {WEEK.map((d) => (
              <Chip
                key={d}
                label={ctx.t(`weekdays.${d}`)}
                selected={weekdays.includes(d)}
                onPress={() => setWeekdays(weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d])}
              />
            ))}
          </Row>
        ) : null}
        {kind === 'interval' ? (
          <Field label={ctx.t('edit.every')}>
            <Stepper value={every} onChange={setEvery} min={2} max={180} testID="med-every" />
          </Field>
        ) : null}
        {kind === 'monthly' ? (
          <Field label={ctx.t('edit.monthDay')}>
            <Stepper value={monthDay} onChange={setMonthDay} min={1} max={31} testID="med-month-day" />
          </Field>
        ) : null}
        {kind === 'cycle' ? (
          <Row>
            <View style={{ flex: 1 }}>
              <Field label={ctx.t('edit.daysOn')}>
                <Stepper value={on} onChange={setOn} min={1} max={180} />
              </Field>
            </View>
            <View style={{ flex: 1 }}>
              <Field label={ctx.t('edit.daysOff')}>
                <Stepper value={off} onChange={setOff} min={1} max={180} />
              </Field>
            </View>
          </Row>
        ) : null}
        {kind === 'interval' || kind === 'cycle' ? (
          <Field label={ctx.t('edit.startingFrom')}>
            <DateField value={anchor} onChange={(v) => setAnchor(v ?? todayKey())} />
          </Field>
        ) : null}

        {kind === 'asNeeded' ? (
          <Field label={ctx.t('edit.perWeek')} hint={ctx.t('edit.perWeekHint')}>
            <NumberInput value={perWeek} onChange={setPerWeek} placeholder="0" testID="med-per-week" />
          </Field>
        ) : (
          <Field label={ctx.t('edit.doses')}>
            {doses.map((dose, i) => (
              <Row key={i} gap={12}>
                <View style={{ flex: 1 }}>
                  <TimeField value={dose.time} onChange={(v) => setDoses(doses.map((d, j) => (j === i ? { ...d, time: v ?? d.time } : d)))} />
                </View>
                <Stepper
                  value={dose.qty}
                  onChange={(v) => setDoses(doses.map((d, j) => (j === i ? { ...d, qty: v } : d)))}
                  min={0.25}
                  max={50}
                  step={dose.qty < 1 || (dose.qty * 2) % 2 !== 0 ? 0.25 : 0.5}
                  format={qty}
                  testID={`med-dose-${i}`}
                />
                {doses.length > 1 ? <IconButton icon="close" label={core.t('common.delete')} onPress={() => setDoses(doses.filter((_, j) => j !== i))} /> : null}
              </Row>
            ))}
            <Button small variant="ghost" icon="add" label={ctx.t('edit.addDose')} onPress={() => setDoses([...doses, { time: nextTime(doses), qty: 1 }])} testID="med-add-dose" />
          </Field>
        )}

        {kind !== 'asNeeded' ? (
          <SwitchRow label={ctx.t('edit.remind')} description={ctx.t('edit.remindHint')} value={remindIntake} onChange={setRemindIntake} testID="med-remind" />
        ) : null}
      </Section>

      {preview?.runOutAt ? (
        <Card accent={preview.status === 'ok' ? theme.colors.info : theme.colors.warning} testID="med-preview">
          <Txt variant="small">
            {ctx.t('edit.previewRunOut', { day: day(preview.runOutAt) })}{' '}
            {preview.reorderOn && preview.reorderOn > todayKey(now)
              ? ctx.t('edit.previewReorder', { day: day(fromDateKey(preview.reorderOn)) })
              : ctx.t('edit.previewNow')}
          </Txt>
        </Card>
      ) : null}

      <SwitchRow label={ctx.t('edit.leadAuto')} description={ctx.t('edit.leadAutoHint', { count: autoLead })} value={leadAuto} onChange={setLeadAuto} testID="med-lead-auto" />
      {leadAuto ? null : (
        <Field label={ctx.t('edit.leadDays')}>
          <Stepper value={leadDays} onChange={setLeadDays} min={1} max={60} testID="med-lead" />
        </Field>
      )}

      <Field label={ctx.t('edit.expiry')}>
        <Input value={expiry} onChangeText={setExpiry} placeholder="06/2028" keyboardType="numbers-and-punctuation" />
      </Field>
      <Field label={ctx.t('edit.notes')}>
        <Input value={notes} onChangeText={setNotes} placeholder={ctx.t('edit.notesPlaceholder')} multiline />
      </Field>
      {existing ? <SwitchRow label={ctx.t('edit.paused')} description={ctx.t('edit.pausedHint')} value={paused} onChange={setPaused} /> : null}

      <Sheet visible={packages !== null} onClose={() => setPackages(null)} title={ctx.t('edit.choosePackage')}>
        {(packages ?? []).slice(0, 80).map((p) => (
          <ListRow key={p.aic} title={shortDetail(p.description)} subtitle={[api.amount(p.units, p.unit), packagingDetail(p.description)].filter(Boolean).join(' · ')} onPress={() => choosePackage(p)} testID={`med-package-${p.aic}`} />
        ))}
      </Sheet>
    </Screen>
  );
};
