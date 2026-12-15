import { daysBetween, fromDateKey, normalizeText, type DateKey } from '@vibeplanner/core';

import type { Incoming, Location, Product } from './types';

const FRIDGE = /(^| )(latte|yogurt|formagg|mozzarell|burro|uov|prosciutt|salame|affettat|carne|pollo|pesce|salmone|insalat|panna|ricotta|stracchino|mascarpone|milk|cheese|butter|eggs?|meat|chicken|fish|ham|cream)/;
const FREEZER = /(^| )(surgelat|gelat|ghiaccio|frozen|ice cream)/;

/** Dove si tiene di solito: dal reparto della spesa se c'è, altrimenti dal nome. */
export function guessLocation(name: string, category?: string): Location {
  if (category === 'frozen') return 'freezer';
  if (category === 'dairy' || category === 'meat' || category === 'produce') return 'fridge';
  const text = normalizeText(name);
  if (FREEZER.test(text)) return 'freezer';
  if (!category && FRIDGE.test(text)) return 'fridge';
  return 'pantry';
}

export type ExpiryStatus = 'none' | 'ok' | 'soon' | 'today' | 'expired';

/** A che punto è la scadenza di un prodotto che c'è ancora in casa. */
export function expiryOf(product: Pick<Product, 'expiry' | 'qty'>, now: number | Date, warnDays: number): { status: ExpiryStatus; days: number } {
  if (!product.expiry || product.qty <= 0) return { status: 'none', days: Infinity };
  const days = daysBetween(now, fromDateKey(product.expiry));
  return { status: days < 0 ? 'expired' : days === 0 ? 'today' : days <= warnDays ? 'soon' : 'ok', days };
}

/** Finito o sotto la soglia scelta: è da ricomprare. */
export function isLow(product: Pick<Product, 'qty' | 'min'>): boolean {
  return product.qty <= (product.min ?? 0);
}

/** Lo stesso prodotto già in elenco: prima per codice a barre, poi per nome. */
export function findExisting<P extends Product>(products: P[], incoming: Pick<Incoming, 'name' | 'barcode'>): P | undefined {
  if (incoming.barcode) {
    const byCode = products.find((p) => p.barcode === incoming.barcode);
    if (byCode) return byCode;
  }
  const name = normalizeText(incoming.name);
  return name ? products.find((p) => normalizeText(p.name) === name) : undefined;
}

const earliest = (a?: DateKey, b?: DateKey) => (a && b ? (a < b ? a : b) : (a ?? b));

/**
 * Cosa cambia caricando un prodotto: se c'è già si sommano le quantità (e conta la scadenza più
 * vicina tra le confezioni in casa), altrimenti nasce un prodotto nuovo.
 */
export function mergeIncoming(existing: Product | undefined, incoming: Incoming): Product {
  const qty = Math.max(1, incoming.qty ?? 1);
  if (!existing) {
    return {
      name: incoming.name.trim(),
      brand: incoming.brand,
      qty,
      location: incoming.location ?? guessLocation(incoming.name, incoming.category),
      expiry: incoming.expiry,
      barcode: incoming.barcode,
      category: incoming.category,
    };
  }
  return {
    ...existing,
    qty: existing.qty + qty,
    // Di una confezione finita la vecchia scadenza non conta più.
    expiry: existing.qty > 0 ? earliest(existing.expiry, incoming.expiry) : incoming.expiry,
    location: incoming.location ?? existing.location,
    barcode: existing.barcode ?? incoming.barcode,
    brand: existing.brand ?? incoming.brand,
    category: existing.category ?? incoming.category,
  };
}
