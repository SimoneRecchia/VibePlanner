import { formatDay, fromDateKey, type ModuleContext, type Tone } from '@vibeplanner/core';

import { expiryOf, type ExpiryStatus } from './logic/stock';
import type { Product } from './logic/types';

/** "Scaduto ieri", "Scade oggi", "Scade venerdì". */
export function expiryText(ctx: ModuleContext, product: Pick<Product, 'expiry' | 'qty'>, now: number): string {
  if (!product.expiry) return '';
  const { status } = expiryOf({ ...product, qty: 1 }, now, 0);
  const day = formatDay(fromDateKey(product.expiry), ctx.lang(), now).toLowerCase();
  return ctx.t(status === 'expired' ? 'expiry.expired' : 'expiry.expires', { day });
}

export function expiryTone(status: ExpiryStatus): Tone {
  return status === 'expired' ? 'danger' : status === 'today' || status === 'soon' ? 'warning' : 'normal';
}
