import { parseNamedQuantities, type Collection, type Doc, type ModuleContext } from '@vibeplanner/core';

import { findExisting, isLow, mergeIncoming } from './logic/stock';
import type { Incoming, Location, Product } from './logic/types';

/** Servizio offerto agli altri moduli (che lo usano solo se "pantry" è installato). */
export interface PantryService {
  /** Apre "Carica in dispensa" con queste voci già pronte da scegliere (es. la spesa appena fatta). */
  openImport(items: { name: string; qty?: number; barcode?: string; category?: string }[]): void;
  /** Aggiunge subito i prodotti: se uno c'è già, somma la quantità. */
  addProducts(items: { name: string; qty?: number; barcode?: string; category?: string }[]): void;
  /** Vero se in casa c'è un prodotto con quel codice o quel nome. */
  has(input: { name?: string; barcode?: string }): boolean;
}

/** Servizio "shopping" (modulo Spesa) visto da qui: dichiarato a mano perché può non esserci. */
interface ShoppingLike {
  upsertExternal(input: { source: string; key: string; name: string; qty?: number; category?: string; barcode?: string }): string;
  removeExternal(source: string, key: string): void;
  hasExternal(source: string, key: string): boolean;
}

export interface PantryApi extends PantryService {
  products: Collection<Product>;
  /** Voci in attesa nella schermata "Carica in dispensa". */
  pending: Incoming[];
  warnDays(): number;
  /** Carica un prodotto, sommandolo a quello che c'è già. */
  load(incoming: Incoming): Doc<Product>;
  /** "2 latte, pasta" → prodotti in dispensa. */
  addText(text: string, location?: Location): Doc<Product>[];
  /** Più o meno uno: quando finisce (o scende sotto la soglia) entra in gioco la lista della spesa. */
  change(id: string, delta: number): void;
  remove(id: string): void;
  toShopping(product: Doc<Product>): void;
  inShoppingList(id: string): boolean;
  shopping(): ShoppingLike | undefined;
}

const apis = new WeakMap<ModuleContext, PantryApi>();

export function pantryApi(ctx: ModuleContext): PantryApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

function create(ctx: ModuleContext): PantryApi {
  const products = ctx.collection<Product>('products');

  const api: PantryApi = {
    products,
    pending: [],
    warnDays: () => ctx.settings.get<number>('warnDays') ?? 3,

    load(incoming) {
      const existing = findExisting(products.all(), incoming);
      const next = mergeIncoming(existing, incoming);
      const doc = existing ? (products.update(existing.id, next) ?? existing) : products.insert(next);
      // È tornato in casa: se era stato chiesto alla lista della spesa non serve più.
      if (!isLow(doc)) api.shopping()?.removeExternal('pantry', doc.id);
      return doc;
    },

    addText: (text, location) => parseNamedQuantities(text).map((p) => api.load({ ...p, location })),

    change(id, delta) {
      const product = products.get(id);
      if (!product) return;
      const qty = Math.max(0, product.qty + delta);
      if (qty === product.qty) return;
      const wasLow = isLow(product);
      const next = products.update(id, { qty, expiry: qty === 0 ? undefined : product.expiry }) ?? product;
      const shopping = api.shopping();
      if (!isLow(next)) {
        shopping?.removeExternal('pantry', id);
        return;
      }
      if (wasLow && qty > 0) return;
      const undo = () => void products.update(id, { qty: product.qty, expiry: product.expiry });
      const text = ctx.t(qty === 0 ? 'low.finished' : 'low.running', { name: product.name });
      if (!shopping) {
        if (qty === 0) ctx.toast(text, { label: ctx.t('undo'), run: undo });
      } else if (ctx.settings.get<boolean>('autoShopping')) {
        api.toShopping(next);
        ctx.toast(`${text} · ${ctx.t('low.added')}`, {
          label: ctx.t('undo'),
          run: () => {
            undo();
            shopping.removeExternal('pantry', id);
          },
        });
      } else {
        ctx.toast(text, { label: ctx.t('low.add'), run: () => api.toShopping(next) });
      }
    },

    remove(id) {
      const product = products.get(id);
      if (!product) return;
      products.remove(id);
      api.shopping()?.removeExternal('pantry', id);
      const { id: _id, createdAt: _c, updatedAt: _u, ...data } = product;
      ctx.toast(ctx.t('removed', { name: product.name }), { label: ctx.t('undo'), run: () => void products.insert(data, id) });
    },

    toShopping(product) {
      api.shopping()?.upsertExternal({ source: 'pantry', key: product.id, name: product.name, category: product.category, barcode: product.barcode });
    },

    inShoppingList: (id) => api.shopping()?.hasExternal('pantry', id) ?? false,

    shopping: () => (ctx.modules.isInstalled('shopping') ? ctx.services.get<ShoppingLike>('shopping') : undefined),

    // --- servizio per gli altri moduli ---------------------------------------------------
    openImport(items) {
      api.pending = items.map((i) => ({ ...i }));
      ctx.nav.open('import');
    },

    addProducts(items) {
      for (const item of items) api.load(item);
    },

    has: (input) => {
      const found = findExisting(products.all(), { name: input.name ?? '', barcode: input.barcode });
      return !!found && found.qty > 0;
    },
  };
  return api;
}
