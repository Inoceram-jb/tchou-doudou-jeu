/** Un « joint » de rail virtuel tous les 6 m. */
export const JOINT_SPACING = 6;
/** Écart entre les deux essieux qui font « ta » puis « dam ». */
const BOGIE_GAP = 2.6;
const MIN_SPEED = 0.5;

/**
 * Rythme des rails « ta-dam ta-dam » (GDD §17.2) : un ta-dam par joint franchi, dans un
 * sens comme dans l'autre ; l'écart entre les deux coups et leur force dépendent de la vitesse.
 */
export class RailRhythm {
  private lastJoint: number | null = null;

  update(
    frontS: number,
    speed: number,
    onTaDam: (strength: number, gapSeconds: number) => void,
  ): void {
    const joint = Math.floor(frontS / JOINT_SPACING);
    if (this.lastJoint === null) {
      this.lastJoint = joint;
      return;
    }
    if (joint === this.lastJoint) return;
    this.lastJoint = joint;
    const v = Math.abs(speed);
    if (v < MIN_SPEED) return;
    const strength = Math.min(1, Math.max(0.25, v / 13));
    const gap = Math.min(0.4, Math.max(0.08, BOGIE_GAP / v));
    onTaDam(strength, gap);
  }
}
