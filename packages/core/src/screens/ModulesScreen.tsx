import { router } from 'expo-router';
import { View } from 'react-native';

import { useCore, useCoreVersion, useT } from '../react';
import type { ModuleDefinition } from '../types';
import { Button, Card, Icon, IconButton, ListRow, Row, Section, TabScreen, Txt } from '../ui/components';
import { alpha, space, useTheme } from '../ui/theme';

function ModuleIcon(props: { def: ModuleDefinition }) {
  const { icon, color } = props.def.manifest;
  return (
    <View style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color, 0.15) }}>
      <Icon name={icon} size={26} color={color} />
    </View>
  );
}

/** Moduli installati (porta d'ingresso alle loro schermate) e catalogo di quelli disponibili. */
export function ModulesScreen() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();
  const installed = core.installedModules();
  const available = core.catalogModules().filter((d) => !core.isInstalled(d.manifest.id));

  return (
    <TabScreen
      title={t('modules.title')}
      right={<IconButton icon="settings-outline" label={t('settings.title')} onPress={() => router.push('/settings')} filled />}
    >
      <Section title={t('modules.installed')}>
        {installed.length === 0 ? (
          <Txt muted>{t('modules.noneInstalled')}</Txt>
        ) : (
          installed.map((def) => {
            const id = def.manifest.id;
            const home = core.homeOf(id);
            return (
              <Card
                key={id}
                testID={`module-${id}`}
                onPress={home ? () => core.navigator.openModuleScreen(id, home) : undefined}
              >
                <Row gap={space.md}>
                  <ModuleIcon def={def} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3">{core.i18n.t(id, 'name')}</Txt>
                    <Txt variant="small" muted>
                      {core.i18n.t(id, 'description')}
                    </Txt>
                  </View>
                  <IconButton
                    icon="options-outline"
                    label={t('modules.settings')}
                    onPress={() => router.push({ pathname: '/module/[id]', params: { id } })}
                    testID={`module-settings-${id}`}
                  />
                </Row>
              </Card>
            );
          })
        )}
      </Section>

      {available.length ? (
        <Section title={t('modules.available')}>
          {available.map((def) => {
            const id = def.manifest.id;
            const missing = (def.manifest.requires ?? []).filter((dep) => !core.isAvailable(dep));
            return (
              <Card key={id} testID={`catalog-${id}`}>
                <Row gap={space.md}>
                  <ModuleIcon def={def} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3">{core.i18n.t(id, 'name')}</Txt>
                    <Txt variant="small" muted>
                      {core.i18n.t(id, 'description')}
                    </Txt>
                  </View>
                </Row>
                {def.manifest.requires?.length ? (
                  <Txt variant="small" color={theme.colors.warning}>
                    {t('modules.requires', { list: def.manifest.requires.map((d) => (core.isAvailable(d) ? core.moduleName(d) : d)).join(', ') })}
                  </Txt>
                ) : null}
                <Button
                  label={t('modules.install')}
                  icon="download-outline"
                  small
                  disabled={missing.length > 0}
                  onPress={() => core.install(id)}
                  testID={`install-${id}`}
                />
              </Card>
            );
          })}
        </Section>
      ) : null}

      <Section title={t('modules.more')}>
        <Card>
          <ListRow icon="settings-outline" title={t('settings.title')} subtitle={t('modules.settingsHint')} onPress={() => router.push('/settings')} />
        </Card>
        <Txt variant="small" muted>
          {t('modules.catalogHint')}
        </Txt>
      </Section>
    </TabScreen>
  );
}
