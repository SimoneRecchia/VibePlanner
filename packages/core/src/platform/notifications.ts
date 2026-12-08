import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { NotificationPlatform, PermissionState } from './notificationTypes';

const CHANNEL = 'default';

function toState(status: Notifications.PermissionStatus): PermissionState {
  if (status === Notifications.PermissionStatus.GRANTED) return 'granted';
  if (status === Notifications.PermissionStatus.DENIED) return 'denied';
  return 'undetermined';
}

/** Notifiche locali tramite expo-notifications (Android / iOS). */
export function createNotificationPlatform(): NotificationPlatform {
  return {
    available: true,

    async init(onResponse) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Promemoria',
          importance: Notifications.AndroidImportance.HIGH,
        });
      }
      const forward = (r: Notifications.NotificationResponse) => {
        const isDefault = r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER;
        onResponse({
          identifier: r.notification.request.identifier,
          actionId: isDefault ? undefined : r.actionIdentifier,
          data: (r.notification.request.content.data ?? {}) as Record<string, unknown>,
        });
      };
      Notifications.addNotificationResponseReceivedListener(forward);
      // Notifica che ha aperto l'app da chiusa.
      const last = Notifications.getLastNotificationResponse();
      if (last) forward(last);
    },

    async getPermission() {
      return toState((await Notifications.getPermissionsAsync()).status);
    },

    async requestPermission() {
      return toState((await Notifications.requestPermissionsAsync()).status);
    },

    async listScheduled() {
      const all = await Notifications.getAllScheduledNotificationsAsync();
      return all.map((n) => ({
        identifier: n.identifier,
        hash: (n.content.data as Record<string, unknown> | null)?.__h as string | undefined,
      }));
    },

    async schedule(n) {
      const t = n.trigger;
      const trigger: Notifications.NotificationTriggerInput =
        t.type === 'date'
          ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: t.at, channelId: CHANNEL }
          : t.type === 'daily'
            ? {
                type: Notifications.SchedulableTriggerInputTypes.DAILY,
                hour: t.hour,
                minute: t.minute,
                channelId: CHANNEL,
              }
            : {
                type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
                weekday: t.weekday,
                hour: t.hour,
                minute: t.minute,
                channelId: CHANNEL,
              };
      await Notifications.scheduleNotificationAsync({
        identifier: n.identifier,
        content: {
          title: n.title,
          body: n.body,
          data: n.data,
          sound: true,
          categoryIdentifier: n.categoryId,
          interruptionLevel: n.timeSensitive ? 'timeSensitive' : 'active',
        },
        trigger,
      });
    },

    async cancel(identifier) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    },

    async setCategory(id, actions) {
      await Notifications.setNotificationCategoryAsync(
        id,
        actions.map((a) => ({
          identifier: a.id,
          buttonTitle: a.label,
          options: { opensAppToForeground: true, isDestructive: a.destructive ?? false },
        })),
      );
    },
  };
}
