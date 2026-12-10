import { HAND_MS } from '../input/NotchLever';

/**
 * La main 👆 de l'étagère (addendum 0.8 C, maquette validée) : au premier passage à l'étape
 * wagons au doigt de la partie, elle montre qu'un wagon touché s'accroche ; elle se retire dès
 * qu'un wagon l'a été, ou après `HAND_MS` (une fois par lancement, comme celle du levier).
 */
export class ShelfHand {
  private since: number | null = null;

  /** `shown` : étagère visible, au doigt ; `used` : un wagon a été accroché au doigt. */
  update(shown: boolean, used: boolean, nowMs: number): boolean {
    if (shown && this.since === null) this.since = nowMs;
    return shown && !used && this.since !== null && nowMs - this.since < HAND_MS;
  }
}
