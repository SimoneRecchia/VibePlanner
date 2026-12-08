import type { NotificationPlatform } from './notificationTypes';

/** Nel browser le notifiche programmate non esistono: implementazione vuota per l'anteprima. */
export function createNotificationPlatform(): NotificationPlatform {
  return {
    available: false,
    async init() {},
    async getPermission() {
      return 'undetermined';
    },
    async requestPermission() {
      return 'denied';
    },
    async listScheduled() {
      return [];
    },
    async schedule() {},
    async cancel() {},
    async setCategory() {},
  };
}
