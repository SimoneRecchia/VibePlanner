import { EventBus } from './events';
import { I18n } from './i18n/i18n';
import { coreTranslations } from './i18n/translations';
import { NotificationCenter } from './notifications';
import { fetchProduct, isProductCode } from './products';
import type { NotificationPlatform } from './platform/notificationTypes';
import { DocStore, type StorageBackend } from './store/store';
import { SyncEngine } from './sync/engine';
import type {
  CalendarEvent,
  Collection,
  IconName,
  InstallSuggestion,
  ItemAction,
  Lang,
  LevelItem,
  ModuleContext,
  ModuleDefinition,
  ModuleScreen,
  ModuleSettings,
  ModuleSummary,
  NowItem,
  ProductInfo,
  QuickAdd,
  ScanHandler,
  ScanInput,
  SettingDef,
  SettingValue,
  Tip,
  TParams,
} from './types';

/** Navigazione fornita dall'app: il core non conosce il router. */
export interface Navigator {
  openModuleScreen(moduleId: string, screen: string, params?: Record<string, string>, replace?: boolean): void;
  /** Schermata principale del modulo: la sua scheda nella barra in basso, se ne ha una. */
  openModuleHome(moduleId: string): void;
  back(): void;
  /** `moduleId`: il modulo da cui si apre il lettore, che avrà la precedenza sul codice letto. */
  openScanner(moduleId?: string): void;
  openModuleSettings(moduleId: string): void;
  openCalendar(day?: string): void;
  openUrl(url: string): void;
}

const noNavigator: Navigator = {
  openModuleScreen() {},
  openModuleHome() {},
  back() {},
  openScanner() {},
  openModuleSettings() {},
  openCalendar() {},
  openUrl() {},
};

export interface CoreOptions {
  backend: StorageBackend;
  notifications: NotificationPlatform;
  /** Catalogo: tutti i moduli che l'app conosce, installati o no. */
  modules: ModuleDefinition[];
  deviceLang?: Lang;
  clock?: () => number;
}

export type LangPref = 'system' | Lang;

interface Prefs {
  lang: LangPref;
  onboarded: boolean;
}

interface ActiveModule {
  def: ModuleDefinition;
  ctx: ModuleContext | undefined;
  screens: Record<string, ModuleScreen>;
  home: string | null;
  now: ((now: Date) => NowItem[])[];
  summaries: ((now: Date) => ModuleSummary | undefined)[];
  quickAdds: QuickAdd[];
  related: ((text: string) => ItemAction[])[];
  calendar: ((from: Date, to: Date) => CalendarEvent[])[];
  scanners: ScanHandler[];
  levels: ((now: Date) => LevelItem[])[];
  tips: ((now: Date) => Tip[])[];
  suggestions: (() => InstallSuggestion[])[];
  refresh: (() => void)[];
  settingDefs: SettingDef[];
  dispose: (() => void)[];
}

export type Owned<T> = T & { moduleId: string; color: string };

export interface ToastMessage {
  id: number;
  message: string;
  action?: ItemAction;
}

export class Core {
  readonly store: DocStore;
  readonly events = new EventBus();
  readonly i18n = new I18n();
  readonly notifications: NotificationCenter;
  readonly sync: SyncEngine;
  navigator: Navigator = noNavigator;

  private catalog = new Map<string, ModuleDefinition>();
  private active = new Map<string, ActiveModule>();
  private services = new Map<string, { owner: string; impl: unknown }>();
  private meta: Collection<Record<string, unknown>>;
  private listeners = new Set<() => void>();
  private toastListeners = new Set<(t: ToastMessage) => void>();
  private toastSeq = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshing = false;
  private deviceLang: Lang;
  private clock: () => number;
  private backend: StorageBackend;
  version = 0;
  started = false;

  constructor(opts: CoreOptions) {
    this.clock = opts.clock ?? Date.now;
    this.deviceLang = opts.deviceLang ?? 'it';
    this.backend = opts.backend;
    this.store = new DocStore(opts.backend, this.clock);
    this.meta = this.store.collection('core/meta');
    this.notifications = new NotificationCenter(opts.notifications, (id) => this.catalog.has(id), this.clock);
    this.notifications.onOpenRoute = (moduleId, screen, params) =>
      this.navigator.openModuleScreen(moduleId, screen, params);
    this.sync = new SyncEngine(this.store, this.clock);
    this.i18n.register('core', coreTranslations);
    for (const def of opts.modules) {
      this.catalog.set(def.manifest.id, def);
      this.i18n.register(def.manifest.id, def.translations);
    }
  }

