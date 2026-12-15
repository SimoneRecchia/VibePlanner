import { todayKey, type Collection, type DateKey, type Doc, type ModuleContext } from '@vibeplanner/core';

import { guessCategory, normalize } from './logic/categorize';
import { advancePlan, matchesProduct, parseItems, tripDue } from './logic/list';
import { isCategory, type BoughtItem, type CategoryId, type HistoryEntry, type Plan, type ShoppingItem } from './logic/types';

/** Servizio offerto agli altri moduli (che lo usano solo se "shopping" è installato). */
export interface ShoppingService {
  /** Crea o aggiorna la voce chiesta da un altro modulo: una sola per coppia source+key. */
  upsertExternal(input: {
    source: string;
    key: string;
    name: string;
    qty?: number;
    category?: string;
    due?: DateKey;
    note?: string;
    barcode?: string;
  }): string;
  /** Toglie la voce, a meno che sia già nel carrello. */
  removeExternal(source: string, key: string): void;
  /** Vero se la voce è in lista e non ancora comprata. */
  hasExternal(source: string, key: string): boolean;
  /** Aggiunta semplice: se c'è già una voce da comprare con lo stesso nome non la duplica. */
  add(input: { name: string; qty?: number; category?: string; barcode?: string }): string;
}

/** Servizi degli altri moduli visti da qui: dichiarati a mano perché possono non esserci. */
interface TasksLike {
  upsertExternal(input: { source: string; key: string; title: string; due?: DateKey; dueTime?: string; start?: DateKey; priority?: 1 | 2 | 3; duration?: string; notes?: string }): string;
  completeExternal(source: string, key: string): void;
  removeExternal(source: string, key: string): void;
}
interface PantryLike {
  openImport(items: { name: string; qty?: number; barcode?: string; category?: string }[]): void;
}

export interface ShoppingApi extends ShoppingService {
  items: Collection<ShoppingItem>;
  history: Collection<HistoryEntry>;
  /** Da comprare. */
  open(): Doc<ShoppingItem>[];
  /** Già nel carrello. */
  cart(): Doc<ShoppingItem>[];
  plan(): Plan;
  setPlan(plan: Plan): void;
  /** Entro quando va fatta la spesa (giorno scelto o prima scadenza di una voce). */
  due(): DateKey | undefined;
  /** "latte, 2 pane" → voci in lista. */
  addText(text: string): Doc<ShoppingItem>[];
  toggle(id: string): void;
  remove(id: string): void;
  /** Chiude la spesa: le voci nel carrello escono dalla lista e gli altri moduli vengono avvisati. */
  finish(): void;
  /** Codice a barre letto al supermercato: spunta la voce giusta o aggiunge il prodotto al carrello. */
  scanned(code: string): void;
  tasks(): TasksLike | undefined;
  pantry(): PantryLike | undefined;
}

const apis = new WeakMap<ModuleContext, ShoppingApi>();

export function shoppingApi(ctx: ModuleContext): ShoppingApi {
  let api = apis.get(ctx);
  if (!api) apis.set(ctx, (api = create(ctx)));
  return api;
}

