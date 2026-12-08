import { useLocalSearchParams } from 'expo-router';

import { ModuleContextProvider, useCore, useCoreVersion, useT } from '../react';
import type { ScreenParams } from '../types';
import { EmptyState, Screen } from '../ui/components';

/** Rotta generica /m/<modulo>/<schermata>: mostra la schermata registrata da quel modulo. */
export function ModuleScreenHost() {
  const { moduleId, screen, ...params } = useLocalSearchParams<{ moduleId: string; screen: string }>();
  const core = useCore();
  const t = useT();
  useCoreVersion();
  const ctx = moduleId ? core.contextOf(moduleId) : undefined;
  const Component = moduleId && screen ? core.screenOf(moduleId, screen) : undefined;
  if (!ctx || !Component) {
    return (
      <Screen title="">
        <EmptyState icon="alert-circle-outline" title={t('modules.notFound')} />
      </Screen>
    );
  }
  return (
    <ModuleContextProvider ctx={ctx}>
      <Component params={params as ScreenParams} />
    </ModuleContextProvider>
  );
}
