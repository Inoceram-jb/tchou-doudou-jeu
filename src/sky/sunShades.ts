/**
 * Le Soleil à lunettes (addendum 0.4, jalon D : « vacances à la cool »), logique
 * pure : en mer, des lunettes de soleil glissent du ciel sur ses yeux ; elles remontent et
 * s'effacent quand on quitte la mer ; quand il rit (clic du copilote), il les remonte sur son
 * front, puis les remet. `lift` : hauteur au-dessus des yeux, en tailles du Soleil.
 */
export const SHADES = {
  /** D'où elles descendent (au-dessus du Soleil). */
  top: 0.9,
  /** Relevées sur le front. */
  forehead: 0.24,
  /** Temps de montée sur le front, et de retour (s). */
  raise: 0.12,
  lower: 0.3,
  /** Elles paraissent dès que la mer pèse autant (avant de descendre). */
  appear: 0.25,
} as const;

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

export class SunShades {
  /** Hauteur des lunettes au-dessus des yeux (tailles du Soleil) ; 0 : sur les yeux. */
  lift: number = SHADES.top;
  /** Opacité (0 : pas de lunettes). */
  opacity = 0;
  /** Relevées sur le front, de 0 à 1 (rire). */
  private raised = 0;

  /** `weight` : poids de la mer sous la loco (biomes mêlés) ; `laughing` : le Soleil rit. */
  update(dt: number, weight: number, laughing: boolean): void {
    const tau = laughing ? SHADES.raise : SHADES.lower;
    const k = 1 - Math.exp(-dt / tau);
    this.raised += ((laughing ? 1 : 0) - this.raised) * k;
    if (!laughing && this.raised < 1e-3) this.raised = 0;
    const worn = smooth(weight);
    this.opacity = weight <= 0 ? 0 : Math.min(1, smooth(weight / SHADES.appear));
    this.lift = SHADES.top * (1 - worn) + SHADES.forehead * this.raised * worn;
  }
}
