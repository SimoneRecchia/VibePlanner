import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useLang, useT } from '../react';
import { addDaysKey, formatDate, formatDay, fromDateKey, toDateKey, todayKey, type DateKey } from '../time';
import { Chip, Icon, IconButton, Row, Sheet, Stepper, Txt } from './components';
import { alpha, radius, space, useTheme } from './theme';

/** Griglia di un mese (settimana da lunedì) con selezione e pallini colorati sui giorni. */
export function MonthGrid(props: {
  month: Date;
  onMonthChange: (month: Date) => void;
  selected?: DateKey;
  onSelect: (day: DateKey) => void;
  /** Colori dei pallini per giorno. */
  markers?: Record<DateKey, string[]>;
}) {
  const theme = useTheme();
  const lang = useLang();
  const t = useT();
  const first = startOfMonth(props.month);
  const days = eachDayOfInterval({
    start: startOfWeek(first, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(first), { weekStartsOn: 1 }),
  });
  const today = todayKey();
  return (
    <View style={{ gap: space.sm }}>
      <Row>
        <IconButton icon="chevron-back" label={t('calendar.prevMonth')} onPress={() => props.onMonthChange(addMonths(first, -1))} />
        <Txt variant="h3" style={{ flex: 1, textAlign: 'center', textTransform: 'capitalize' }}>
          {formatDate(first, lang, 'LLLL yyyy')}
        </Txt>
        <IconButton icon="chevron-forward" label={t('calendar.nextMonth')} onPress={() => props.onMonthChange(addMonths(first, 1))} />
      </Row>
      <View style={{ flexDirection: 'row' }}>
        {days.slice(0, 7).map((d) => (
          <Text
            key={d.getTime()}
            style={{ flex: 1, textAlign: 'center', color: theme.colors.faint, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}
          >
            {formatDate(d, lang, 'EEEEEE')}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {days.map((d) => {
          const key = toDateKey(d);
          const selected = key === props.selected;
          const inMonth = isSameMonth(d, first);
          const dots = props.markers?.[key] ?? [];
          return (
            <Pressable
              key={key}
              onPress={() => props.onSelect(key)}
              testID={`day-${key}`}
              accessibilityLabel={formatDate(d, lang, 'd MMMM yyyy')}
              style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? theme.colors.primary : key === today ? alpha(theme.colors.primary, 0.14) : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: key === today || selected ? '700' : '500',
                    color: selected ? theme.colors.onPrimary : inMonth ? theme.colors.text : theme.colors.faint,
                  }}
                >
                  {d.getDate()}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 1 }}>
                {dots.slice(0, 3).map((c, i) => (
                  <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c }} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function FieldButton(props: { icon: 'calendar-outline' | 'time-outline'; text: string; placeholder: boolean; onPress: () => void; onClear?: () => void; testID?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        backgroundColor: theme.colors.card,
        borderRadius: radius.md,
        borderWidth: 0.5,
        borderColor: theme.colors.border,
        paddingHorizontal: space.md,
        paddingVertical: 12,
      }}
    >
      <Icon name={props.icon} size={18} color={theme.colors.muted} />
      <Text style={{ flex: 1, fontSize: 16, color: props.placeholder ? theme.colors.faint : theme.colors.text }}>{props.text}</Text>
      {props.onClear ? (
        <Pressable onPress={props.onClear} hitSlop={10} accessibilityLabel="Cancella">
          <Icon name="close-circle" size={18} color={theme.colors.faint} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/** Campo data: tocchi rapidi (oggi, domani, tra una settimana) più calendario. */
export function DateField(props: {
  value?: DateKey;
  onChange: (value: DateKey | undefined) => void;
  placeholder?: string;
  clearable?: boolean;
  testID?: string;
}) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => (props.value ? fromDateKey(props.value) : new Date()));
  const today = todayKey();
  const pick = (key: DateKey | undefined) => {
    props.onChange(key);
    setOpen(false);
  };
  return (
    <>
      <FieldButton
        icon="calendar-outline"
        text={props.value ? formatDay(fromDateKey(props.value), lang) : (props.placeholder ?? t('pickers.noDate'))}
        placeholder={!props.value}
        testID={props.testID}
        onPress={() => {
          setMonth(props.value ? fromDateKey(props.value) : new Date());
          setOpen(true);
        }}
        onClear={props.value && props.clearable !== false ? () => props.onChange(undefined) : undefined}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('pickers.pickDate')}>
        <Row wrap>
          <Chip label={t('pickers.today')} onPress={() => pick(today)} testID="date-today" />
          <Chip label={t('pickers.tomorrow')} onPress={() => pick(addDaysKey(today, 1))} testID="date-tomorrow" />
          <Chip label={t('pickers.inAWeek')} onPress={() => pick(addDaysKey(today, 7))} testID="date-week" />
          {props.clearable !== false ? <Chip label={t('pickers.none')} onPress={() => pick(undefined)} /> : null}
        </Row>
        <MonthGrid month={month} onMonthChange={setMonth} selected={props.value} onSelect={pick} />
      </Sheet>
    </>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Campo orario "HH:mm". */
export function TimeField(props: {
  value?: string;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  clearable?: boolean;
  testID?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [h, m] = (props.value ?? '09:00').split(':').map(Number);
  const set = (hh: number, mm: number) => props.onChange(`${pad((hh + 24) % 24)}:${pad((mm + 60) % 60)}`);
  return (
    <>
      <FieldButton
        icon="time-outline"
        text={props.value ?? props.placeholder ?? t('pickers.noTime')}
        placeholder={!props.value}
        testID={props.testID}
        onPress={() => {
          if (!props.value) props.onChange('09:00');
          setOpen(true);
        }}
        onClear={props.value && props.clearable ? () => props.onChange(undefined) : undefined}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('pickers.pickTime')}>
        <Row style={{ justifyContent: 'center' }} gap={space.lg}>
          <Stepper value={h} onChange={(v) => set(v, m)} min={-1} max={24} format={pad} testID="time-hour" />
          <Txt variant="h2">:</Txt>
          <Stepper value={m} onChange={(v) => set(h, v)} min={-5} max={60} step={5} format={pad} testID="time-minute" />
        </Row>
        <Row wrap style={{ justifyContent: 'center' }}>
          {['07:00', '08:00', '13:00', '18:00', '20:00', '22:00'].map((preset) => (
            <Chip key={preset} label={preset} selected={preset === props.value} onPress={() => props.onChange(preset)} />
          ))}
        </Row>
        <Chip label={t('common.done')} onPress={() => setOpen(false)} selected />
      </Sheet>
    </>
  );
}
