import { createAppCore } from '@vibeplanner/core';

import { modules } from './modules';

/** Un solo core per tutta l'app: lo usano sia le schermate sia l'aggiornamento in background. */
export const core = createAppCore(modules);
