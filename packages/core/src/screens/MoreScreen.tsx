import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useCore, useCoreVersion, useT } from '../react';
import { Button, Card, IconButton, IconTile, ListRow, Row, Section, TabScreen, Txt } from '../ui/components';
import { space, toneColor, useTheme } from '../ui/theme';

/** Tutti i servizi installati (anche quelli senza scheda nella barra), gli strumenti comuni e il catalogo. */
export function MoreScreen() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();
  const [sorting, setSorting] = useState(false);
  const installed = core.installedModules();
  const inBar = new Set(core.tabModules().map((d) => d.manifest.id));
  const available = core.catalogModules().filter((d) => !core.isInstalled(d.manifest.id));
  const surfaces = core.surfaces();
  const now = new Date();

  return (
    <TabScreen title={t('more.title')}>
      <Section
        title={t('more.services')}
        right={
          installed.length > 1 ? (
            <Button
              label={t(sorting ? 'more.reorderDone' : 'more.reorder')}
              small
              variant="ghost"
              onPress={() => setSorting(!sorting)}
              testID="services-reorder"
            />
          ) : null
        }
      >
        {installed.length === 0 ? <Txt muted>{t('modules.noneInstalled')}</Txt> : null}
        {sorting ? (
          <Txt variant="small" muted>
            {t('more.reorderHint', { count: inBar.size })}
          </Txt>
        ) : null}
        {installed.map((def, index) => {
          const { id, icon, color } = def.manifest;
          const summary = core.summaryOf(id, now);
          return (
            <Card key={id} testID={`module-${id}`} onPress={sorting ? undefined : () => core.navigator.openModuleHome(id)} style={{ paddingVertical: space.md }}>
              <Row gap={space.md}>
                <IconTile icon={icon} color={color} size={44} />
                <View style={{ flex: 1 }}>
                  <Txt variant="h3">{core.moduleName(id)}</Txt>
                  <Txt
                    variant="small"
                    numberOfLines={2}
                    color={!sorting && summary?.tone && summary.tone !== 'normal' ? toneColor(theme, summary.tone) : theme.colors.muted}
                  >
                    {sorting ? (inBar.has(id) ? t('more.inBar') : ' ') : (summary?.text ?? core.i18n.t(id, 'description'))}
                  </Txt>
                </View>
                {sorting ? (
                  <>
                    {index > 0 ? <IconButton icon="arrow-up" label={t('more.moveUp')} onPress={() => core.moveModule(id, -1)} testID={`module-up-${id}`} /> : null}
                    {index < installed.length - 1 ? (
                      <IconButton icon="arrow-down" label={t('more.moveDown')} onPress={() => core.moveModule(id, 1)} testID={`module-down-${id}`} />
                    ) : null}
                  </>
                ) : (
                  <IconButton
                    icon="options-outline"
                    label={t('modules.settings')}
                    onPress={() => core.navigator.openModuleSettings(id)}
                    testID={`module-settings-${id}`}
                  />
                )}
              </Row>
            </Card>
          );
        })}
      </Section>

      <Section title={t('more.tools')}>
        <Card style={{ paddingVertical: space.sm }}>
          {surfaces.calendar ? (
            <ListRow
              icon="calendar-outline"
              title={t('calendar.title')}
              subtitle={t('more.calendarHint')}
              onPress={() => core.navigator.openCalendar()}
              testID="more-calendar"
            />
          ) : null}
          {surfaces.scanner ? (
            <ListRow
              icon="barcode-outline"
              title={t('scanner.title')}
              subtitle={t('more.scannerHint')}
              onPress={() => router.push('/scanner')}
              testID="more-scanner"
            />
          ) : null}
          <ListRow
            icon="settings-outline"
            title={t('settings.title')}
            subtitle={t('modules.settingsHint')}
            onPress={() => router.push('/settings')}
            testID="more-settings"
          />
        </Card>
      </Section>

      {available.length ? (
        <Section title={t('more.addModules')}>
          {available.map((def) => {
            const { id, icon, color } = def.manifest;
            const missing = (def.manifest.requires ?? []).filter((dep) => !core.isAvailable(dep));
            return (
              <Card key={id} testID={`catalog-${id}`}>
                <Row gap={space.md}>
                  <IconTile icon={icon} color={color} size={44} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3">{core.moduleName(id)}</Txt>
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

      <Txt variant="small" muted>
        {t('modules.catalogHint')}
      </Txt>
    </TabScreen>
  );
}
