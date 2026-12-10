/** Les deux astres que le copilote peut toucher (addendum 0.2, V5b). */
export type SkyBody = 'moon' | 'sun';

/** Durées (s) : délai entre deux réactions, clin d'œil de la Lune, rire du Soleil. */
export const SKY_REACTION = { cooldown: 10, wink: 0.9, laugh: 1.4 } as const;

/**
 * Réactions de la Lune et du Soleil au clic (logique pure) : la Lune fait un clin d'œil, le
 * Soleil rit. Au moins `cooldown` secondes entre deux réactions, quel que soit l'astre.
 */
export class SkyReactions {
  private body: SkyBody | null = null;
  /** Temps écoulé depuis la dernière réaction. */
  private since: number = SKY_REACTION.cooldown;

  /** Clic sur cet astre : vrai s'il réagit (sinon, il est encore trop tôt). */
  react(body: SkyBody): boolean {
    if (this.since < SKY_REACTION.cooldown) return false;
    this.body = body;
    this.since = 0;
    return true;
  }

  update(dt: number): void {
    this.since += dt;
  }

  /** La Lune a l'œil fermé. */
  get winking(): boolean {
    return this.body === 'moon' && this.since < SKY_REACTION.wink;
  }

  /** Temps écoulé dans le rire du Soleil, ou `null` s'il ne rit pas. */
  get laughing(): number | null {
    return this.body === 'sun' && this.since < SKY_REACTION.laugh ? this.since : null;
  }
}
