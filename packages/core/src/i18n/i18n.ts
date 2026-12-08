import type { Dict, Lang, TParams, Translations } from '../types';

function lookup(dict: Dict | undefined, key: string): string | undefined {
  let node: string | Dict | undefined = dict;
  for (const part of key.split('.')) {
    if (!node || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * Traduzioni per namespace (uno per modulo più "core").
 * Plurali: se `params.count` è presente si cerca prima `chiave_one` (count === 1) o `chiave_other`.
 */
export class I18n {
  private dicts = new Map<string, Translations>();
  private listeners = new Set<() => void>();

  constructor(public lang: Lang = 'it') {}

  register(ns: string, translations: Translations) {
    this.dicts.set(ns, translations);
  }

  setLang(lang: Lang) {
    if (lang === this.lang) return;
    this.lang = lang;
    this.listeners.forEach((l) => l());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  t(ns: string, key: string, params?: TParams): string {
    const tr = this.dicts.get(ns);
    const find = (k: string) => lookup(tr?.[this.lang], k) ?? lookup(tr?.it, k);
    let text: string | undefined;
    if (params && typeof params.count === 'number') {
      text = find(`${key}_${params.count === 1 ? 'one' : 'other'}`);
    }
    text ??= find(key);
    if (text === undefined) return key;
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (m, name: string) =>
      params[name] === undefined ? m : String(params[name]),
    );
  }
}

/** Elenco piatto delle chiavi di un dizionario (usato dai test per confrontare le lingue). */
export function flatKeys(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([k, v]) =>
    typeof v === 'string' ? [prefix + k] : flatKeys(v, `${prefix}${k}.`),
  );
}
