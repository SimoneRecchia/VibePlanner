import { describe, expect, it } from 'vitest';

import { translations as deadlines } from '../modules/deadlines/src/i18n';
import { translations as habits } from '../modules/habits/src/i18n';
import { translations as pantry } from '../modules/pantry/src/i18n';
import { translations as pills } from '../modules/pills/src/i18n';
import { translations as shopping } from '../modules/shopping/src/i18n';
import { translations as tasks } from '../modules/tasks/src/i18n';
import { coreTranslations } from '../packages/core/src/i18n/translations';
import type { StoredDoc } from '../packages/core/src/store/store';
import { mergeDocs } from '../packages/core/src/sync/engine';

const doc = (id: string, updatedAt: number, data: string, deleted = false): StoredDoc => ({ ns: 'tasks/tasks', id, data, updatedAt, deleted });

describe('sincronizzazione', () => {
  it('per ogni documento vince la modifica più recente, cancellazioni comprese', () => {
    const local = [doc('a', 20, 'locale'), doc('b', 10, 'vecchio'), doc('c', 30, '', true)];
    const remote = [doc('a', 10, 'remoto'), doc('b', 20, 'nuovo'), doc('c', 5, 'vivo'), doc('d', 1, 'solo remoto')];
    const { merged, remoteNeedsUpdate } = mergeDocs(local, remote);
    const byId = Object.fromEntries(merged.map((d) => [d.id, d]));
    expect(byId.a.data).toBe('locale');
    expect(byId.b.data).toBe('nuovo');
    expect(byId.c.deleted).toBe(true);
    expect(byId.d.data).toBe('solo remoto');
    expect(remoteNeedsUpdate).toBe(true);
  });

  it('se il telefono non ha novità non riscrive la copia remota', () => {
    const remote = [doc('a', 10, 'x')];
    expect(mergeDocs([doc('a', 10, 'x')], remote).remoteNeedsUpdate).toBe(false);
  });
});

/** Tutte le chiavi di un dizionario annidato: "home.title", "units.tablet_one"… */
function keys(dict: unknown, prefix = ''): string[] {
  if (typeof dict !== 'object' || dict === null) return [prefix];
  return Object.entries(dict).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('traduzioni', () => {
  it.each([
    ['core', coreTranslations],
    ['impegni', tasks],
    ['medicine', pills],
    ['spesa', shopping],
    ['dispensa', pantry],
    ['scadenze', deadlines],
    ['abitudini', habits],
  ])('%s: italiano e inglese hanno le stesse voci', (_name, t) => {
    expect(keys(t.en).sort()).toEqual(keys(t.it).sort());
  });
});
