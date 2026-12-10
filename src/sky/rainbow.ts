/**
 * Arc-en-ciel lancé par le copilote (GDD §11, croix ↓ ou 3) : une grande arche aux six
 * couleurs posée par-dessus la voie, loin devant le train, qui passe dessous. La caméra de
 * poursuite regarde vers le bas et ne montre qu'un peu de ciel : un arc dans le ciel, loin,
 * n'en montrait que le haut, caché par les collines. L'arche apparaît et s'efface en douceur.
 */
export const RAINBOW = {
  /** Durée totale (s) : le train au guépard passe dessous vers la moitié. */
  life: 16,
  fadeIn: 1.5,
  fadeOut: 2.5,
  opacity: 0.85,
  /** Distance devant le train (m, le long de la voie). */
  ahead: 110,
  /** Rayon de l'arche (m). */
  radius: 18,
  /** Les pieds s'enfoncent un peu dans le sol (m). */
  sink: 2,
} as const;

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Opacité à l'instant `t` (s) de la vie de l'arc-en-ciel. */
export function rainbowOpacity(t: number): number {
  if (t <= 0 || t >= RAINBOW.life) return 0;
  if (t < RAINBOW.fadeIn) return RAINBOW.opacity * smooth(t / RAINBOW.fadeIn);
  const left = RAINBOW.life - t;
  if (left < RAINBOW.fadeOut) return RAINBOW.opacity * smooth(left / RAINBOW.fadeOut);
  return RAINBOW.opacity;
}

/**
 * Arche au point de voie `pose` (coordonnées absolues, cap du jeu), `trackY` = hauteur de la
 * voie : centre, rayon, et `rotationY` qui couche l'axe X local de l'arche (demi-anneau du
 * plan XY) en travers de la voie.
 */
export function rainbowArch(
  pose: { readonly x: number; readonly z: number; readonly heading: number },
  trackY: number,
): { x: number; y: number; z: number; radius: number; rotationY: number } {
  return {
    x: pose.x,
    y: trackY - RAINBOW.sink,
    z: pose.z,
    radius: RAINBOW.radius,
    // Gauche de la voie : (−sin h, −cos h) = (cos θ, −sin θ) pour θ = h + π/2.
    rotationY: pose.heading + Math.PI / 2,
  };
}
