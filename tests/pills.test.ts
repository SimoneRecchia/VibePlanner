import { describe, expect, it } from 'vitest';

import { encodeCode32, isValidAic, parseScan } from '../modules/pills/src/logic/barcode';
import { decodeShard, encodeShard, searchNames, toPackage } from '../modules/pills/src/logic/drugdb';
import { parsePackage } from '../modules/pills/src/logic/package';
import { occurrences } from '../modules/pills/src/logic/schedule';
import { autoLeadDays, currentStock, forecast } from '../modules/pills/src/logic/stock';
import type { Medicine, Schedule } from '../modules/pills/src/logic/types';

// Martedì 8 dicembre 2026, ore 10.
const NOW = new Date(2026, 11, 8, 10, 0).getTime();
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).getTime();

function med(patch: Partial<Medicine>): Medicine & { id: string } {
  return {
    id: 'm1',
    name: 'Prova',
    unit: 'tablet',
    schedule: { kind: 'daily', doses: [{ time: '08:00', qty: 1 }] },
    stock: 10,
    stockAt: NOW,
    remindIntake: false,
    ...patch,
  };
}

describe('anticipo predefinito dell’avviso', () => {
  it('una al mese con una rimasta: c’è tempo, ma l’avviso arriva prima della presa scoperta', () => {
    const monthly: Schedule = { kind: 'monthly', day: 20, doses: [{ time: '09:00', qty: 1 }] };
    const f = forecast(med({ schedule: monthly, stock: 1, packageSize: 3 }), [], NOW, 'auto');
    // Copre il 20 dicembre, resta scoperto il 20 gennaio.
    expect(new Date(f.runOutAt!).getMonth()).toBe(0);
    expect(f.status).toBe('ok');
    expect(f.leadDays).toBeGreaterThanOrEqual(7);
  });

  it('quattro al giorno con sette rimaste: finisce domani, è urgente', () => {
    const doses = ['08:00', '12:00', '16:00', '20:00'].map((time) => ({ time, qty: 1 }));
    const f = forecast(med({ schedule: { kind: 'daily', doses }, stock: 7, packageSize: 28 }), [], NOW, 'auto');
    expect(f.daysLeft).toBeLessThan(2);
    expect(f.status).toBe('urgent');
    // Una confezione dura una settimana: l'anticipo resta corto, altrimenti l'avviso sarebbe sempre acceso.
    expect(f.leadDays).toBeLessThanOrEqual(3);
  });

  it('cresce se serve la ricetta, se la confezione dura a lungo o se il farmaco è carente', () => {
    const base = autoLeadDays({ rate: 1, packUnits: 30, supply: 'otc' });
    expect(autoLeadDays({ rate: 1, packUnits: 30, supply: 'rx' })).toBeGreaterThan(base);
    expect(autoLeadDays({ rate: 1, packUnits: 90, supply: 'otc' })).toBeGreaterThan(base);
    expect(autoLeadDays({ rate: 1, packUnits: 30, supply: 'otc', shortage: true })).toBeGreaterThan(base);
    expect(autoLeadDays({ rate: 4, packUnits: 8, supply: 'hospital' })).toBe(1);
  });
});

describe('scorta', () => {
  const daily = med({ stock: 10, stockAt: at(5, 12) });

  it('in automatico scala le prese programmate, tranne quelle saltate', () => {
    expect(currentStock(daily, [], NOW, 'auto')).toBe(7); // 6, 7 e 8 dicembre alle 8
    const skipped = [{ medId: 'm1', at: at(7, 8), status: 'skipped' as const, qty: 1, scheduled: true }];
    expect(currentStock(daily, skipped, NOW, 'auto')).toBe(8);
  });

  it('in modalità "solo confermate" scala solo ciò che è stato segnato', () => {
    const taken = [{ medId: 'm1', at: at(6, 8), status: 'taken' as const, qty: 1, scheduled: true }];
    expect(currentStock(daily, taken, NOW, 'confirmed')).toBe(9);
  });

  it('chi conta poche unità intere non viene avvisato finché non finiscono', () => {
    const bottle = med({ unit: 'piece', stock: 1, schedule: { kind: 'asNeeded', doses: [], perWeek: 0 } });
    expect(forecast(bottle, [], NOW, 'auto').status).toBe('ok');
    expect(forecast({ ...bottle, stock: 0 }, [], NOW, 'auto').status).toBe('out');
  });

  it('i cicli (21 giorni sì, 7 no) rispettano la pausa', () => {
    const cycle: Schedule = { kind: 'cycle', on: 21, off: 7, anchor: '2026-12-01', doses: [{ time: '08:00', qty: 1 }] };
    const days = occurrences(cycle, at(1, 0), at(31, 23)).map((o) => new Date(o.at).getDate());
    expect(days).toEqual([...Array.from({ length: 21 }, (_, i) => i + 1), 29, 30, 31]);
  });
});

