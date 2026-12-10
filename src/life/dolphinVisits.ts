import type { EventContext } from './SpontaneousEvents';

/**
 * À chaque visite de la mer, le banc vient au premier pont du chemin à cette distance devant le
 * train (m) : le pont qui suit le port est de 20 à 64 m après lui (îles de la mer).
 */
export const VISIT_AHEAD: readonly [number, number] = [20, 200];

/** De jour, un pont de mer du chemin commence-t-il à cette distance devant le train ? */
export function seaBridgeWithin(ctx: EventContext, range: readonly [number, number]): boolean {
  const ahead = ctx.seaBridgeAhead;
  return !ctx.night && ahead !== null && ahead >= range[0] && ahead <= range[1];
}

/**
 * Les dauphins à chaque visite de la mer (retours de 0.4 D), logique pure : de
 * jour, le banc vient au premier pont du chemin ; une fois par visite, les tirages au hasard
 * (`SpontaneousEvents`) s'y ajoutent. Une visite finit quand la loco quitte la mer.
 */
export class DolphinVisits {
  private due = true;

  /** Le banc de la visite doit-il venir maintenant ? */
  update(ctx: EventContext): boolean {
    if (ctx.biome !== 'sea') {
      this.due = true;
      return false;
    }
    return this.due && seaBridgeWithin(ctx, VISIT_AHEAD);
  }

  /** Un banc est venu pendant cette visite (celui de la visite ou un tirage). */
  came(): void {
    this.due = false;
  }
}
