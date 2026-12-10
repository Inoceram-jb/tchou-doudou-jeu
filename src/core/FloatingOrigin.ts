/** Distance au-delà de laquelle le rendu est recentré sur le train (GDD §5.1). */
export const REBASE_DISTANCE = 1000;

/**
 * Floating origin : la logique garde des coordonnées absolues (float64) ; le rendu place
 * tout en « coordonnées de rendu » = absolu − origine, pour rester précis en float32
 * (matrices d'instances, ombres). L'origine saute par mètres entiers.
 */
export class FloatingOrigin {
  x = 0;
  z = 0;
  lastShiftX = 0;
  lastShiftZ = 0;

  /** Renvoie vrai si l'origine vient de bouger (les vues doivent se décaler). */
  update(absX: number, absZ: number): boolean {
    if (Math.abs(absX - this.x) < REBASE_DISTANCE && Math.abs(absZ - this.z) < REBASE_DISTANCE) {
      return false;
    }
    const nx = Math.round(absX);
    const nz = Math.round(absZ);
    this.lastShiftX = nx - this.x;
    this.lastShiftZ = nz - this.z;
    this.x = nx;
    this.z = nz;
    return true;
  }

  toRenderX(absX: number): number {
    return absX - this.x;
  }

  toRenderZ(absZ: number): number {
    return absZ - this.z;
  }
}
