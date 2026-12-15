// API pubblica del core: è l'unica cosa che i moduli possono importare.
export * from './types';
export { Core, type CoreOptions, type LangPref, type Navigator, type Owned, type ToastMessage } from './core';
export { CoreProvider, createAppCore } from './provider';
export { useCollection, useCore, useCoreVersion, useLang, useModule, useSetting, useT } from './react';
export * from './time';
export { isProductCode } from './products';
export * from './text';
export * from './ui/components';
export * from './ui/pickers';
export { alpha, radius, space, toneColor, useTheme, type Theme } from './ui/theme';
export { newId, MemoryBackend, type StorageBackend, type StoredDoc } from './store/store';
export { flatKeys } from './i18n/i18n';
export { type SyncProvider, type SyncSnapshot, type SyncStatus } from './sync/engine';
export { createGoogleDriveProvider, DRIVE_APPDATA_SCOPE, type GoogleAuth } from './sync/googleDrive';

export { CalendarScreen } from './screens/CalendarScreen';
export { ModuleScreenHost } from './screens/ModuleScreenHost';
export { ModuleSettingsScreen } from './screens/ModuleSettingsScreen';
export { ModuleTabScreen } from './screens/ModuleTabScreen';
export { MoreScreen } from './screens/MoreScreen';
export { TodayScreen } from './screens/TodayScreen';
export { OnboardingScreen } from './screens/OnboardingScreen';
export { ScannerScreen } from './screens/ScannerScreen';
export { SettingsScreen } from './screens/SettingsScreen';
