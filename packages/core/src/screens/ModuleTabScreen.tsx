import { Redirect } from 'expo-router';

import { ModuleContextProvider, useCore, useCoreVersion } from '../react';
import { TabRootContext } from '../ui/components';

/** Scheda della barra in basso riservata a un modulo: mostra la sua schermata principale. */
export function ModuleTabScreen(props: { slot: number }) {
  const core = useCore();
  useCoreVersion();
  const id = core.tabModules()[props.slot]?.manifest.id;
  const ctx = id ? core.contextOf(id) : undefined;
  const home = id ? core.homeOf(id) : null;
  const Component = id && home ? core.screenOf(id, home) : undefined;
  // Il modulo di questa scheda è stato disinstallato o spostato: si torna a Oggi.
  if (!ctx || !Component) return <Redirect href="/" />;
  return (
    <TabRootContext.Provider value>
      <ModuleContextProvider ctx={ctx}>
        <Component key={id} params={{}} />
      </ModuleContextProvider>
    </TabRootContext.Provider>
  );
}
