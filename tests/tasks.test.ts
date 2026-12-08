import { describe, expect, it } from 'vitest';

import type { Doc } from '../packages/core/src/types';
import { parseQuickAdd } from '../modules/tasks/src/logic/quickAdd';
import { nextOccurrence } from '../modules/tasks/src/logic/repeat';
import { rankTasks, scoreTask } from '../modules/tasks/src/logic/score';
import type { Task } from '../modules/tasks/src/logic/types';

// Martedì 8 dicembre 2026, ore 10.
const NOW = new Date(2026, 11, 8, 10, 0).getTime();

let seq = 0;
function task(patch: Partial<Task> & { title: string }): Doc<Task> {
  seq += 1;
  return { duration: 's', priority: 2, done: false, id: `t${seq}`, createdAt: NOW - seq, updatedAt: NOW, ...patch };
}

describe('ordine degli impegni', () => {
  it('mette prima ciò che è scaduto, poi ciò che scade presto, poi il resto', () => {
    const ranked = rankTasks(
      [
        task({ title: 'senza data' }),
        task({ title: 'tra un mese', due: '2027-01-08' }),
        task({ title: 'tra tre giorni', due: '2026-12-11' }),
        task({ title: 'domani', due: '2026-12-09' }),
        task({ title: 'scaduto', due: '2026-12-05' }),
      ],
      NOW,
    );
    expect(ranked.slice(0, 3).map((s) => s.task.title)).toEqual(['scaduto', 'domani', 'tra tre giorni']);
    expect(ranked[0].tone).toBe('danger');
  });

  it('un lavoro lungo va iniziato prima: conta il tempo che serve, non solo la scadenza', () => {
    const long = scoreTask(task({ title: 'tesi', due: '2026-12-18', duration: 'xl' }), NOW);
    const short = scoreTask(task({ title: 'telefonata', due: '2026-12-18', duration: 'xs' }), NOW);
    expect(long.score).toBeGreaterThan(short.score);
    expect(long.latestStart! < short.latestStart!).toBe(true);
    expect(long.reasons[0].key).toBe('atRisk');
  });

  it('a parità di scadenza vince la priorità più alta', () => {
    const ranked = rankTasks([task({ title: 'bassa', due: '2026-12-12', priority: 1 }), task({ title: 'alta', due: '2026-12-12', priority: 3 })], NOW);
    expect(ranked[0].task.title).toBe('alta');
  });

  it('nasconde gli impegni fatti, rimandati o non ancora iniziabili', () => {
    const ranked = rankTasks(
      [
        task({ title: 'fatto', done: true }),
        task({ title: 'rimandato', snoozedUntil: NOW + 3_600_000 }),
        task({ title: 'non ancora', start: '2026-12-20' }),
        task({ title: 'visibile' }),
      ],
      NOW,
    );
    expect(ranked.map((s) => s.task.title)).toEqual(['visibile']);
  });
});

describe('aggiunta rapida', () => {
  it('capisce data, durata e priorità', () => {
    expect(parseQuickAdd('Pagare bollo auto venerdì 30m !', NOW)).toEqual({ title: 'Pagare bollo auto', due: '2026-12-11', priority: 3, duration: 's' });
    expect(parseQuickAdd('Relazione entro 20/12 3h', NOW)).toMatchObject({ title: 'Relazione', due: '2026-12-20', duration: 'm' });
    expect(parseQuickAdd('Chiamare il dentista domani', NOW)).toMatchObject({ title: 'Chiamare il dentista', due: '2026-12-09' });
    // Una data già passata quest'anno vale per l'anno prossimo.
    expect(parseQuickAdd('Bollo 15/1', NOW).due).toBe('2027-01-15');
  });

  it('non rovina un titolo che non contiene date', () => {
    expect(parseQuickAdd('Rinnovare passaporto', NOW)).toEqual({ title: 'Rinnovare passaporto', due: undefined, priority: undefined, duration: undefined });
    expect(parseQuickAdd('domani', NOW).title).toBe('domani');
  });
});

describe('impegni ricorrenti', () => {
  it('riparte dalla scadenza prevista e salta le occorrenze già passate', () => {
    const next = nextOccurrence(task({ title: 'affitto', due: '2026-10-05', repeat: { every: 1, unit: 'month' } }), '2026-12-08');
    expect(next?.due).toBe('2027-01-05');
    expect(next?.done).toBe(false);
  });
});