describe('codici a barre', () => {
  it('legge il bollino (Code 39), il Code 32 e l’AIC digitato a mano', () => {
    expect(isValidAic('012745182')).toBe(true);
    expect(isValidAic('012745183')).toBe(false);
    expect(parseScan({ type: 'code39', data: 'A012745182' })).toEqual({ aic: '012745182' });
    expect(parseScan({ type: 'code39', data: encodeCode32('012745182') })).toEqual({ aic: '012745182' });
    expect(parseScan({ type: 'manual', data: '12745182' })).toEqual({ aic: '012745182' });
  });

  it('legge scadenza e lotto dal DataMatrix', () => {
    const scan = parseScan({ type: 'datamatrix', data: '010803213200001217280600102AB34\u001d21SERIALE1' });
    expect(scan).toMatchObject({ gtin: '8032132000012', expiry: '2028-06-30', lot: '2AB34', serial: 'SERIALE1' });
  });

  it('un EAN qualsiasi resta un codice commerciale', () => {
    expect(parseScan({ type: 'ean13', data: '8001234567890' })).toEqual({ gtin: '8001234567890' });
  });
});

describe('banca dati dei farmaci', () => {
  it('ricava le unità dalla descrizione della confezione', () => {
    expect(parsePackage('1000 MG COMPRESSE - 16 COMPRESSE')).toEqual({ units: 16, unit: 'tablet' });
    expect(parsePackage('20 MG COMPRESSE GASTRORESISTENTI- 28 COMPRESSE IN BLISTER')).toEqual({ units: 28, unit: 'tablet' });
    expect(parsePackage('75 MG CAPSULA RIGIDA - USO ORALE- BLISTER (AL/AL) 60 X 1 CAPSULA')).toEqual({ units: 60, unit: 'capsule' });
    expect(parsePackage('2 MILIARDI/5 ML SOSPENSIONE ORALE- 20 FLACONCINI 5 ML')).toEqual({ units: 20, unit: 'vial' });
    expect(parsePackage('20 MG/G CREMA- 1 TUBO DA 30 G')).toEqual({ units: 1, unit: 'pack' });
  });

  it('una riga AIFA sopravvive alla compressione in frammenti', () => {
    const pkg = toPackage({
      CODICE_AIC: '012745182',
      DENOMINAZIONE: 'TACHIPIRINA',
      DESCRIZIONE: ' 1000 MG COMPRESSE - 16 COMPRESSE',
      CODICE_DITTA: '219',
      RAGIONE_SOCIALE: 'ANGELINI',
      STATO_AMMINISTRATIVO: 'Autorizzata',
      FORMA: 'Compressa',
      CODICE_ATC: 'N02BE01',
      PA_ASSOCIATI: 'PARACETAMOLO',
      FORNITURA: 'Medicinali soggetti a prescrizione medica',
    })!;
    expect(pkg).toMatchObject({ aic: '012745182', name: 'TACHIPIRINA', units: 16, unit: 'tablet', supply: 'rx' });
    expect(decodeShard(encodeShard([pkg]))).toEqual([pkg]);
  });

  it('cerca per nome ignorando maiuscole e accenti', () => {
    const index = { v: 1, names: [['TACHIPIRINA', '012745'], ['TACHIDOL', '034329'], ['MOMENT', '025669']] as [string, string][] };
    expect(searchNames(index, 'tachip').map((n) => n[0])).toEqual(['TACHIPIRINA']);
    expect(searchNames(index, 'TACHI')).toHaveLength(2);
  });
});
