import { describe, expect, it } from 'vitest';

import { guessCategory } from '../modules/shopping/src/logic/categorize';
import { advancePlan, matchesProduct, parseItems, suggest, tripDue } from '../modules/shopping/src/logic/list';
import type { HistoryEntry } from '../modules/shopping/src/logic/types';

describe('lista della spesa', () => {
  it('da una riga scritta di getto ricava voci e quantità', () => {
    expect(parseItems('latte, 2 pane; uova x6, pasta 500g')).toEqual([
      { name: 'Latte', qty: 1 },
      { name: 'Pane', qty: 2 },
      { name: 'Uova', qty: 6 },
      { name: 'Pasta 500g', qty: 1 },
    ]);
  });

  it('indovina il reparto senza farsi ingannare dalle parole che si somigliano', () => {
    expect(guessCategory('Latte')).toBe('dairy');
    expect(guessCategory('Pizza surgelata')).toBe('frozen');
    expect(guessCategory('Tè verde')).toBe('pantry');
    expect(guessCategory('Tegame')).toBe('other');
    expect(guessCategory('Tachipirina')).toBe('pharmacy');
  });

  it('riconosce in lista il prodotto letto dal codice a barre', () => {
    expect(matchesProduct('latte', 'Latte parzialmente scremato UHT')).toBe(true);
    expect(matchesProduct('pane', 'Panna da cucina')).toBe(false);
    expect(matchesProduct('passata di pomodoro', 'Passata di pomodori italiani')).toBe(true);
  });

  it('propone quello che compri spesso e non è già in lista', () => {
    const entry = (name: string, count: number): HistoryEntry => ({ name, count, category: 'other', lastAt: 0 });
    const history = [entry('Pasta', 1), entry('Latte', 5), entry('Pane', 3)];
    expect(suggest(history, [{ name: 'latte' }], '').map((h) => h.name)).toEqual(['Pane', 'Pasta']);
    expect(suggest(history, [], 'uova, pas').map((h) => h.name)).toEqual(['Pasta']);
  });

  it('il giorno della spesa passa alla settimana dopo solo se è settimanale', () => {
    expect(advancePlan({ date: '2026-12-12', weekly: true }, '2026-12-15').date).toBe('2026-12-19');
    expect(advancePlan({ date: '2026-12-12' }, '2026-12-15').date).toBeUndefined();
    // Fatta il giorno prima: vale per quella di domani. Una spesa più avanti resta in programma.
    expect(advancePlan({ date: '2026-12-16' }, '2026-12-15').date).toBeUndefined();
    expect(advancePlan({ date: '2026-12-20' }, '2026-12-15').date).toBe('2026-12-20');
    expect(tripDue({ date: '2026-12-20' }, [{ due: '2026-12-18' }, {}])).toBe('2026-12-18');
  });
});
