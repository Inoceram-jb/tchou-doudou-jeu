/**
 * Limiteur de cadence par clé (GDD §2 : spammer ne casse rien, ne bloque rien,
 * ne surcharge pas le son). Un appui refusé ne repousse pas la fenêtre.
 * L'horloge est injectée (`nowMs`) pour rester testable et déterministe.
 */
export class RateLimiter<K extends string> {
  private readonly lastAccepted = new Map<K, number>();

  constructor(private readonly intervalsMs: Partial<Record<K, number>>) {}

  tryConsume(key: K, nowMs: number): boolean {
    const interval = this.intervalsMs[key] ?? 0;
    const last = this.lastAccepted.get(key);
    if (last !== undefined && nowMs - last < interval) return false;
    this.lastAccepted.set(key, nowMs);
    return true;
  }

  reset(): void {
    this.lastAccepted.clear();
  }
}
