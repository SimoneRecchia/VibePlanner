type Handler = (payload: unknown) => void;

/** Bus di eventi condiviso: è il modo in cui moduli indipendenti si accorgono l'uno dell'altro. */
export class EventBus {
  private handlers = new Map<string, Set<Handler>>();

  on(name: string, handler: Handler): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(handler);
    return () => set.delete(handler);
  }

  emit(name: string, payload?: unknown): void {
    this.handlers.get(name)?.forEach((h) => {
      try {
        h(payload);
      } catch (e) {
        console.warn(`[events] errore in un gestore di "${name}"`, e);
      }
    });
  }
}
