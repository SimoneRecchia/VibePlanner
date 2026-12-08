import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { core } from './core';
import { pushWidgets } from './widgets/feed';

const TASK = 'vibeplanner-refresh';

/**
 * Ogni tanto il sistema risveglia l'app in background: ne approfittiamo per ricalcolare
 * notifiche e widget anche se l'utente non la apre da giorni.
 */
if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK, async () => {
    try {
      await core.start();
      core.tick();
      pushWidgets(core);
      await core.notifications.flush();
      await core.store.flush();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (e) {
      console.warn('[background] aggiornamento non riuscito', e);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export function registerBackgroundRefresh() {
  if (Platform.OS === 'web') return;
  BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 120 }).catch((e) => console.warn('[background] registrazione non riuscita', e));
}
