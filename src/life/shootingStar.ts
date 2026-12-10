/**
 * Trajet d'une étoile filante dans le repère de la caméra (x à droite, y en haut, à `depth`
 * devant elle). Elle traverse le ciel en descendant ; `angle` oriente sa traînée pour que la
 * tête (+X du plan) aille toujours dans le sens du mouvement, quel que soit le côté de départ.
 */
export const SHOOTING_STAR = {
  seconds: 1.3,
  /** Largeur de la traversée, hauteur de départ et descente (m). */
  sweep: 120,
  height: 92,
  drop: 26,
  depth: 220,
} as const;

export interface StarPlace {
  readonly x: number;
  readonly y: number;
  /** Rotation de la traînée autour de l'axe de visée (rad). */
  readonly angle: number;
}

/** `side` : sens de la traversée (+1 vers la droite) ; `u` : avancement de 0 à 1. */
export function shootingStarAt(side: 1 | -1, u: number): StarPlace {
  const { sweep, height, drop } = SHOOTING_STAR;
  return {
    x: side * sweep * (u - 0.5),
    y: height - drop * u,
    angle: Math.atan2(-drop, side * sweep),
  };
}
