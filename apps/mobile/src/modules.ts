import type { ModuleDefinition } from '@vibeplanner/core';
import { pillsModule } from '@vibeplanner/module-pills';
import { tasksModule } from '@vibeplanner/module-tasks';

/**
 * Catalogo dei moduli disponibili in questa versione dell'app.
 * L'utente sceglie quali installare; per aggiungerne uno nuovo basta importarlo qui
 * e pubblicare un aggiornamento (anche OTA, se non servono parti native nuove).
 */
export const modules: ModuleDefinition[] = [tasksModule, pillsModule];
