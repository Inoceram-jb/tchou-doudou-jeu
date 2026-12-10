/**
 * Bus d'événements typé : les systèmes communiquent par événements, jamais par
 * références croisées (GDD §15.3). Émission synchrone ; un abonné qui lève une
 * erreur est isolé (journalisé) pour ne jamais faire planter le jeu.
 */
type Handler<P> = (payload: P) => void;

export class EventBus<Events extends object> {
  private readonly handlers = new Map<keyof Events, Handler<never>[]>();

  on<K extends keyof Events>(type: K, handler: Handler<Events[K]>): () => void {
    const list = (this.handlers.get(type) ?? []) as Handler<Events[K]>[];
    // Copie à l'écriture : un emit en cours garde sa propre liste.
    this.handlers.set(type, [...list, handler] as Handler<never>[]);
    return () => {
      const current = (this.handlers.get(type) ?? []) as Handler<Events[K]>[];
      this.handlers.set(type, current.filter((h) => h !== handler) as Handler<never>[]);
    };
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const list = this.handlers.get(type) as Handler<Events[K]>[] | undefined;
    if (!list) return;
    for (const handler of list) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[EventBus] abonné en erreur sur « ${String(type)} »`, error);
      }
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}
