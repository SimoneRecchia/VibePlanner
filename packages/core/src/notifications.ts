import type { NotificationAction, NotificationSpec } from './types';
import type {
  NotificationPlatform,
  NotificationResponseEvent,
  PermissionState,
  PlatformNotification,
} from './platform/notificationTypes';

/**
 * iOS tiene al massimo 64 notifiche locali in attesa: restiamo sotto e, se sono troppe,
 * teniamo quelle ricorrenti e le più vicine nel tempo (a parità, le più importanti).
 */
export const MAX_SCHEDULED = 56;

function stableHash(value: unknown): string {
  const json = JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
  let h = 5381;
  for (let i = 0; i < json.length; i++) h = ((h << 5) + h + json.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Sceglie quali notifiche programmare davvero, rispettando il limite. */
export function selectWithinBudget<T extends { spec: NotificationSpec }>(
  all: T[],
  now: number,
  max = MAX_SCHEDULED,
): T[] {
  const future = all.filter((e) => e.spec.trigger.type !== 'date' || e.spec.trigger.at > now + 1000);
  const rank = (e: T) => (e.spec.trigger.type === 'date' ? e.spec.trigger.at : 0);
  return future
    .sort((a, b) => rank(a) - rank(b) || (b.spec.priority ?? 0) - (a.spec.priority ?? 0))
    .slice(0, max);
}

type ResponseHandler = (event: {
  specId: string;
  actionId?: string;
  data: Record<string, unknown>;
}) => void;

export class NotificationCenter {
  private desired = new Map<string, NotificationSpec[]>();
  private handlers = new Map<string, ResponseHandler>();
  private pendingResponses: NotificationResponseEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> = Promise.resolve();
  private ready = false;

  /** Chiamata quando l'utente tocca una notifica che ha una destinazione. */
  onOpenRoute: (moduleId: string, screen: string, params?: Record<string, string>) => void = () => {};

  constructor(
    private platform: NotificationPlatform,
    private isKnownModule: (id: string) => boolean,
    private clock: () => number = Date.now,
  ) {}

  get available() {
    return this.platform.available;
  }

  async init(): Promise<void> {
    await this.platform.init((event) => this.dispatch(event));
    this.ready = true;
    const queued = this.pendingResponses;
    this.pendingResponses = [];
    queued.forEach((e) => this.dispatch(e));
  }

  getPermission(): Promise<PermissionState> {
    return this.platform.getPermission();
  }

  async requestPermission(): Promise<PermissionState> {
    const state = await this.platform.requestPermission();
    if (state === 'granted') this.schedule();
    return state;
  }

  defineCategory(moduleId: string, id: string, actions: NotificationAction[]) {
    this.platform.setCategory(`${moduleId}.${id}`, actions).catch(() => {});
  }

  setHandler(moduleId: string, handler: ResponseHandler) {
    this.handlers.set(moduleId, handler);
    // Risposte arrivate prima che il modulo fosse pronto (app aperta da una notifica).
    const mine = this.pendingResponses.filter((e) => e.identifier.startsWith(`${moduleId}:`));
    this.pendingResponses = this.pendingResponses.filter((e) => !mine.includes(e));
    mine.forEach((e) => this.dispatch(e));
  }

  removeModule(moduleId: string) {
    this.handlers.delete(moduleId);
    this.sync(moduleId, []);
  }

  sync(moduleId: string, specs: NotificationSpec[]) {
    this.desired.set(moduleId, specs);
    this.schedule();
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.running = this.running.then(() => this.reconcile()).catch((e) => console.warn('[notifiche]', e));
    }, 400);
  }

  /** Per i test e per la chiusura dell'app: applica subito le modifiche in sospeso. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
      this.running = this.running.then(() => this.reconcile());
    }
    await this.running;
  }

  private async reconcile(): Promise<void> {
    if (!this.platform.available) return;
    if ((await this.platform.getPermission()) !== 'granted') return;

    const wanted = new Map<string, PlatformNotification & { hash: string }>();
    const all = [...this.desired].flatMap(([moduleId, specs]) => specs.map((spec) => ({ moduleId, spec })));
    for (const { moduleId, spec } of selectWithinBudget(all, this.clock())) {
      const body = {
        title: spec.title,
        body: spec.body,
        trigger: spec.trigger,
        categoryId: spec.category ? `${moduleId}.${spec.category}` : undefined,
        timeSensitive: spec.timeSensitive,
        data: { ...spec.data, __route: spec.route },
      };
      const hash = stableHash(body);
      const identifier = `${moduleId}:${spec.id}`;
      wanted.set(identifier, { ...body, identifier, hash, data: { ...body.data, __h: hash } });
    }

    const scheduled = await this.platform.listScheduled();
    const keep = new Set<string>();
    for (const s of scheduled) {
      const moduleId = s.identifier.split(':')[0];
      const target = wanted.get(s.identifier);
      if (target && target.hash === s.hash) {
        keep.add(s.identifier);
      } else if (target || this.desired.has(moduleId) || !this.isKnownModule(moduleId)) {
        await this.platform.cancel(s.identifier);
      }
    }
    for (const [identifier, n] of wanted) {
      if (!keep.has(identifier)) await this.platform.schedule(n);
    }
  }

  private dispatch(event: NotificationResponseEvent) {
    const sep = event.identifier.indexOf(':');
    if (sep < 0) return;
    const moduleId = event.identifier.slice(0, sep);
    const specId = event.identifier.slice(sep + 1);
    const handler = this.handlers.get(moduleId);
    if (!this.ready || !handler) {
      this.pendingResponses.push(event);
      return;
    }
    const { __route, __h, ...data } = event.data as Record<string, unknown> & {
      __route?: { screen: string; params?: Record<string, string> };
    };
    void __h;
    handler({ specId, actionId: event.actionId, data });
    if (!event.actionId && __route) this.onOpenRoute(moduleId, __route.screen, __route.params);
  }
}
