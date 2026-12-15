import { describe, expect, it } from 'vitest';

import { expiryOf, findExisting, guessLocation, isLow, mergeIncoming } from '../modules/pantry/src/logic/stock';
import type { Product } from '../modules/pantry/src/logic/types';

const product = (data: Partial<Product>): Product => ({ name: 'Latte', qty: 1, location: 'fridge', ...data });

describe('dispensa', () => {
  it('un prodotto nuovo va nel posto più probabile', () => {
    expect(mergeIncoming(undefined, { name: 'Latte' })).toMatchObject({ qty: 1, location: 'fridge' });
    expect(guessLocation('Piselli', 'frozen')).toBe('freezer');
    expect(guessLocation('Pasta')).toBe('pantry');
  });

  it('caricando un prodotto che c’è già somma le confezioni e tiene la scadenza più vicina', () => {
    const merged = mergeIncoming(product({ qty: 2, expiry: '2026-12-20' }), { name: 'latte', qty: 1, expiry: '2026-12-18' });
    expect(merged).toMatchObject({ qty: 3, expiry: '2026-12-18', location: 'fridge' });
    // Di un prodotto finito la vecchia scadenza non vale per la confezione nuova.
    expect(mergeIncoming(product({ qty: 0, expiry: '2026-11-01' }), { name: 'latte' }).expiry).toBeUndefined();
  });

  it('ritrova lo stesso prodotto dal codice a barre o dal nome', () => {
    const list = [product({ name: 'Passata', barcode: '8001234567890' }), product({ name: 'Caffè' })];
    expect(findExisting(list, { name: 'Sugo pronto', barcode: '8001234567890' })?.name).toBe('Passata');
    expect(findExisting(list, { name: 'caffe' })?.name).toBe('Caffè');
    expect(findExisting(list, { name: 'Tè' })).toBeUndefined();
  });

  it('distingue scaduto, oggi, in scadenza e finito', () => {
    const now = new Date('2026-12-15T10:00:00');
    const status = (expiry: string, qty = 1) => expiryOf({ expiry, qty }, now, 3).status;
    expect(status('2026-12-14')).toBe('expired');
    expect(status('2026-12-15')).toBe('today');
    expect(status('2026-12-18')).toBe('soon');
    expect(status('2026-12-25')).toBe('ok');
    expect(status('2026-12-14', 0)).toBe('none');
    expect(isLow({ qty: 1, min: 1 })).toBe(true);
    expect(isLow({ qty: 1 })).toBe(false);
  });
});
