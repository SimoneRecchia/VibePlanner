import type { DateKey, IconName } from '@vibeplanner/core';

export type Kind = 'vehicle' | 'document' | 'bill' | 'subscription' | 'health' | 'home' | 'birthday' | 'other';

export const KINDS: Kind[] = ['vehicle', 'document', 'bill', 'subscription', 'health', 'home', 'birthday', 'other'];

export interface Repeat {
  every: number;
  unit: 'week' | 'month' | 'year';
}

export interface Deadline {
  title: string;
  kind: Kind;
  /** Prossima scadenza. */
  date: DateKey;
  repeat?: Repeat;
  /** Giorni di preavviso. */
  notice: number;
  /** Importo, facoltativo. */
  amount?: number;
  notes?: string;
  /** Solo per quelle senza ripetizione, quando sono fatte. */
  done?: boolean;
  doneAt?: number;
  /**
   * Giorno del mese scelto dall'utente, tenuto solo se è oltre il 28: dopo un mese corto
   * la scadenza torna lì (31 gen → 28 feb → 31 mar) invece di restare al 28.
   */
  anchor?: number;
}

/** Per ogni tipo: l'icona e i valori proposti quando si crea una scadenza. */
export const PRESETS: Record<Kind, { icon: IconName; notice: number; repeat?: Repeat }> = {
  vehicle: { icon: 'car-outline', notice: 30, repeat: { every: 1, unit: 'year' } },
  document: { icon: 'id-card-outline', notice: 60 },
  bill: { icon: 'receipt-outline', notice: 5, repeat: { every: 1, unit: 'month' } },
  subscription: { icon: 'card-outline', notice: 3, repeat: { every: 1, unit: 'month' } },
  health: { icon: 'medical-outline', notice: 14 },
  home: { icon: 'home-outline', notice: 14, repeat: { every: 1, unit: 'year' } },
  birthday: { icon: 'gift-outline', notice: 3, repeat: { every: 1, unit: 'year' } },
  other: { icon: 'alarm-outline', notice: 7 },
};

/** Un tipo che questa versione non conosce (dati arrivati da un altro telefono) vale come "altro". */
export const presetOf = (kind: Kind) => PRESETS[kind] ?? PRESETS.other;

/** Una scadenza nuova con i valori proposti per il suo tipo. */
export function fromPreset(title: string, date: DateKey, kind: Kind): Deadline {
  const { notice, repeat } = presetOf(kind);
  return { title, kind, date, notice, repeat };
}
