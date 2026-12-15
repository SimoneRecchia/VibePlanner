import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useCore, useCoreVersion, useT } from '../react';
import type { ScanInput } from '../types';
import { Button, Card, Choice, IconButton, Input, Row, Screen, Txt } from '../ui/components';
import { space, useTheme } from '../ui/theme';
import { cameraAvailable, ScannerCamera } from './ScannerCamera';

/** Lettore di codici condiviso: il codice letto va al modulo che lo riconosce. */
export function ScannerScreen() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();
  // Aperto da un modulo, il lettore dà la precedenza a quel modulo; si può cambiare qui.
  const { module } = useLocalSearchParams<{ module?: string }>();
  const handlers = core.scanHandlers();
  const [target, setTarget] = useState(module && handlers.some((h) => h.moduleId === module) ? module : 'auto');
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const last = useRef({ data: '', at: 0 });
  // Sotto a un'altra schermata la fotocamera resterebbe accesa e rileggerebbe lo stesso codice.
  const focused = useIsFocused();

  useEffect(() => {
    // Tornando qui la confezione è ancora davanti all'obiettivo: non va riletta subito.
    if (focused) last.current.at = Date.now();
  }, [focused]);

  const onScan = (scan: ScanInput) => {
    if (!focused) return;
    const now = Date.now();
    // La fotocamera rilegge lo stesso codice molte volte al secondo.
    if (scan.data === last.current.data && now - last.current.at < 3000) return;
    last.current = { data: scan.data, at: now };
    setMessage(core.dispatchScan(scan, target === 'auto' ? undefined : target) ? null : t('scanner.unknown'));
  };

  return (
    <Screen
      title={t('scanner.title')}
      scroll={false}
      headerRight={
        cameraAvailable ? (
          <IconButton icon={torch ? 'flash' : 'flash-outline'} label={t('scanner.torch')} onPress={() => setTorch(!torch)} />
        ) : undefined
      }
    >
      {handlers.length > 1 ? (
        <Choice
          value={target}
          options={[
            { value: 'auto', label: t('scanner.auto') },
            ...handlers.map((h) => ({ value: h.moduleId, label: core.moduleName(h.moduleId), icon: core.iconOf(h.moduleId) })),
          ]}
          onChange={setTarget}
          testID="scanner-target"
        />
      ) : null}
      {cameraAvailable ? (
        <View style={{ flex: 1 }}>{focused ? <ScannerCamera torch={torch} onScan={onScan} /> : null}</View>
      ) : (
        <Txt muted>{t('scanner.noCamera')}</Txt>
      )}
      <Txt variant="small" muted style={{ textAlign: 'center' }}>
        {t('scanner.hint')}
      </Txt>
      {message ? (
        <Card>
          <Txt color={theme.colors.warning}>{message}</Txt>
        </Card>
      ) : null}
      <Row style={{ marginBottom: space.sm }}>
        <Input
          style={{ flex: 1 }}
          value={manual}
          onChangeText={setManual}
          placeholder={t('scanner.manualPlaceholder')}
          autoCapitalize="characters"
          autoCorrect={false}
          testID="scanner-manual"
        />
        <Button
          label={t('common.ok')}
          disabled={!manual.trim()}
          onPress={() => {
            onScan({ type: 'manual', data: manual.trim() });
            setManual('');
          }}
          testID="scanner-manual-submit"
        />
      </Row>
    </Screen>
  );
}
