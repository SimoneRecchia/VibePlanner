import { createGoogleDriveProvider, type Core } from '@vibeplanner/core';

import { registerBackgroundRefresh } from './background';
import { googleAuth } from './google';
import { startWidgets } from './widgets/feed';

/** Collega al core ciò che dipende dall'app: sincronizzazione, widget, aggiornamento in background. */
export function connectApp(core: Core) {
  core.sync.setProvider(createGoogleDriveProvider(googleAuth));
  startWidgets(core);
  registerBackgroundRefresh();
}
