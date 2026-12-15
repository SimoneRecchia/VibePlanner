import type { DateKey } from '@vibeplanner/core';

export const LOCATIONS = ['pantry', 'fridge', 'freezer'] as const;
export type Location = (typeof LOCATIONS)[number];

export interface Product {
  name: string;
  brand?: string;
  /** Quante confezioni (o pezzi) ci sono in casa. A zero il prodotto resta in elenco come "finito". */
  qty: number;
  location: Location;
  /** La scadenza più vicina tra le confezioni in casa. */
  expiry?: DateKey;
  barcode?: string;
  /** Reparto della lista della spesa, se il prodotto arriva da lì. */
  category?: string;
  /** Sotto o a questa quantità va ricomprato (di default 0: quando finisce). */
  min?: number;
  note?: string;
}

/** Un prodotto in arrivo: dalla spesa appena fatta, da un codice a barre, dall'aggiunta rapida. */
export interface Incoming {
  name: string;
  qty?: number;
  barcode?: string;
  category?: string;
  brand?: string;
  expiry?: DateKey;
  location?: Location;
}
