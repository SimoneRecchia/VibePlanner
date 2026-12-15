import type { ComponentType } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IconName = keyof typeof Ionicons.glyphMap;
export type Lang = 'it' | 'en';
export type Tone = 'normal' | 'info' | 'success' | 'warning' | 'danger';

/** Dizionario di traduzioni (chiavi annidate ammesse). */
export interface Dict {
  [key: string]: string | Dict;
}
export type Translations = Record<Lang, Dict>;
export type TParams = Record<string, string | number>;

// ---------------------------------------------------------------------------
// Moduli
// ---------------------------------------------------------------------------

export interface ModuleManifest {
  /** Identificativo stabile, es. "tasks". Usato come namespace per dati, notifiche e rotte. */
  id: string;
  version: string;
  icon: IconName;
  color: string;
  /** Moduli senza i quali questo non può funzionare (plugin / DLC). */
  requires?: string[];
  /** Moduli con cui si integra se presenti. Solo informativo: l'integrazione è sempre facoltativa. */
  integrates?: string[];
}

export interface ModuleDefinition {
  manifest: ModuleManifest;
  /** Devono contenere almeno `name` e `description`. */
  translations: Translations;
  /** Chiamata quando il modulo è installato. Può restituire una funzione di pulizia. */
  setup(ctx: ModuleContext): void | (() => void);
}

export type ScreenParams = Record<string, string | undefined>;
export type ModuleScreen = ComponentType<{ params: ScreenParams }>;

// ---------------------------------------------------------------------------
// Dati
// ---------------------------------------------------------------------------

export type Doc<T> = T & { id: string; createdAt: number; updatedAt: number };

export interface Collection<T extends object> {
  all(): Doc<T>[];
  get(id: string): Doc<T> | undefined;
  insert(data: T, id?: string): Doc<T>;
  /** Crea o sostituisce il documento con quell'id. */
  put(id: string, data: T): Doc<T>;
  update(id: string, patch: Partial<T>): Doc<T> | undefined;
  remove(id: string): void;
  subscribe(listener: () => void): () => void;
}

export type SettingDef = {
  key: string;
  label: string;
  description?: string;
  /** Se restituisce false l'impostazione non viene mostrata (es. integrazione non disponibile). */
  visible?: () => boolean;
} & (
  | { type: 'boolean'; default: boolean }
  | { type: 'select'; default: string; options: { value: string; label: string }[] }
  | { type: 'number'; default: number; min: number; max: number; step?: number; unit?: string }
  | { type: 'time'; default: string }
);

export type SettingValue = boolean | string | number;

export interface ModuleSettings {
  define(defs: SettingDef[]): void;
  get<V extends SettingValue>(key: string): V;
  set(key: string, value: SettingValue): void;
  subscribe(listener: () => void): () => void;
}

// ---------------------------------------------------------------------------
// Notifiche
// ---------------------------------------------------------------------------

export type NotificationTrigger =
  | { type: 'date'; at: number }
  | { type: 'daily'; hour: number; minute: number }
  /** weekday: 1 = domenica … 7 = sabato (convenzione delle notifiche native). */
  | { type: 'weekly'; weekday: number; hour: number; minute: number };

export interface NotificationSpec {
  /** Univoco dentro il modulo. */
  id: string;
  title: string;
  body?: string;
  trigger: NotificationTrigger;
  /** Schermata del modulo da aprire al tocco. */
  route?: { screen: string; params?: Record<string, string> };
  /** Categoria (pulsanti di azione) definita con `defineCategory`. */
  category?: string;
  data?: Record<string, string | number | boolean>;
  /** Più alto = più importante quando il numero di notifiche programmabili è limitato. */
  priority?: number;
  /** Notifica "sensibile al tempo" (può superare la modalità Focus su iOS). */
  timeSensitive?: boolean;
}

export interface NotificationAction {
  id: string;
  label: string;
  destructive?: boolean;
}

export interface ModuleNotifications {
  defineCategory(id: string, actions: NotificationAction[]): void;
  /** Sostituisce tutte le notifiche programmate del modulo con quelle indicate. */
  sync(specs: NotificationSpec[]): void;
  /** Azione scelta da una notifica (actionId undefined = tocco sulla notifica). */
  onResponse(
    handler: (event: { specId: string; actionId?: string; data: Record<string, unknown> }) => void,
  ): void;
}

// ---------------------------------------------------------------------------
// Contributi alle schermate comuni
// ---------------------------------------------------------------------------

export interface ItemAction {
  label: string;
  icon?: IconName;
  run(): void;
}

/** Una cosa da fare o da sapere adesso. `score` 0–100 ordina gli elementi tra moduli diversi. */
export interface NowItem {
  id: string;
  title: string;
  /** Perché viene proposto ora. */
  reason?: string;
  score: number;
  tone?: Tone;
  icon?: IconName;
  primary?: ItemAction;
  secondary?: ItemAction[];
  onPress?(): void;
}

export interface Badge {
  label: string;
  tone?: Tone;
  icon?: IconName;
}

export interface ListItem {
  id: string;
  title: string;
  subtitle?: string;
  checked: boolean;
  badges?: Badge[];
  onToggle(): void;
  /** Tocco sulla riga; se manca, la riga spunta come la casella. */
  onPress?(): void;
  /** Pulsantino a destra della riga. */
  action?: ItemAction;
}

export interface ListSection {
  id: string;
  title: string;
  icon?: IconName;
  items: ListItem[];
  collapsed?: boolean;
}

/** Lo stato di un modulo in due parole ("3 per oggi", "Tutto a posto"): compare accanto al suo nome. */
export interface ModuleSummary {
  text: string;
  tone?: Tone;
  /** Numero da mettere in evidenza sulla scheda del modulo (es. cose in ritardo). */
  badge?: number;
}

