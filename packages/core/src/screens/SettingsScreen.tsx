import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';

import type { LangPref } from '../core';
import type { PermissionState } from '../platform/notificationTypes';
import { useCore, useCoreVersion, useLang, useT } from '../react';
import { formatDate } from '../time';
import { Button, Card, Choice, Field, Row, Screen, Section, Txt } from '../ui/components';
import { useTheme } from '../ui/theme';

function SyncSection() {
  const core = useCore();
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  const status = useSyncExternalStore(
    (l) => core.sync.subscribe(l),
    () => core.sync.status,
    () => core.sync.status,
  );
  const provider = core.sync.provider;
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => {
    provider?.account().then(setAccount, () => setAccount(null));
  }, [provider, status]);

  if (!provider) return null;
  return (
    <Section title={t('settings.sync')}>
      <Card>
        {!provider.isConfigured() ? (
          <Txt muted>{t('settings.syncNotConfigured')}</Txt>
        ) : account ? (
          <>
            <Txt>{t('settings.syncAccount', { account })}</Txt>
            <Txt variant="small" color={status.state === 'error' ? theme.colors.danger : theme.colors.muted}>
              {status.state === 'syncing'
                ? t('settings.syncRunning')
                : status.state === 'error'
                  ? t('settings.syncError', { message: status.message })
                  : status.state === 'idle' && status.lastSyncAt
                    ? t('settings.syncLast', { when: formatDate(status.lastSyncAt, lang, 'd MMM HH:mm') })
                    : t('settings.syncNever')}
            </Txt>
            <Row wrap>
              <Button label={t('settings.syncNow')} icon="sync-outline" small onPress={() => core.sync.syncNow()} />
              <Button
                label={t('settings.signOut')}
                small
                variant="ghost"
                onPress={() => provider.signOut().then(() => core.sync.syncNow())}
              />
            </Row>
          </>
        ) : (
          <>
            <Txt muted>{t('settings.syncText')}</Txt>
            <Button
              label={t('settings.signIn', { provider: provider.label })}
              icon="logo-google"
              onPress={() => provider.signIn().then(() => core.sync.syncNow()).catch((e) => core.toast(String(e?.message ?? e)))}
            />
          </>
        )}
      </Card>
    </Section>
  );
}

function NotificationsSection() {
  const core = useCore();
  const t = useT();
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    core.notifications.getPermission().then(setState);
  }, [core]);
  if (!core.notifications.available) return null;
  return (
    <Section title={t('settings.notifications')}>
      <Card>
        <Txt>{t(`settings.notif_${state ?? 'undetermined'}`)}</Txt>
        {state === 'undetermined' ? (
          <Button label={t('today.notifEnable')} small onPress={() => core.notifications.requestPermission().then(setState)} />
        ) : null}
      </Card>
    </Section>
  );
}

/** Impostazioni generali. `Extra` è lo spazio dell'app per ciò che il core non conosce (aggiornamenti, versione). */
export function SettingsScreen(props: { Extra?: ComponentType }) {
  const core = useCore();
  const t = useT();
  useCoreVersion();
  return (
    <Screen title={t('settings.title')}>
      <Section title={t('settings.general')}>
        <Card>
          <Field label={t('settings.language')}>
            <Choice<LangPref>
              value={core.langPref}
              options={[
                { value: 'system', label: t('settings.langSystem') },
                { value: 'it', label: 'Italiano' },
                { value: 'en', label: 'English' },
              ]}
              onChange={(v) => core.setLangPref(v)}
              testID="lang"
            />
          </Field>
        </Card>
      </Section>
      <NotificationsSection />
      <SyncSection />
      {props.Extra ? <props.Extra /> : null}
    </Screen>
  );
}
