import type { DateKey } from '@vibeplanner/core';

/** Reparti, nell'ordine in cui di solito si incontrano facendo il giro del negozio. */
export const CATEGORY_IDS = ['produce', 'bakery', 'dairy', 'meat', 'pantry', 'frozen', 'drinks', 'home', 'care', 'pharmacy', 'other'] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export function isCategory(value: string | undefined): value is CategoryId {
  return !!value && (CATEGORY_IDS as readonly string[]).includes(value);
}

export interface ShoppingItem {
  name: string;
  qty: number;
  category: CategoryId;
  /** Già nel carrello: resta in lista finché non si chiude la spesa. */
  checked: boolean;
  checkedAt?: number;
  /** "Mi serve entro". */
  due?: DateKey;
  /** Se mostrare la data sul calendario comune (di default sì per le voci scritte dall'utente). */
  onCalendar?: boolean;
  note?: string;
  barcode?: string;
  /** Voce chiesta da un altro modulo (una medicina che sta finendo, un prodotto finito in dispensa). */
  external?: { source: string; key: string };
}

/** Cosa si compra di solito: serve per i suggerimenti. L'id è il nome normalizzato. */
export interface HistoryEntry {
  name: string;
  category: CategoryId;
  count: number;
  lastAt: number;
  barcode?: string;
}

/** Quando si va a fare la spesa. */
export interface Plan {
  date?: DateKey;
  time?: string;
  weekly?: boolean;
  /** Giorno della spesa già segnata come fatta dagli impegni: per non ricreare lo stesso impegno. */
  doneFor?: DateKey;
}

/** Una voce comprata, come la ricevono gli altri moduli nell'evento `shopping.bought`. */
export interface BoughtItem {
  name: string;
  qty: number;
  category: CategoryId;
  barcode?: string;
  external?: { source: string; key: string };
}
