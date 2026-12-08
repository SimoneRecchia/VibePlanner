import { Button, Card, Section, Txt, useT } from '@vibeplanner/core';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';

/** Parte delle impostazioni che dipende dall'app e non dal core: versione e aggiornamenti OTA. */
export function AppSettings() {
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) setMessage(t('about.upToDate'));
      else {
        await Updates.fetchUpdateAsync();
        setReady(true);
        setMessage(t('about.updateReady'));
      }
    } catch (e) {
      setMessage(t('about.updateError', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t('about.title')}>
      <Card>
        <Txt>{t('about.version', { version: Constants.expoConfig?.version ?? '?' })}</Txt>
        {Updates.isEnabled ? (
          <Button small variant="secondary" icon="cloud-download-outline" label={t('about.checkUpdates')} onPress={check} disabled={busy} />
        ) : (
          <Txt variant="small" muted>
            {t('about.updatesDisabled')}
          </Txt>
        )}
        {message ? <Txt variant="small">{message}</Txt> : null}
        {ready ? <Button small label={t('about.restart')} onPress={() => void Updates.reloadAsync()} /> : null}
      </Card>
    </Section>
  );
}
