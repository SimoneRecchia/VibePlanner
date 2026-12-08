import type { NotificationAction, NotificationTrigger } from '../types';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export interface PlatformNotification {
  identifier: string;
  title: string;
  body?: string;
  trigger: NotificationTrigger;
  data: Record<string, unknown>;
  categoryId?: string;
  timeSensitive?: boolean;
}

export interface NotificationResponseEvent {
  identifier: string;
  /** undefined quando l'utente tocca la notifica senza scegliere un pulsante. */
  actionId?: string;
  data: Record<string, unknown>;
}

/** Tutto ciò che il core chiede al sistema operativo per le notifiche locali. */
export interface NotificationPlatform {
  available: boolean;
  init(onResponse: (event: NotificationResponseEvent) => void): Promise<void>;
  getPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  listScheduled(): Promise<{ identifier: string; hash?: string }[]>;
  schedule(n: PlatformNotification): Promise<void>;
  cancel(identifier: string): Promise<void>;
  setCategory(id: string, actions: NotificationAction[]): Promise<void>;
}
