import { addDays, endOfMonth, startOfMonth } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useCore, useCoreVersion, useLang, useT } from '../react';
import { formatDate, fromDateKey, timeOf, toDateKey, todayKey } from '../time';
import { Button, Card, EmptyState, Icon, Row, Screen, Section, Txt } from '../ui/components';
import { MonthGrid } from '../ui/pickers';
import { alpha, space, toneColor, useTheme } from '../ui/theme';

/** Calendario condiviso: ogni modulo vi porta scadenze, appuntamenti e promemoria. */
export function CalendarScreen() {
  const core = useCore();
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  const version = useCoreVersion();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const initial = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : todayKey();
  const [month, setMonth] = useState(() => fromDateKey(initial));
  const [selected, setSelected] = useState(initial);

  const events = useMemo(() => {
    // Una settimana di margine: la griglia mostra anche i giorni dei mesi vicini.
    return core.calendarEvents(addDays(startOfMonth(month), -7), addDays(endOfMonth(month), 8));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, month, version]);

  const markers = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const e of events) {
      if (e.marker === false) continue;
      const key = toDateKey(e.at);
      const color = e.color;
      const list = (out[key] ??= []);
      if (!list.includes(color)) list.push(color);
    }
    return out;
  }, [events]);

  const dayEvents = events.filter((e) => toDateKey(e.at) === selected);
  const isToday = selected === todayKey();

  return (
    <Screen
      title={t('calendar.title')}
      headerRight={
        isToday ? null : (
          <Button
            label={t('pickers.today')}
            small
            variant="secondary"
            onPress={() => {
              setSelected(todayKey());
              setMonth(new Date());
            }}
          />
        )
      }
    >
      <Card>
        <MonthGrid month={month} onMonthChange={setMonth} selected={selected} onSelect={setSelected} markers={markers} />
      </Card>
      <Section title={formatDate(fromDateKey(selected), lang, 'EEEE d MMMM')}>
        {dayEvents.length === 0 ? (
          <EmptyState icon="calendar-clear-outline" title={t('calendar.empty')} />
        ) : (
          dayEvents.map((e) => {
            const color = e.tone && e.tone !== 'normal' ? toneColor(theme, e.tone) : e.color;
            return (
              <Card key={`${e.moduleId}:${e.id}`} onPress={e.onPress} style={{ paddingVertical: space.md }} testID="calendar-event">
                <Row gap={space.md}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: alpha(color, 0.15),
                    }}
                  >
                    <Icon name={e.done ? 'checkmark' : (e.icon ?? 'ellipse')} size={18} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt
                      color={e.done ? theme.colors.faint : theme.colors.text}
                      style={e.done ? { textDecorationLine: 'line-through' } : undefined}
                    >
                      {e.title}
                    </Txt>
                    {e.subtitle ? (
                      <Txt variant="small" muted>
                        {e.subtitle}
                      </Txt>
                    ) : null}
                  </View>
                  <Txt variant="small" muted>
                    {e.allDay ? t('calendar.allDay') : timeOf(e.at)}
                  </Txt>
                </Row>
              </Card>
            );
          })
        )}
      </Section>
    </Screen>
  );
}
