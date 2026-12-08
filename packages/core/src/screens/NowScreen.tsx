import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { Owned } from '../core';
import type { PermissionState } from '../platform/notificationTypes';
import { useCore, useCoreVersion, useLang, useT } from '../react';
import { formatDate } from '../time';
import type { NowItem } from '../types';
import { Button, Card, EmptyState, Icon, IconButton, Row, Section, TabScreen, Txt } from '../ui/components';
import { alpha, space, toneColor, useTheme } from '../ui/theme';

const FOCUS_COUNT = 3;

function ItemIcon(props: { item: Owned<NowItem>; size: number }) {
  const theme = useTheme();
  const color = props.item.tone && props.item.tone !== 'normal' ? toneColor(theme, props.item.tone) : props.item.color;
  return (
    <View
      style={{
        width: props.size,
        height: props.size,
        borderRadius: props.size / 3.2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: alpha(color, 0.15),
      }}
    >
      <Icon name={props.item.icon ?? 'ellipse-outline'} size={props.size * 0.52} color={color} />
    </View>
  );
}

function FocusCard(props: { item: Owned<NowItem>; index: number }) {
  const { item } = props;
  const theme = useTheme();
  const accent = item.tone === 'danger' ? theme.colors.danger : item.color;
  return (
    <Card accent={accent} onPress={item.onPress} testID={`now-focus-${props.index}`}>
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <ItemIcon item={item} size={44} />
        <View style={{ flex: 1, gap: 3 }}>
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
  return (
    <Card onPress={item.onPress} style={{ paddingVertical: space.md }}>
      <Row gap={space.md}>
        <ItemIcon item={item} size={34} />
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1}>{item.title}</Txt>
          {item.reason ? (
            <Txt variant="small" muted numberOfLines={1}>
              {item.reason}
            </Txt>
          ) : null}
        </View>
        {item.primary ? (
          <IconButton icon={item.primary.icon ?? 'checkmark'} label={item.primary.label} onPress={item.primary.run} color={item.color} />
        ) : null}
      </Row>
    </Card>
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
          <Txt variant="h3">{t('now.notifTitle')}</Txt>
          <Txt variant="small" muted>
            {t(state === 'denied' ? 'now.notifDenied' : 'now.notifText')}
          </Txt>
        </View>
      </Row>
      {state === 'undetermined' ? (
        <Button label={t('now.notifEnable')} small onPress={() => core.notifications.requestPermission().then(setState)} />
      ) : null}
    </Card>
  );
}

export function NowScreen() {
  const core = useCore();
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  useCoreVersion();

  const now = new Date();
  const items = core.nowItems(now);
  const tips = core.tips(now);
  const tip = tips.length ? tips[now.getDate() % tips.length] : undefined;
  const suggestions = core.suggestions();
  const surfaces = core.surfaces();
  const focus = items.slice(0, FOCUS_COUNT);
  const later = items.slice(FOCUS_COUNT, FOCUS_COUNT + 12);
  const hasModules = core.installedModules().length > 0;

  return (
    <TabScreen
      title={t('now.title')}
      subtitle={formatDate(now, lang, 'EEEE d MMMM')}
      right={
        <>
          {surfaces.scanner ? (
            <IconButton icon="barcode-outline" label={t('scanner.title')} onPress={() => router.push('/scanner')} filled testID="open-scanner" />
          ) : null}
          <IconButton icon="settings-outline" label={t('settings.title')} onPress={() => router.push('/settings')} filled testID="open-settings" />
        </>
      }
    >
      <NotificationBanner />

      {!hasModules ? (
        <EmptyState
          icon="extension-puzzle-outline"
          title={t('now.noModulesTitle')}
          text={t('now.noModulesText')}
          action={<Button label={t('now.goToModules')} onPress={() => router.push('/modules')} />}
        />
      ) : items.length === 0 ? (
        <EmptyState icon="checkmark-done-circle-outline" title={t('now.emptyTitle')} text={t('now.emptyText')} />
      ) : (
        <>
          <Section title={t('now.focus')}>
            {focus.map((item, i) => (
              <FocusCard key={`${item.moduleId}:${item.id}`} item={item} index={i} />
            ))}
          </Section>
          {later.length ? (
            <Section title={t('now.later')}>
              {later.map((item) => (
                <CompactRow key={`${item.moduleId}:${item.id}`} item={item} />
              ))}
            </Section>
          ) : null}
        </>
      )}

      {suggestions.map((s) => (
        <Card key={s.moduleId}>
          <Row gap={space.md}>
            <Icon name="extension-puzzle-outline" size={24} color={theme.colors.primary} />
            <View style={{ flex: 1 }}>
              <Txt variant="h3">{t('now.suggestTitle', { name: core.moduleName(s.moduleId) })}</Txt>
              <Txt variant="small" muted>
                {s.reason}
              </Txt>
            </View>
          </Row>
          <Button label={t('modules.install')} small variant="secondary" onPress={() => core.install(s.moduleId)} />
        </Card>
      ))}

      {tip ? (
        <Section title={t('now.tip')}>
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
    </TabScreen>
  );
}
