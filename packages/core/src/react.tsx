import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react';

import type { Core } from './core';
import type { Collection, Doc, Lang, ModuleContext, SettingValue, TParams } from './types';

const CoreContext = createContext<Core | null>(null);
const ModuleCtx = createContext<ModuleContext | null>(null);

export function CoreContextProvider(props: { core: Core; children: ReactNode }) {
  return <CoreContext.Provider value={props.core}>{props.children}</CoreContext.Provider>;
}

export function ModuleContextProvider(props: { ctx: ModuleContext; children: ReactNode }) {
  return <ModuleCtx.Provider value={props.ctx}>{props.children}</ModuleCtx.Provider>;
}

export function useCore(): Core {
  const core = useContext(CoreContext);
  if (!core) throw new Error('CoreProvider mancante');
  return core;
}

/** Fa ridisegnare il componente quando cambiano dati, orario, lingua o moduli installati. */
export function useCoreVersion(): number {
  const core = useCore();
  return useSyncExternalStore(core.subscribe, core.getVersion, core.getVersion);
}

/** Traduzioni del core. */
export function useT(): (key: string, params?: TParams) => string {
  const core = useCore();
  useCoreVersion();
  return core.t;
}

export function useLang(): Lang {
  const core = useCore();
  useCoreVersion();
  return core.i18n.lang;
}

/** Dentro la schermata di un modulo: il suo contesto (dati, impostazioni, navigazione, traduzioni). */
export function useModule(): ModuleContext {
  const ctx = useContext(ModuleCtx);
  if (!ctx) throw new Error('useModule va usato dentro la schermata di un modulo');
  useCoreVersion();
  return ctx;
}

export function useCollection<T extends object>(collection: Collection<T>): Doc<T>[] {
  const subscribe = useCallback((l: () => void) => collection.subscribe(l), [collection]);
  const get = useCallback(() => collection.all(), [collection]);
  return useSyncExternalStore(subscribe, get, get);
}

export function useSetting<V extends SettingValue>(ctx: ModuleContext, key: string): [V, (value: V) => void] {
  const subscribe = useCallback((l: () => void) => ctx.settings.subscribe(l), [ctx]);
  const get = useCallback(() => ctx.settings.get<V>(key), [ctx, key]);
  const value = useSyncExternalStore(subscribe, get, get);
  return [value, (v: V) => ctx.settings.set(key, v)];
}