  // --- ciclo di vita ----------------------------------------------------------

  private starting: Promise<void> | null = null;

  /** Carica i dati e avvia i moduli installati. Chiamarla più volte non fa danni. */
  start(): Promise<void> {
    return (this.starting ??= this.boot());
  }

  private async boot(): Promise<void> {
    await this.store.load();
    this.i18n.setLang(this.effectiveLang());
    for (const id of this.installedIds()) this.activate(id);
    this.store.subscribe(() => this.onDataChanged());
    this.i18n.subscribe(() => this.scheduleRefresh());
    await this.notifications.init().catch((e) => console.warn('[core] notifiche non disponibili', e));
    this.started = true;
    this.refreshNow();
  }

  private onDataChanged() {
    this.bump();
    this.scheduleRefresh();
  }

  private bump() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  /** Per React (useSyncExternalStore): cambia a ogni modifica di dati, tempo o moduli. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = () => this.version;

  private scheduleRefresh() {
    if (this.refreshTimer || this.refreshing) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      this.refreshNow();
    }, 150);
  }

  /** Fa ricalcolare ai moduli ciò che dipende da dati e orario (notifiche, scorte…). */
  refreshNow() {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      for (const m of this.active.values()) {
        for (const handler of m.refresh) this.guard(m.def.manifest.id, () => handler(), undefined);
      }
    } finally {
      this.refreshing = false;
    }
    this.bump();
  }

  /** Da chiamare ogni minuto e quando l'app torna in primo piano. */
  tick() {
    this.events.emit('core.tick');
    this.refreshNow();
  }

  // --- preferenze ---------------------------------------------------------------

  private prefs(): Prefs {
    const doc = this.meta.get('prefs') as Partial<Prefs> | undefined;
    return { lang: doc?.lang ?? 'system', onboarded: doc?.onboarded ?? false };
  }

  get langPref(): LangPref {
    return this.prefs().lang;
  }

  effectiveLang(): Lang {
    const pref = this.prefs().lang;
    return pref === 'system' ? this.deviceLang : pref;
  }

  setLangPref(lang: LangPref) {
    this.meta.put('prefs', { ...this.prefs(), lang });
    const before = this.i18n.lang;
    this.i18n.setLang(this.effectiveLang());
    if (this.i18n.lang === before) return;
    // I moduli preparano titoli e testi all'avvio: li riavviamo nella nuova lingua.
    for (const id of [...this.active.keys()]) {
      this.deactivate(id);
      this.activate(id);
    }
    this.refreshNow();
  }

  get onboarded(): boolean {
    return this.prefs().onboarded;
  }

  completeOnboarding() {
    this.meta.put('prefs', { ...this.prefs(), onboarded: true });
  }

  t = (key: string, params?: TParams): string => this.i18n.t('core', key, params);

  // --- catalogo e installazione -------------------------------------------------

  installedIds(): string[] {
    const ids = (this.meta.get('installed')?.ids as string[] | undefined) ?? [];
    return ids.filter((id) => this.catalog.has(id));
  }

  isInstalled(id: string): boolean {
    return this.active.has(id);
  }

  isAvailable(id: string): boolean {
    return this.catalog.has(id);
  }

  catalogModules(): ModuleDefinition[] {
    return [...this.catalog.values()];
  }

  /** Moduli attivi nell'ordine scelto dall'utente (quello in cui compaiono nell'app). */
  private ordered(): ActiveModule[] {
    const out: ActiveModule[] = [];
    for (const id of this.installedIds()) {
      const mod = this.active.get(id);
      if (mod) out.push(mod);
    }
    return out;
  }

  installedModules(): ModuleDefinition[] {
    return this.ordered().map((m) => m.def);
  }

  /** Sposta un modulo più su o più giù nell'ordine: i primi finiscono nella barra in basso. */
  moveModule(id: string, delta: -1 | 1) {
    const ids = this.installedIds();
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    this.meta.put('installed', { ids });
  }

  /** I moduli che hanno un posto fisso nella barra in basso. */
  tabModules(max = 3): ModuleDefinition[] {
    return this.ordered()
      .filter((m) => m.home)
      .slice(0, max)
      .map((m) => m.def);
  }

  moduleName(id: string): string {
    return this.i18n.t(id, 'name');
  }

  iconOf(id: string): IconName | undefined {
    return this.catalog.get(id)?.manifest.icon;
  }

  /** Installa il modulo e, prima, quelli da cui dipende. Restituisce false se una dipendenza manca. */
  install(id: string): boolean {
    const def = this.catalog.get(id);
    if (!def) return false;
    if (this.active.has(id)) return true;
    for (const dep of def.manifest.requires ?? []) if (!this.install(dep)) return false;
    this.meta.put('installed', { ids: [...new Set([...this.installedIds(), id])] });
    this.activate(id);
    this.events.emit('core.moduleInstalled', id);
    this.refreshNow();
    return true;
  }

  /** Moduli installati che non possono funzionare senza quello indicato. */
  dependentsOf(id: string): string[] {
    return this.installedModules()
      .filter((d) => d.manifest.requires?.includes(id))
      .map((d) => d.manifest.id);
  }

  uninstall(id: string, opts: { deleteData: boolean }): boolean {
    if (!this.active.has(id) || this.dependentsOf(id).length) return false;
    this.deactivate(id);
    this.meta.put('installed', { ids: this.installedIds().filter((x) => x !== id) });
    if (opts.deleteData) this.store.removeNamespace(id);
    this.events.emit('core.moduleUninstalled', id);
    this.refreshNow();
    return true;
  }

  private activate(id: string) {
    const def = this.catalog.get(id);
    if (!def || this.active.has(id)) return;
    const mod: ActiveModule = {
      def,
      ctx: undefined,
      screens: {},
      home: null,
      now: [],
      summaries: [],
      quickAdds: [],
      related: [],
      calendar: [],
      scanners: [],
      levels: [],
      tips: [],
      suggestions: [],
      refresh: [],
      settingDefs: [],
      dispose: [],
    };
    this.active.set(id, mod);
    mod.ctx = this.createContext(mod);
    try {
      const cleanup = def.setup(mod.ctx);
      if (cleanup) mod.dispose.push(cleanup);
    } catch (e) {
      console.warn(`[core] il modulo "${id}" non si è avviato`, e);
    }
  }

  private deactivate(id: string) {
    const mod = this.active.get(id);
    if (!mod) return;
    mod.dispose.forEach((d) => this.guard(id, d, undefined));
    for (const [name, s] of this.services) if (s.owner === id) this.services.delete(name);
    this.notifications.removeModule(id);
    this.active.delete(id);
  }

  // --- contesto dato a ogni modulo ------------------------------------------------

  private createContext(mod: ActiveModule): ModuleContext {
    const core = this;
    const id = mod.def.manifest.id;
    const settingsCol = this.store.collection<{ value: SettingValue }>(`${id}/_settings`);

    const settings: ModuleSettings = {
      define(defs) {
        mod.settingDefs = defs;
      },
      get<V extends SettingValue>(key: string): V {
        const stored = settingsCol.get(key);
        if (stored) return stored.value as V;
        return mod.settingDefs.find((d) => d.key === key)?.default as V;
      },
      set(key, value) {
        settingsCol.put(key, { value });
      },
      subscribe: (listener) => settingsCol.subscribe(listener),
    };

    const strParams = (params?: Record<string, string | number | undefined>) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined) out[k] = String(v);
      return out;
    };

    return {
      id,
      color: mod.def.manifest.color,
      t: (key, params) => core.i18n.t(id, key, params),
      lang: () => core.i18n.lang,
      collection: (name) => core.store.collection(`${id}/${name}`),
      settings,
      notifications: {
        defineCategory: (catId, actions) => core.notifications.defineCategory(id, catId, actions),
        sync: (specs) => core.notifications.sync(id, specs),
        onResponse: (handler) => core.notifications.setHandler(id, handler),
      },
      cache: {
        get: (key) => core.backend.cacheGet(`${id}/${key}`).catch(() => undefined),
        set: (key, value) => core.backend.cacheSet(`${id}/${key}`, value).catch(() => undefined),
      },
      events: {
        emit: (name, payload) => core.events.emit(name, payload),
        on: (name, handler) => {
          const off = core.events.on(name, handler);
          mod.dispose.push(off);
          return off;
        },
      },
      services: {
        provide: (name, impl) => {
          core.services.set(name, { owner: id, impl });
        },
        get: <S>(name: string) => core.services.get(name)?.impl as S | undefined,
      },
      modules: {
        isInstalled: (other) => core.isInstalled(other),
        isAvailable: (other) => core.isAvailable(other),
      },
      nav: {
        open: (screen, params) => core.navigator.openModuleScreen(id, screen, strParams(params)),
        replace: (screen, params) => core.navigator.openModuleScreen(id, screen, strParams(params), true),
        back: () => core.navigator.back(),
        openScanner: () => core.navigator.openScanner(mod.scanners.length ? id : undefined),
        openSettings: () => core.navigator.openModuleSettings(id),
        openCalendar: (day) => core.navigator.openCalendar(day),
        openUrl: (url) => core.navigator.openUrl(url),
      },
      products: { lookup: (code) => core.lookupProduct(code) },
      registerScreens(screens, home) {
        mod.screens = screens;
        mod.home = home;
      },
      contributeNow: (p) => void mod.now.push(p),
      contributeSummary: (p) => void mod.summaries.push(p),
      contributeQuickAdd: (q) => void mod.quickAdds.push(q),
      contributeRelated: (p) => void mod.related.push(p),
      related: (text) => core.relatedFor(text, id),
      contributeCalendar: (p) => void mod.calendar.push(p),
      contributeScanner: (h) => void mod.scanners.push(h),
      contributeLevels: (p) => void mod.levels.push(p),
      contributeTips: (p) => void mod.tips.push(p),
      contributeSuggestions: (p) => void mod.suggestions.push(p),
      onRefresh: (h) => void mod.refresh.push(h),
      toast: (message, action) => core.toast(message, action),
    };
  }

  /** Contesto di un modulo installato (per le sue schermate). */
  contextOf(id: string): ModuleContext | undefined {
    return this.active.get(id)?.ctx;
  }

  // --- aggregazione dei contributi --------------------------------------------------

  private guard<T>(moduleId: string, fn: () => T, fallback: T): T {
    try {
      return fn();
    } catch (e) {
      console.warn(`[core] errore nel modulo "${moduleId}"`, e);
      return fallback;
    }
  }

  private collect<T>(pick: (m: ActiveModule) => T[]): Owned<T>[] {
    const out: Owned<T>[] = [];
    for (const m of this.ordered()) {
      const { id, color } = m.def.manifest;
      for (const item of this.guard(id, () => pick(m), [])) {
        out.push({ ...item, moduleId: id, color: (item as { color?: string }).color ?? color });
      }
    }
    return out;
  }

  nowItems(now = new Date(this.clock())): Owned<NowItem>[] {
    return this.collect((m) => m.now.flatMap((p) => p(now))).sort((a, b) => b.score - a.score);
  }

  /** Lo stato di un modulo in due parole, se il modulo lo dichiara. */
  summaryOf(id: string, now = new Date(this.clock())): ModuleSummary | undefined {
    const mod = this.active.get(id);
    if (!mod) return undefined;
    for (const provider of mod.summaries) {
      const summary = this.guard(id, () => provider(now), undefined);
      if (summary) return summary;
    }
    return undefined;
  }

  quickAdds(): Owned<QuickAdd>[] {
    return this.collect((m) => m.quickAdds);
  }

  scanHandlers(): Owned<ScanHandler>[] {
    return this.collect((m) => m.scanners);
  }

  /** Azioni che gli altri moduli offrono per un testo libero (vedi `contributeRelated`). */
  relatedFor(text: string, exceptId?: string): ItemAction[] {
    if (!text.trim()) return [];
    const out: ItemAction[] = [];
    for (const m of this.ordered()) {
      const id = m.def.manifest.id;
      if (id === exceptId) continue;
      for (const provider of m.related) out.push(...this.guard(id, () => provider(text), []));
    }
    return out;
  }

  private productJobs = new Map<string, Promise<ProductInfo | undefined>>();

  /** Prodotto da codice a barre: prima la memoria del telefono, poi Open Food Facts. */
  lookupProduct(code: string): Promise<ProductInfo | undefined> {
    const clean = code.trim();
    if (!isProductCode(clean)) return Promise.resolve(undefined);
    const running = this.productJobs.get(clean);
    if (running) return running;
    const job = (async () => {
      const key = `core/product/${clean}`;
      const cached = await this.backend.cacheGet(key).catch(() => undefined);
      if (cached) return JSON.parse(cached) as ProductInfo;
      const found = await fetchProduct(clean).catch(() => undefined);
      if (found) await this.backend.cacheSet(key, JSON.stringify(found)).catch(() => undefined);
      return found;
    })();
    this.productJobs.set(clean, job);
    void job.finally(() => this.productJobs.delete(clean));
    return job;
  }

  calendarEvents(from: Date, to: Date): Owned<CalendarEvent>[] {
    return this.collect((m) => m.calendar.flatMap((p) => p(from, to))).sort((a, b) => a.at - b.at);
  }

  levels(now = new Date(this.clock())): Owned<LevelItem>[] {
    return this.collect((m) => m.levels.flatMap((p) => p(now))).sort((a, b) => a.fraction - b.fraction);
  }

  tips(now = new Date(this.clock())): Owned<Tip>[] {
    return this.collect((m) => m.tips.flatMap((p) => p(now)));
  }

  /** L'utente ha detto "non ora" a un suggerimento: non glielo riproponiamo. */
  dismissSuggestion(moduleId: string) {
    const dismissed = (this.meta.get('suggestions')?.dismissed as string[] | undefined) ?? [];
    this.meta.put('suggestions', { dismissed: [...new Set([...dismissed, moduleId])] });
  }

  suggestions(): Owned<InstallSuggestion>[] {
    const seen = new Set<string>((this.meta.get('suggestions')?.dismissed as string[] | undefined) ?? []);
    return this.collect((m) => m.suggestions.flatMap((p) => p())).filter((s) => {
      if (!this.catalog.has(s.moduleId) || this.active.has(s.moduleId) || seen.has(s.moduleId)) return false;
      seen.add(s.moduleId);
      return true;
    });
  }

  /** Quali schermate comuni hanno senso con i moduli installati. */
  surfaces(): { calendar: boolean; scanner: boolean } {
    const mods = [...this.active.values()];
    return {
      calendar: mods.some((m) => m.calendar.length > 0),
      scanner: mods.some((m) => m.scanners.length > 0),
    };
  }

  /**
   * Smista un codice letto al modulo che lo riconosce meglio.
   * Se il lettore è stato aperto da un modulo (`preferId`) e quel modulo lo riconosce, va a lui.
   */
  dispatchScan(scan: ScanInput, preferId?: string): boolean {
    let best: { handler: ScanHandler; score: number; moduleId: string } | null = null;
    for (const m of this.active.values()) {
      const moduleId = m.def.manifest.id;
      for (const handler of m.scanners) {
        let score = this.guard(moduleId, () => handler.match(scan), 0);
        if (score > 0 && moduleId === preferId) score += 1000;
        if (score > 0 && (!best || score > best.score)) best = { handler, score, moduleId };
      }
    }
    if (!best) return false;
    const chosen = best;
    this.guard(chosen.moduleId, () => chosen.handler.handle(scan), undefined);
    return true;
  }

  screenOf(moduleId: string, screen: string): ModuleScreen | undefined {
    return this.active.get(moduleId)?.screens[screen];
  }

  homeOf(moduleId: string): string | null {
    return this.active.get(moduleId)?.home ?? null;
  }

  settingDefsOf(moduleId: string): SettingDef[] {
    return (this.active.get(moduleId)?.settingDefs ?? []).filter((d) => d.visible?.() ?? true);
  }

  // --- messaggi a comparsa -----------------------------------------------------------

  toast(message: string, action?: ItemAction) {
    const t = { id: ++this.toastSeq, message, action };
    this.toastListeners.forEach((l) => l(t));
  }

  onToast(listener: (t: ToastMessage) => void): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }
}
