import * as Linking from 'expo-linking';
import { getLocales } from 'expo-localization';
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { Core, type Navigator } from './core';
import { createNotificationPlatform } from './platform/notifications';
import { CoreContextProvider } from './react';
import { Toaster } from './screens/Toaster';
import { createBackend } from './store/backend';
import type { Lang, ModuleDefinition } from './types';

function createNavigator(core: Core): Navigator {
  /** Indirizzo della scheda del modulo nella barra in basso, se ne ha una. */
  const tabOf = (moduleId: string): Href | undefined => {
    const slot = core.tabModules().findIndex((d) => d.manifest.id === moduleId);
    return slot < 0 ? undefined : (`/slot${slot + 1}` as Href);
  };
  const nav: Navigator = {
    openModuleScreen(moduleId, screen, params, replace) {
      // La schermata principale di un modulo che ha la sua scheda si apre lì, non sopra.
      if (screen === core.homeOf(moduleId) && !Object.keys(params ?? {}).length && tabOf(moduleId)) {
        nav.openModuleHome(moduleId);
        return;
      }
      const href = { pathname: '/m/[moduleId]/[screen]' as const, params: { ...params, moduleId, screen } };
      if (replace) router.replace(href);
      else router.push(href);
    },
    openModuleHome(moduleId) {
      const tab = tabOf(moduleId);
      const home = core.homeOf(moduleId);
      if (tab) router.navigate(tab);
      else if (home) router.push({ pathname: '/m/[moduleId]/[screen]', params: { moduleId, screen: home } });
    },
    back() {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    },
    openScanner(moduleId) {
      router.push({ pathname: '/scanner', params: moduleId ? { module: moduleId } : {} });
    },
    openModuleSettings(moduleId) {
      router.push({ pathname: '/module/[id]', params: { id: moduleId } });
    },
    openCalendar(day) {
      router.push({ pathname: '/calendar', params: day ? { day } : {} });
    },
    openUrl(url) {
      Linking.openURL(url).catch(() => {});
    },
  };
  return nav;
}

function deviceLang(): Lang {
  try {
    return getLocales()[0]?.languageCode === 'it' ? 'it' : 'en';
  } catch {
    return 'it';
  }
}

/** Crea il core dell'app con l'archivio e le notifiche del dispositivo. */
export function createAppCore(modules: ModuleDefinition[]): Core {
  return new Core({
    backend: createBackend(),
    notifications: createNotificationPlatform(),
    modules,
    deviceLang: deviceLang(),
  });
}

/**
 * Avvia il core e lo rende disponibile alle schermate.
 * `onReady` è il punto in cui l'app collega ciò che il core non conosce (widget, login Google…).
 */
export function CoreProvider(props: {
  core: Core;
  onReady?: (core: Core) => void;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { core } = props;
  const [ready, setReady] = useState(core.started);

  useEffect(() => {
    core.navigator = createNavigator(core);
    let cancelled = false;
    core.start().then(() => {
      if (cancelled) return;
      props.onReady?.(core);
      setReady(true);
      core.sync.syncNow();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core]);

  useEffect(() => {
    const timer = setInterval(() => core.tick(), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        core.tick();
        core.sync.syncNow();
      } else {
        core.events.emit('core.background');
        core.store.flush();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [core]);

  if (!ready) return <>{props.fallback ?? null}</>;
  return (
    <CoreContextProvider core={core}>
      {props.children}
      <Toaster />
    </CoreContextProvider>
  );
}
