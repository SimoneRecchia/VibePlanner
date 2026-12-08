// API pubblica del core: è l'unica cosa che i moduli possono importare.
export * from './types';
export { Core, type CoreOptions, type LangPref, type Navigator, type Owned, type ToastMessage } from './core';
export { CoreProvider, createAppCore } from './provider';
export { useCollection, useCore, useCoreVersion, useLang, useModule, useSetting, useT } from './react';
export * from './time';
export * from './ui/components';
export * from './ui/pickers';
export { alpha, radius, space, toneColor, useTheme, type Theme } from './ui/theme';
export { newId, MemoryBackend, type StorageBackend, type StoredDoc } from './store/store';
export { flatKeys } from './i18n/i18n';
export { type SyncProvider, type SyncSnapshot, type SyncStatus } from './sync/engine';
export { createGoogleDriveProvider, DRIVE_APPDATA_SCOPE, type GoogleAuth } from './sync/googleDrive';

export { CalendarScreen } from './screens/CalendarScreen';
export { ListScreen } from './screens/ListScreen';
export { ModuleScreenHost } from './screens/ModuleScreenHost';
export { ModuleSettingsScreen } from './screens/ModuleSettingsScreen';
export { ModulesScreen } from './screens/ModulesScreen';
export { NowScreen } from './screens/NowScreen';
export { OnboardingScreen } from './screens/OnboardingScreen';
export { ScannerScreen } from './screens/ScannerScreen';
export { SettingsScreen } from './screens/SettingsScreen';