function create(ctx: ModuleContext): ShoppingApi {
  const items = ctx.collection<ShoppingItem>('items');
  const history = ctx.collection<HistoryEntry>('history');
  const meta = ctx.collection<Plan>('meta');
  /** Voci di altri moduli che l'utente ha tolto a mano: non vanno rimesse finché chi le chiede non cambia idea. */
  const dismissed = ctx.collection<{ at: number }>('dismissed');
  const mark = (e: { source: string; key: string }) => `${e.source}:${e.key}`;

  const category = (name: string, wanted?: string): CategoryId => (isCategory(wanted) ? wanted : guessCategory(name));
  const findOpen = (name: string) => items.all().find((i) => !i.checked && normalize(i.name) === normalize(name));
  const findExternal = (source: string, key: string) => items.all().find((i) => i.external?.source === source && i.external.key === key);

  /** Aggiunge una voce; se ce n'è già una uguale da comprare ne aumenta la quantità. */
  const addItem = (input: { name: string; qty?: number; category?: string; barcode?: string }, sum: boolean): Doc<ShoppingItem> => {
    const name = input.name.trim();
    const existing = findOpen(name);
    if (existing) {
      return sum ? (items.update(existing.id, { qty: existing.qty + (input.qty ?? 1) }) ?? existing) : existing;
    }
    // Chi l'ha già comprata altre volte ritrova lo stesso reparto, anche se l'aveva corretto a mano.
    const known = history.get(normalize(name));
    return items.insert({
      name,
      qty: Math.max(1, input.qty ?? 1),
      category: isCategory(input.category) ? input.category : (known?.category ?? guessCategory(name)),
      checked: false,
      barcode: input.barcode ?? known?.barcode,
    });
  };

  const api: ShoppingApi = {
    items,
    history,
    open: () => items.all().filter((i) => !i.checked),
    cart: () => items.all().filter((i) => i.checked),
    plan: () => meta.get('plan') ?? {},
    setPlan: (plan) => void meta.put('plan', plan),
    due: () => tripDue(api.plan(), api.open()),

    addText: (text) => parseItems(text).map((parsed) => addItem(parsed, true)),

    toggle(id) {
      const item = items.get(id);
      if (item) items.update(id, { checked: !item.checked, checkedAt: item.checked ? undefined : Date.now() });
    },

    remove(id) {
      const item = items.get(id);
      if (!item) return;
      items.remove(id);
      const external = item.external;
      if (external) dismissed.put(mark(external), { at: Date.now() });
      const { id: _id, createdAt: _c, updatedAt: _u, ...data } = item;
      ctx.toast(ctx.t('removed', { name: item.name }), {
        label: ctx.t('undo'),
        run: () => {
          items.insert(data, id);
          if (external) dismissed.remove(mark(external));
        },
      });
    },

    finish() {
      const cart = api.cart();
      if (!cart.length) return;
      const now = Date.now();
      const bought: BoughtItem[] = cart.map((i) => ({ name: i.name, qty: i.qty, category: i.category, barcode: i.barcode, external: i.external }));
      for (const item of cart) {
        // Le voci arrivate da altri moduli (una medicina) non sono "cose che compro di solito".
        if (!item.external) {
          const key = normalize(item.name);
          const old = history.get(key);
          history.put(key, { name: item.name, category: item.category, count: (old?.count ?? 0) + 1, lastAt: now, barcode: item.barcode ?? old?.barcode });
        }
        items.remove(item.id);
      }
      api.setPlan({ ...advancePlan(api.plan(), todayKey(now)), doneFor: undefined });
      api.tasks()?.completeExternal('shopping', 'trip');
      ctx.events.emit('shopping.bought', { items: bought });

      // Con la Dispensa installata si propone subito di caricare quello che si è comprato.
      // Ci vanno anche le voci che la Dispensa stessa aveva chiesto di ricomprare; non quelle di altri moduli.
      const forPantry = bought.filter((b) => (!b.external || b.external.source === 'pantry') && b.category !== 'pharmacy');
      const pantry = ctx.settings.get<boolean>('askPantry') ? api.pantry() : undefined;
      if (pantry && forPantry.length) pantry.openImport(forPantry.map(({ name, qty, barcode, category }) => ({ name, qty, barcode, category })));
      else ctx.toast(ctx.t('finished', { count: bought.length }));
    },

    scanned(code) {
      const byCode = api.open().find((i) => i.barcode === code);
      if (byCode) {
        api.toggle(byCode.id);
        ctx.toast(ctx.t('scan.checked', { name: byCode.name }));
        return;
      }
      void ctx.products.lookup(code).then((product) => {
        if (!product) {
          ctx.toast(ctx.t('scan.unknown'));
          return;
        }
        const match = api.open().find((i) => matchesProduct(i.name, product.name));
        if (match) {
          items.update(match.id, { checked: true, checkedAt: Date.now(), barcode: code });
          ctx.toast(ctx.t('scan.checked', { name: match.name }));
          return;
        }
        // Non era in lista: è una cosa comprata in più, va direttamente nel carrello.
        const added = items.insert({ name: product.name, qty: 1, category: guessCategory(product.name), checked: true, checkedAt: Date.now(), barcode: code });
        ctx.toast(ctx.t('scan.added', { name: product.name }), { label: ctx.t('undo'), run: () => items.remove(added.id) });
      });
    },

    // --- servizio per gli altri moduli ---------------------------------------------------
    upsertExternal(input) {
      const existing = findExternal(input.source, input.key);
      const data = {
        name: input.name,
        qty: Math.max(1, input.qty ?? 1),
        category: category(input.name, input.category),
        due: input.due,
        note: input.note,
        barcode: input.barcode,
      };
      if (existing) {
        // Chi ci chiama lo fa a ogni aggiornamento: scriviamo solo se qualcosa è cambiato, e non tocchiamo il carrello.
        const changed = (Object.keys(data) as (keyof typeof data)[]).some((k) => existing[k] !== data[k]);
        if (changed && !existing.checked) items.update(existing.id, data);
        return existing.id;
      }
      if (dismissed.get(mark(input))) return '';
      return items.insert({ ...data, checked: false, external: { source: input.source, key: input.key } }).id;
    },

    removeExternal(source, key) {
      const item = findExternal(source, key);
      if (item && !item.checked) items.remove(item.id);
      if (dismissed.get(mark({ source, key }))) dismissed.remove(mark({ source, key }));
    },

    hasExternal(source, key) {
      const item = findExternal(source, key);
      return !!item && !item.checked;
    },

    add: (input) => addItem(input, false).id,

    tasks: () => (ctx.modules.isInstalled('tasks') ? ctx.services.get<TasksLike>('tasks') : undefined),
    pantry: () => (ctx.modules.isInstalled('pantry') ? ctx.services.get<PantryLike>('pantry') : undefined),
  };
  return api;
}
