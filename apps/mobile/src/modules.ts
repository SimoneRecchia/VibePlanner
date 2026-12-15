import type { ModuleDefinition } from '@vibeplanner/core';
import { deadlinesModule } from '@vibeplanner/module-deadlines';
import { habitsModule } from '@vibeplanner/module-habits';
import { pantryModule } from '@vibeplanner/module-pantry';
import { pillsModule } from '@vibeplanner/module-pills';
import { shoppingModule } from '@vibeplanner/module-shopping';
import { tasksModule } from '@vibeplanner/module-tasks';

/**
 * Catalogo dei moduli disponibili in questa versione dell'app.
 * L'utente sceglie quali installare; per aggiungerne uno nuovo basta importarlo qui
 * e pubblicare un aggiornamento (anche OTA, se non servono parti native nuove).
 */
export const modules: ModuleDefinition[] = [tasksModule, shoppingModule, pillsModule, pantryModule, deadlinesModule, habitsModule];
