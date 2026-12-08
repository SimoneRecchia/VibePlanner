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
  onPress?(): void;
}

export interface ListSection {
  id: string;
  title: string;
  items: ListItem[];
  collapsed?: boolean;
}

export interface ListSource {
  id: string;
  title: string;
  icon: IconName;
  sections(now: Date): ListSection[];
  /** Aggiunta rapida dal campo di testo in cima alla lista. */
  quickAdd?(text: string): void;
  quickAddPlaceholder?: string;
  /** Aggiunta completa (apre il modulo). */
  onAdd?(): void;
  emptyText?: string;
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
    openScanner(): void;
    openUrl(url: string): void;
  };

  registerScreens(screens: Record<string, ModuleScreen>, home: string): void;
  contributeNow(provider: (now: Date) => NowItem[]): void;
  contributeList(source: ListSource): void;
  contributeCalendar(provider: (from: Date, to: Date) => CalendarEvent[]): void;
  contributeScanner(handler: ScanHandler): void;
  contributeLevels(provider: (now: Date) => LevelItem[]): void;
  contributeTips(provider: (now: Date) => Tip[]): void;
  contributeSuggestions(provider: () => InstallSuggestion[]): void;

  /** Eseguito quando i dati o il tempo cambiano (app in primo piano, ogni minuto, modifiche). */
  onRefresh(handler: () => void): void;
  toast(message: string, action?: ItemAction): void;
}
