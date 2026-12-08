import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { useCore, useCoreVersion, useT } from '../react';
import type { SettingDef, SettingValue } from '../types';
import { Button, Card, Choice, EmptyState, Field, Row, Screen, Section, Stepper, SwitchRow, Txt } from '../ui/components';
import { TimeField } from '../ui/pickers';

function SettingControl(props: { def: SettingDef; value: SettingValue; onChange: (v: SettingValue) => void }) {
  const { def, value, onChange } = props;
  switch (def.type) {
    case 'boolean':
      return (
        <SwitchRow label={def.label} description={def.description} value={value as boolean} onChange={onChange} testID={`setting-${def.key}`} />
      );
    case 'select':
      return (
        <Field label={def.label} hint={def.description}>
          <Choice value={value as string} options={def.options} onChange={onChange} testID={`setting-${def.key}`} />
        </Field>
      );
    case 'number':
      return (
        <Field label={def.label} hint={def.description}>
          <Stepper
            value={value as number}
            onChange={onChange}
            min={def.min}
            max={def.max}
            step={def.step}
            format={(v) => (def.unit ? `${v} ${def.unit}` : String(v))}
            testID={`setting-${def.key}`}
          />
        </Field>
      );
    case 'time':
      return (
        <Field label={def.label} hint={def.description}>
          <TimeField value={value as string} onChange={(v) => onChange(v ?? def.default)} />
        </Field>
      );
  }
}

/** Scheda di un modulo: descrizione, integrazioni, impostazioni dichiarate dal modulo, disinstallazione. */
export function ModuleSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const core = useCore();
  const t = useT();
  useCoreVersion();
  const [, force] = useState(0);
  const def = core.catalogModules().find((d) => d.manifest.id === id);
  const ctx = id ? core.contextOf(id) : undefined;

  if (!def || !id) {
    return (
      <Screen title={t('modules.title')}>
        <EmptyState icon="alert-circle-outline" title={t('modules.notFound')} />
      </Screen>
    );
  }

  const defs = core.settingDefsOf(id);
  const dependents = core.dependentsOf(id);
  const integrations = def.manifest.integrates ?? [];

  const uninstall = (deleteData: boolean) => {
    core.uninstall(id, { deleteData });
    router.back();
  };
  const askUninstall = () => {
    if (Platform.OS === 'web') {
      uninstall(false);
      return;
    }
    Alert.alert(t('modules.uninstallTitle', { name: core.moduleName(id) }), t('modules.uninstallText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('modules.uninstallKeep'), onPress: () => uninstall(false) },
      { text: t('modules.uninstallDelete'), style: 'destructive', onPress: () => uninstall(true) },
    ]);
  };

  return (
    <Screen title={core.moduleName(id)}>
      <Card>
        <Txt>{core.i18n.t(id, 'description')}</Txt>
        <Txt variant="small" muted>
          {t('modules.version', { version: def.manifest.version })}
        </Txt>
      </Card>

      {integrations.length ? (
        <Section title={t('modules.integrations')}>
          <Card>
            {integrations.map((other) => (
              <Row key={other}>
                <Txt style={{ flex: 1 }}>{core.isAvailable(other) ? core.moduleName(other) : other}</Txt>
                <Txt variant="small" muted>
                  {core.isInstalled(other)
                    ? t('modules.integrationActive')
                    : core.isAvailable(other)
                      ? t('modules.integrationInstallable')
                      : t('modules.integrationComing')}
                </Txt>
              </Row>
            ))}
          </Card>
        </Section>
      ) : null}

      {ctx && defs.length ? (
        <Section title={t('modules.settings')}>
          <Card style={{ gap: 18 }}>
            {defs.map((d) => (
              <SettingControl
                key={d.key}
                def={d}
                value={ctx.settings.get(d.key)}
                onChange={(v) => {
                  ctx.settings.set(d.key, v);
                  force((n) => n + 1);
                }}
              />
            ))}
          </Card>
        </Section>
      ) : null}

      {core.isInstalled(id) ? (
        <Section title={t('modules.manage')}>
          {dependents.length ? (
            <Txt variant="small" muted>
              {t('modules.neededBy', { list: dependents.map((d) => core.moduleName(d)).join(', ') })}
            </Txt>
          ) : null}
          <Button
            label={t('modules.uninstall')}
            icon="trash-outline"
            variant="danger"
            disabled={dependents.length > 0}
            onPress={askUninstall}
            testID="uninstall"
          />
        </Section>
      ) : (
        <Button label={t('modules.install')} icon="download-outline" onPress={() => core.install(id)} />
      )}
    </Screen>
  );
}
