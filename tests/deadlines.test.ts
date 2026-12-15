import { describe, expect, it } from 'vitest';

import { nextAfter, nextOccurrence, occurrencesBetween, status, urgency } from '../modules/deadlines/src/logic/dates';
import { parseQuickAdd } from '../modules/deadlines/src/logic/quickAdd';
import type { Deadline } from '../modules/deadlines/src/logic/types';

// Martedì 8 dicembre 2026, ore 10.
const NOW = new Date(2026, 11, 8, 10, 0).getTime();
const TODAY = '2026-12-08';

const deadline = (patch: Partial<Deadline> & { date: string }): Deadline => ({ title: 'Bollo auto', kind: 'vehicle', notice: 7, ...patch });

describe('ripetizione', () => {
  it('a fine mese si ferma all’ultimo giorno, poi torna al giorno scelto', () => {
    expect(nextOccurrence('2027-01-31', { every: 1, unit: 'month' })).toBe('2027-02-28');
    expect(nextOccurrence('2028-01-31', { every: 1, unit: 'month' })).toBe('2028-02-29');
    expect(nextOccurrence('2028-02-29', { every: 1, unit: 'year' })).toBe('2029-02-28');
    expect(nextOccurrence('2027-01-15', { every: 2, unit: 'week' })).toBe('2027-01-29');
    // Con il giorno d'origine (31) febbraio non sposta la scadenza al 28 per sempre.
    expect(nextOccurrence('2027-02-28', { every: 1, unit: 'month' }, 31)).toBe('2027-03-31');
    expect(nextOccurrence('2027-03-31', { every: 1, unit: 'month' }, 31)).toBe('2027-04-30');
  });

  it('dopo “Fatto” passa alla prima occorrenza dopo oggi, anche se era in ritardo di mesi', () => {
    expect(nextAfter('2026-10-05', { every: 1, unit: 'month' }, TODAY)).toBe('2027-01-05');
    expect(nextAfter(TODAY, { every: 1, unit: 'year' }, TODAY)).toBe('2027-12-08');
  });

  it('elenca le occorrenze dentro un intervallo, ripetizioni future comprese', () => {
    const rent = deadline({ date: '2026-12-31', repeat: { every: 1, unit: 'month' }, anchor: 31 });
    expect(occurrencesBetween(rent, '2027-01-01', '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    // Senza ripetizione c'è solo la sua data; quelle fatte non generano altre occorrenze.
    expect(occurrencesBetween(deadline({ date: '2026-12-20' }), '2026-12-01', '2027-12-31')).toEqual(['2026-12-20']);
    expect(occurrencesBetween(deadline({ date: '2026-12-20' }), '2027-01-01', '2027-12-31')).toEqual([]);
    expect(occurrencesBetween(deadline({ date: '2026-12-10', repeat: { every: 1, unit: 'week' } }), '2026-12-01', '2036-12-31')).toHaveLength(60);
  });
});

describe('stato', () => {
  it('distingue scaduta, oggi, dentro il preavviso e più avanti', () => {
    expect(status(deadline({ date: '2026-12-05' }), TODAY)).toEqual({ status: 'overdue', days: -3 });
    expect(status(deadline({ date: TODAY }), TODAY)).toEqual({ status: 'due', days: 0 });
    expect(status(deadline({ date: '2026-12-15' }), TODAY)).toEqual({ status: 'soon', days: 7 });
    expect(status(deadline({ date: '2026-12-16' }), TODAY)).toEqual({ status: 'later', days: 8 });
    expect(status(deadline({ date: '2026-12-05', done: true }), TODAY).status).toBe('done');
    // L'urgenza sale man mano che la data si avvicina.
    expect([15, 9, 8, 6].map((day) => urgency(deadline({ date: `2026-12-${String(day).padStart(2, '0')}` }), TODAY))).toEqual([45, 80, 85, 92]);
    expect(urgency(deadline({ date: '2026-12-16' }), TODAY)).toBeUndefined();
  });
});

describe('aggiunta rapida', () => {
  it('capisce la data, toglie le parole che la introducono e indovina il tipo', () => {
    // Una data già passata quest'anno vale per l'anno prossimo.
    expect(parseQuickAdd('Bollo auto 31/1', NOW)).toEqual({ title: 'Bollo auto', date: '2027-01-31', kind: 'vehicle' });
    expect(parseQuickAdd('Bolletta luce 20/12', NOW)).toEqual({ title: 'Bolletta luce', date: '2026-12-20', kind: 'bill' });
    expect(parseQuickAdd('Passaporto entro il 5 marzo 2030', NOW)).toEqual({ title: 'Passaporto', date: '2030-03-05', kind: 'document' });
    expect(parseQuickAdd('Compleanno Anna 5 mar', NOW)).toEqual({ title: 'Compleanno Anna', date: '2027-03-05', kind: 'birthday' });
    expect(parseQuickAdd('Netflix tra 10 giorni', NOW)).toEqual({ title: 'Netflix', date: '2026-12-18', kind: 'subscription' });
    expect(parseQuickAdd('Dentist tomorrow', NOW)).toEqual({ title: 'Dentist', date: '2026-12-09', kind: 'health' });
    expect(parseQuickAdd('Car insurance 31 january', NOW)).toMatchObject({ title: 'Car insurance', date: '2027-01-31', kind: 'vehicle' });
    expect(parseQuickAdd('Revisione caldaia 15/01/2027', NOW)).toMatchObject({ date: '2027-01-15', kind: 'home' });
    // Importo e ripetizione non restano nel titolo.
    expect(parseQuickAdd('Bollo auto 20/12 180€', NOW)).toEqual({ title: 'Bollo auto', date: '2026-12-20', kind: 'vehicle', amount: 180 });
    expect(parseQuickAdd('Assicurazione casa 15/1 ogni 6 mesi € 99,50', NOW)).toEqual({
      title: 'Assicurazione casa',
      date: '2027-01-15',
      kind: 'home',
      amount: 99.5,
      repeat: { every: 6, unit: 'month' },
    });
  });

  it('senza una data valida lascia il titolo com’è', () => {
    expect(parseQuickAdd('Rinnovare patente', NOW)).toEqual({ title: 'Rinnovare patente', date: undefined, kind: 'document' });
    expect(parseQuickAdd('Abbonamento 9.99 al mese', NOW)).toMatchObject({ title: 'Abbonamento 9.99 al mese', date: undefined });
    expect(parseQuickAdd('Visita 31/2', NOW).date).toBeUndefined();
  });
});
