import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Owned } from '../core';
import type { PermissionState } from '../platform/notificationTypes';
import { useCore, useCoreVersion, useLang, useT } from '../react';
import { addDays, addDaysKey, formatDate, fromDateKey, startOfDay, toDateKey, todayKey } from '../time';
import type { NowItem } from '../types';
import { Button, Card, EmptyState, Fab, Icon, IconButton, IconTile, Row, Section, TabScreen, Txt } from '../ui/components';
import { alpha, radius, space, toneColor, useTheme } from '../ui/theme';
import { QuickAddSheet } from './QuickAddSheet';

const FOCUS_COUNT = 3;
const LATER_COUNT = 6;

/** Un riquadro per ogni servizio installato: nome, stato in due parole, un tocco per aprirlo. */
function ServicesRow() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  const now = new Date();
  const hasMore = core.catalogModules().some((d) => !core.isInstalled(d.manifest.id));
  // Due per riga: tutti i servizi si vedono insieme, senza scorrere di lato.
  const tile = {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {core.installedModules().map((def) => {
        const { id, icon, color } = def.manifest;
        const summary = core.summaryOf(id, now);
        return (
          <Pressable
            key={id}
            onPress={() => core.navigator.openModuleHome(id)}
            testID={`service-${id}`}
            accessibilityRole="button"
            style={({ pressed }) => [tile, pressed ? { opacity: 0.7 } : null]}
          >
            <IconTile icon={icon} color={color} size={36} />
            <View style={{ flex: 1 }}>
              <Txt variant="h3" numberOfLines={1}>
                {core.moduleName(id)}
              </Txt>
              <Txt
                variant="small"
                numberOfLines={1}
                color={summary?.tone && summary.tone !== 'normal' ? toneColor(theme, summary.tone) : theme.colors.muted}
              >
                {summary?.text ?? ' '}
              </Txt>
            </View>
          </Pressable>
        );
      })}
      {hasMore ? (
        <Pressable
          onPress={() => router.navigate('/more')}
          testID="service-more"
          accessibilityRole="button"
          style={({ pressed }) => [tile, { borderStyle: 'dashed', backgroundColor: 'transparent' }, pressed ? { opacity: 0.7 } : null]}
        >
          <IconTile icon="add" color={theme.colors.muted} size={36} />
          <Txt variant="h3" muted numberOfLines={1} style={{ flex: 1 }}>
            {t('today.addModule')}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

function itemColor(item: Owned<NowItem>, theme: ReturnType<typeof useTheme>) {
  return item.tone && item.tone !== 'normal' ? toneColor(theme, item.tone) : item.color;
}

function FocusCard(props: { item: Owned<NowItem>; index: number }) {
  const { item } = props;
  const core = useCore();
  const theme = useTheme();
  return (
    <Card accent={item.tone === 'danger' ? theme.colors.danger : item.color} onPress={item.onPress} testID={`now-focus-${props.index}`}>
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <IconTile icon={item.icon ?? 'ellipse-outline'} color={itemColor(item, theme)} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" color={item.color}>
            {core.moduleName(item.moduleId)}
          </Txt>
          <Txt variant="h3">{item.title}</Txt>
          {item.reason ? (
            <Txt variant="small" color={item.tone === 'danger' ? theme.colors.danger : theme.colors.muted}>
              {item.reason}
            </Txt>
          ) : null}
        </View>
      </Row>
      {item.primary || item.secondary?.length ? (
        <Row wrap style={{ marginTop: space.xs }}>
          {item.primary ? (
            <Button label={item.primary.label} icon={item.primary.icon} onPress={item.primary.run} small color={item.color} />
          ) : null}
          {item.secondary?.map((a) => (
            <Button key={a.label} label={a.label} icon={a.icon} onPress={a.run} small variant="secondary" color={item.color} />
          ))}
        </Row>
      ) : null}
    </Card>
  );
}

function CompactRow(props: { item: Owned<NowItem> }) {
  const { item } = props;
  const core = useCore();
  const theme = useTheme();
  return (
    <Card onPress={item.onPress} style={{ paddingVertical: space.md }}>
      <Row gap={space.md}>
        <IconTile icon={item.icon ?? 'ellipse-outline'} color={itemColor(item, theme)} size={34} />
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1}>{item.title}</Txt>
          <Txt variant="small" muted numberOfLines={1}>
            {[core.moduleName(item.moduleId), item.reason].filter(Boolean).join(' · ')}
          </Txt>
        </View>
        {item.primary ? (
          <IconButton icon={item.primary.icon ?? 'checkmark'} label={item.primary.label} onPress={item.primary.run} color={item.color} />
        ) : null}
      </Row>
    </Card>
  );
}

/** I prossimi sette giorni: un pallino per ogni servizio che ha qualcosa in quel giorno. */
function WeekStrip() {
  const core = useCore();
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  const today = todayKey();
  const from = startOfDay(new Date());
  const dots: Record<string, string[]> = {};
  for (const e of core.calendarEvents(from, addDays(from, 7))) {
    if (e.marker === false || e.done) continue;
    const list = (dots[toDateKey(e.at)] ??= []);
    if (!list.includes(e.color) && list.length < 3) list.push(e.color);
  }
  return (
    <Section
      title={t('today.week')}
      right={
        <Pressable onPress={() => core.navigator.openCalendar()} hitSlop={8} testID="open-calendar-link">
          <Txt variant="small" color={theme.colors.primary} style={{ fontWeight: '700' }}>
            {t('calendar.title')} ›
          </Txt>
        </Pressable>
      }
    >
      <Card style={{ paddingHorizontal: space.sm, paddingVertical: space.md }}>
        <Row gap={0}>
          {Array.from({ length: 7 }, (_, i) => addDaysKey(today, i)).map((key, i) => {
            const date = fromDateKey(key);
            return (
              <Pressable
                key={key}
                onPress={() => core.navigator.openCalendar(key)}
                testID={`week-${i}`}
                accessibilityLabel={formatDate(date, lang, 'EEEE d MMMM')}
                style={{ flex: 1, alignItems: 'center', gap: 4 }}
              >
                <Txt variant="small" muted style={{ textTransform: 'capitalize' }}>
                  {formatDate(date, lang, 'EEEEEE')}
                </Txt>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: i === 0 ? alpha(theme.colors.primary, 0.16) : 'transparent',
                  }}
                >
                  <Txt style={{ fontWeight: '700' }} color={i === 0 ? theme.colors.primary : theme.colors.text}>
                    {date.getDate()}
                  </Txt>
                </View>
                <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                  {(dots[key] ?? []).map((color) => (
                    <View key={color} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </Row>
      </Card>
    </Section>
  );
}

/** Banner che chiede il permesso per le notifiche, finché non è concesso. */
function NotificationBanner() {
  const core = useCore();
  const t = useT();
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    if (core.notifications.available) core.notifications.getPermission().then(setState);
  }, [core]);
  if (!state || state === 'granted') return null;
  return (
    <Card>
      <Row gap={space.md}>
        <Icon name="notifications-outline" size={24} />
        <View style={{ flex: 1 }}>
          <Txt variant="h3">{t('today.notifTitle')}</Txt>
          <Txt variant="small" muted>
            {t(state === 'denied' ? 'today.notifDenied' : 'today.notifText')}
          </Txt>
        </View>
      </Row>
      {state === 'undetermined' ? (
        <Button label={t('today.notifEnable')} small onPress={() => core.notifications.requestPermission().then(setState)} />
      ) : null}
    </Card>
  );
}

/** Schermata d'apertura: i servizi a un tocco, le prossime cose da fare prese da tutti, i prossimi giorni. */
export function TodayScreen() {
  const core = useCore();
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  useCoreVersion();
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const now = new Date();
  const items = core.nowItems(now);
  const tips = core.tips(now);
  const tip = tips.length ? tips[now.getDate() % tips.length] : undefined;
  const suggestions = core.suggestions();
  const surfaces = core.surfaces();
  const focus = items.slice(0, FOCUS_COUNT);
  const rest = items.slice(FOCUS_COUNT);
  const later = showAll ? rest : rest.slice(0, LATER_COUNT);
  const hasModules = core.installedModules().length > 0;

  return (
    <View style={{ flex: 1 }}>
      <TabScreen
        title={t('today.title')}
        subtitle={formatDate(now, lang, 'EEEE d MMMM')}
        right={
          <>
            {surfaces.scanner ? (
              <IconButton icon="barcode-outline" label={t('scanner.title')} onPress={() => router.push('/scanner')} filled testID="open-scanner" />
            ) : null}
            {surfaces.calendar ? (
              <IconButton icon="calendar-outline" label={t('calendar.title')} onPress={() => core.navigator.openCalendar()} filled testID="open-calendar" />
            ) : null}
          </>
        }
      >
        <NotificationBanner />

        {!hasModules ? (
          <EmptyState
            icon="extension-puzzle-outline"
            title={t('today.noModulesTitle')}
            text={t('today.noModulesText')}
            action={<Button label={t('today.goToModules')} onPress={() => router.navigate('/more')} />}
          />
        ) : (
          <>
            <ServicesRow />
            {items.length === 0 ? (
              <Card testID="today-empty">
                <Row gap={space.md}>
                  <IconTile icon="checkmark-done" color={theme.colors.success} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3">{t('today.emptyTitle')}</Txt>
                    <Txt variant="small" muted>
                      {t('today.emptyText')}
                    </Txt>
                  </View>
                </Row>
              </Card>
            ) : (
              <Section title={t('today.focus')}>
                {focus.map((item, i) => (
                  <FocusCard key={`${item.moduleId}:${item.id}`} item={item} index={i} />
                ))}
              </Section>
            )}
            {later.length ? (
              <Section title={t('today.later')}>
                {later.map((item) => (
                  <CompactRow key={`${item.moduleId}:${item.id}`} item={item} />
                ))}
                {rest.length > later.length ? (
                  <Button label={t('today.showAll', { count: rest.length })} variant="ghost" small onPress={() => setShowAll(true)} />
                ) : null}
              </Section>
            ) : null}
            {surfaces.calendar ? <WeekStrip /> : null}
          </>
        )}

        {/* Un suggerimento alla volta, e si può dire di no. */}
        {suggestions.slice(0, 1).map((s) => (
          <Card key={s.moduleId} testID={`suggestion-${s.moduleId}`}>
            <Row gap={space.md}>
              <Icon name="extension-puzzle-outline" size={24} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{t('today.suggestTitle', { name: core.moduleName(s.moduleId) })}</Txt>
                <Txt variant="small" muted>
                  {s.reason}
                </Txt>
              </View>
            </Row>
            <Row>
              <Button label={t('modules.install')} small variant="secondary" onPress={() => core.install(s.moduleId)} testID={`suggest-${s.moduleId}`} />
              <Button label={t('today.notNow')} small variant="ghost" onPress={() => core.dismissSuggestion(s.moduleId)} testID={`suggest-no-${s.moduleId}`} />
            </Row>
          </Card>
        ))}

        {tip ? (
          <Section title={t('today.tip')}>
            <Card testID="now-tip">
              <Row gap={space.sm} style={{ alignItems: 'flex-start' }}>
                <Icon name="bulb-outline" size={20} color={theme.colors.warning} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt variant="h3">{tip.title}</Txt>
                  <Txt variant="small" muted>
                    {tip.body}
                  </Txt>
                  {tip.source ? (
                    <Txt variant="small" color={theme.colors.faint}>
                      {tip.source}
                    </Txt>
                  ) : null}
                </View>
              </Row>
              {tip.action ? <Button label={tip.action.label} icon={tip.action.icon} small variant="ghost" onPress={tip.action.run} /> : null}
            </Card>
          </Section>
        ) : null}
        {/* Spazio perché il pulsante "+" non copra l'ultima riga. */}
        <View style={{ height: 56 }} />
      </TabScreen>
      {core.quickAdds().length ? <Fab icon="add" label={t('quickAdd.title')} onPress={() => setAdding(true)} inTab testID="today-add" /> : null}
      <QuickAddSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}