/** Aggiunta rapida dalla schermata Oggi: una riga di testo che il modulo trasforma in un suo elemento. */
export interface QuickAdd {
  id: string;
  /** Cosa si aggiunge, al singolare: "Impegno", "Da comprare"… */
  label: string;
  icon?: IconName;
  placeholder?: string;
  /** Crea subito l'elemento dal testo. Se manca, il testo viene passato a `form`. */
  add?(text: string): void;
  /** Apre la scheda completa del modulo, per chi vuole inserire i dettagli. */
  form?(text: string): void;
}

/** Prodotto riconosciuto da un codice a barre (Open Food Facts). */
export interface ProductInfo {
  code: string;
  name: string;
  brand?: string;
  /** Formato scritto sulla confezione, es. "500 g". */
  quantity?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  subtitle?: string;
  /** Inizio (timestamp). */
  at: number;
  allDay?: boolean;
  color?: string;
  icon?: IconName;
  done?: boolean;
  tone?: Tone;
  /** Se false l'evento compare nell'agenda del giorno ma non segna il giorno sulla griglia. */
  marker?: boolean;
  onPress?(): void;
}

export interface ScanInput {
  /** Simbologia: 'code39', 'datamatrix', 'ean13', 'qr', … oppure 'manual' se digitato. */
  type: string;
  data: string;
}

export interface ScanHandler {
  id: string;
  title: string;
  /** 0 = non lo gestisco; più alto = corrispondenza più specifica. */
  match(scan: ScanInput): number;
  handle(scan: ScanInput): void;
}

/** Livello / scorta mostrato nel widget "Scorte". */
export interface LevelItem {
  id: string;
  label: string;
  value: string;
  /** 0–1 */
  fraction: number;
  tone?: Tone;
}

export interface Tip {
  id: string;
  title: string;
  body: string;
  source?: string;
  action?: ItemAction;
}

/** Suggerimento di installare un altro modulo (mostrato solo se quel modulo esiste e non è installato). */
export interface InstallSuggestion {
  moduleId: string;
  reason: string;
}

// ---------------------------------------------------------------------------
// Contesto del modulo: tutta l'API che un modulo può usare
// ---------------------------------------------------------------------------

export interface ModuleContext {
  readonly id: string;
  /** Il colore del modulo (dal manifest), per pulsanti e spunte delle sue schermate. */
  readonly color: string;
  t(key: string, params?: TParams): string;
  readonly lang: () => Lang;

  collection<T extends object>(name: string): Collection<T>;
  readonly settings: ModuleSettings;
  readonly notifications: ModuleNotifications;

  /**
   * Deposito locale di testi scaricati (es. pezzi di un catalogo): resta sul dispositivo,
   * non viene sincronizzato e può essere svuotato in qualsiasi momento.
   */
  readonly cache: {
    get(key: string): Promise<string | undefined>;
    set(key: string, value: string): Promise<void>;
  };

  /** Bus di eventi comune. I nomi sono per convenzione "modulo.evento". */
  readonly events: {
    emit(name: string, payload?: unknown): void;
    on(name: string, handler: (payload: unknown) => void): () => void;
  };

  /** API tra moduli: chi fornisce un servizio lo registra, chi lo usa controlla che esista. */
  readonly services: {
    provide(name: string, impl: unknown): void;
    get<S>(name: string): S | undefined;
  };

  readonly modules: {
    isInstalled(id: string): boolean;
    isAvailable(id: string): boolean;
  };

  readonly nav: {
    open(screen: string, params?: Record<string, string | number | undefined>): void;
    replace(screen: string, params?: Record<string, string | number | undefined>): void;
    back(): void;
    /** Apre il lettore di codici, già impostato su questo modulo se ne ha uno suo. */
    openScanner(): void;
    /** Apre le impostazioni di questo modulo. */
    openSettings(): void;
    /** Apre il calendario comune, sul giorno indicato. */
    openCalendar(day?: string): void;
    openUrl(url: string): void;
  };

  /** Cerca un prodotto dal codice a barre (serve la rete; i risultati restano in memoria sul telefono). */
  readonly products: {
    lookup(code: string): Promise<ProductInfo | undefined>;
  };

  registerScreens(screens: Record<string, ModuleScreen>, home: string): void;
  contributeNow(provider: (now: Date) => NowItem[]): void;
  /** Lo stato del modulo in due parole, mostrato nella schermata Oggi. */
  contributeSummary(provider: (now: Date) => ModuleSummary | undefined): void;
  /** Voce dell'aggiunta rapida comune. */
  contributeQuickAdd(quickAdd: QuickAdd): void;
  /**
   * Azioni che questo modulo offre a partire da un testo libero scritto altrove
   * (es. un impegno "fare la spesa" → "Apri la lista della spesa").
   */
  contributeRelated(provider: (text: string) => ItemAction[]): void;
  /** Le azioni offerte dagli altri moduli installati per quel testo. */
  related(text: string): ItemAction[];
  contributeCalendar(provider: (from: Date, to: Date) => CalendarEvent[]): void;
  contributeScanner(handler: ScanHandler): void;
  contributeLevels(provider: (now: Date) => LevelItem[]): void;
  contributeTips(provider: (now: Date) => Tip[]): void;
  contributeSuggestions(provider: () => InstallSuggestion[]): void;

  /** Eseguito quando i dati o il tempo cambiano (app in primo piano, ogni minuto, modifiche). */
  onRefresh(handler: () => void): void;
  toast(message: string, action?: ItemAction): void;
}
