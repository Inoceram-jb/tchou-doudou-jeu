/** Un coup de cloche à chaque changement des feux du passage à niveau (s). */
export const RING_SECONDS = 0.45;
/** À cette distance (m) et plus près, la cloche sonne à plein ; au-delà, elle s'estompe. */
const NEAR = 12;
const FAR = 70;
const FAR_LEVEL = 0.2;
/** Train arrêté devant le passage : elle s'éteint entre ces deux durées (s). */
const FADE_FROM = 5;
const FADE_UNTIL = 12;
const STILL_SPEED = 0.3;

/**
 * Sonnerie du passage à niveau (retour de recette, pour l'immersion) : elle commence quand les
 * feux se mettent à clignoter et bat à leur rythme, plus fort près du passage. Un train resté
 * arrêté devant ne la fait pas sonner sans fin. Logique pure : le niveau de chaque coup.
 */
export class CrossingBell {
  private ringing = false;
  private next = 0;
  private still = 0;

  /**
   * `distance` : du train au passage fermé (m), `null` si aucun n'est fermé. Renvoie le niveau
   * (0 à 1) du coup de cloche à jouer maintenant, 0 s'il n'y en a pas.
   */
  update(dt: number, distance: number | null, speed: number): number {
    if (distance === null) {
      this.ringing = false;
      this.still = 0;
      return 0;
    }
    this.still = Math.abs(speed) < STILL_SPEED ? this.still + dt : 0;
    if (!this.ringing) {
      this.ringing = true;
      this.next = RING_SECONDS;
      return this.level(distance);
    }
    this.next -= dt;
    if (this.next > 0) return 0;
    this.next += RING_SECONDS;
    return this.level(distance);
  }

  private level(distance: number): number {
    const k = Math.min(1, Math.max(0, (distance - NEAR) / (FAR - NEAR)));
    const near = 1 + (FAR_LEVEL - 1) * k;
    const fade = 1 - Math.min(1, Math.max(0, (this.still - FADE_FROM) / (FADE_UNTIL - FADE_FROM)));
    return near * fade;
  }
}
