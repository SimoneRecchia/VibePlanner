import { describe, expect, it } from 'vitest';

import { parseQuickAdd } from '../modules/habits/src/logic/quickAdd';
import { bestStreak, lastDays, rate, streak } from '../modules/habits/src/logic/streak';

// Martedì 8 dicembre 2026.
const TODAY = '2026-12-08';
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const created = (day: string) => new Date(`${day}T09:00`).getTime();
const days = (...list: string[]) => new Set(list);

describe('serie', () => {
  it('oggi non ancora fatto non interrompe la serie', () => {
    const habit = { days: EVERY_DAY, createdAt: created('2026-12-01') };
    expect(streak(habit, days('2026-12-05', '2026-12-06', '2026-12-07'), TODAY)).toBe(3);
    expect(streak(habit, days('2026-12-05', '2026-12-06', '2026-12-07', TODAY), TODAY)).toBe(4);
  });

  it('salta i giorni in cui l’abitudine non è prevista', () => {
    // Lunedì, mercoledì e venerdì: tra una volta e l'altra ci sono giorni liberi.
    const habit = { days: [1, 3, 5], createdAt: created('2026-11-01') };
    expect(streak(habit, days('2026-12-02', '2026-12-04', '2026-12-07'), TODAY)).toBe(3);
  });

  it('un giorno saltato la interrompe, ma non i giorni prima che l’abitudine esistesse', () => {
    const habit = { days: EVERY_DAY, createdAt: created('2026-12-01') };
    const done = days('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-06', '2026-12-07');
    expect(streak(habit, done, TODAY)).toBe(2);
    expect(bestStreak(habit, done, TODAY)).toBe(4);
    expect(rate(habit, done, TODAY)).toBeCloseTo(6 / 7);
    // Nata domenica 6: fatta tutti i giorni da allora.
    expect(rate({ days: EVERY_DAY, createdAt: created('2026-12-06') }, days('2026-12-06', '2026-12-07'), TODAY)).toBe(1);
  });

  it('prepara i pallini degli ultimi giorni', () => {
    const habit = { days: [1, 3, 5], createdAt: created('2026-11-01') };
    // Da mercoledì 2 a martedì 8: venerdì 4 è saltato.
    expect(lastDays(habit, days('2026-12-02', '2026-12-07'), TODAY)).toEqual(['done', 'off', 'missed', 'off', 'off', 'done', 'off']);
    // Nata domenica 6 e non fatta subito: sabato 5 non è un giorno saltato, oggi è ancora da fare.
    expect(lastDays({ days: EVERY_DAY, createdAt: created('2026-12-06') }, days('2026-12-07'), TODAY, 4)).toEqual(['off', 'missed', 'done', 'todo']);
  });
});

describe('aggiunta rapida', () => {
  it('capisce orario e giorni, e lascia stare i numeri del titolo', () => {
    expect(parseQuickAdd('Leggere 10 pagine alle 21')).toEqual({ title: 'Leggere 10 pagine', days: EVERY_DAY, reminder: '21:00' });
    expect(parseQuickAdd('Palestra lun mer ven alle 18:30')).toEqual({ title: 'Palestra', days: [1, 3, 5], reminder: '18:30' });
    expect(parseQuickAdd('Camminare ogni giorno')).toEqual({ title: 'Camminare', days: EVERY_DAY });
    expect(parseQuickAdd('Yoga weekend at 9pm')).toEqual({ title: 'Yoga', days: [0, 6], reminder: '21:00' });
    expect(parseQuickAdd('Riordinare il sabato 7:30')).toEqual({ title: 'Riordinare', days: [6], reminder: '07:30' });
    expect(parseQuickAdd('Call mum weekdays')).toMatchObject({ title: 'Call mum', days: [1, 2, 3, 4, 5] });
    // Senza "alle" un numero resta nel titolo; "sun" da solo è una parola, non la domenica.
    expect(parseQuickAdd('A letto entro le 23')).toEqual({ title: 'A letto entro le 23', days: EVERY_DAY });
    expect(parseQuickAdd('Get some sun')).toEqual({ title: 'Get some sun', days: EVERY_DAY });
  });
});
