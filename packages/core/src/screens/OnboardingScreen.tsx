import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCore, useCoreVersion, useT } from '../react';
import { Button, Card, Icon, Row, SwitchRow, Txt } from '../ui/components';
import { alpha, space, useTheme } from '../ui/theme';

/** Primo avvio: si scelgono i moduli da installare. */
export function OnboardingScreen(props: { onDone: () => void }) {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  useCoreVersion();
  const catalog = core.catalogModules();
  const [chosen, setChosen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(catalog.map((d) => [d.manifest.id, true])),
  );

  const start = async () => {
    for (const def of catalog) if (chosen[def.manifest.id]) core.install(def.manifest.id);
    core.completeOnboarding();
    if (core.notifications.available) await core.notifications.requestPermission().catch(() => {});
    props.onDone();
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: insets.top + space.xl * 2, gap: space.lg }}>
        <Txt variant="title">{t('onboarding.title')}</Txt>
        <Txt muted>{t('onboarding.text')}</Txt>
        {catalog.map((def) => {
          const { id, icon, color } = def.manifest;
          return (
            <Card key={id}>
              <Row gap={space.md}>
                <View style={{ width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color, 0.15) }}>
                  <Icon name={icon} size={24} color={color} />
                </View>
                <View style={{ flex: 1 }}>
                  <SwitchRow
                    label={core.i18n.t(id, 'name')}
                    description={core.i18n.t(id, 'description')}
                    value={chosen[id] ?? false}
                    onChange={(v) => setChosen({ ...chosen, [id]: v })}
                    testID={`onboarding-${id}`}
                  />
                </View>
              </Row>
            </Card>
          );
        })}
        <Txt variant="small" muted>
          {t('onboarding.hint')}
        </Txt>
      </ScrollView>
      <View style={{ padding: space.xl, paddingBottom: space.xl + insets.bottom }}>
        <Button label={t('onboarding.start')} onPress={start} testID="onboarding-start" />
      </View>
    </View>
  );
}
