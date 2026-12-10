import { Vector3, type PerspectiveCamera } from 'three';

/** Une zone touchable à l'écran (coordonnées −1 à 1, y vers le haut) : centre et demi-tailles. */
export interface ScreenZone<T> {
  readonly touch: T;
  readonly x: number;
  readonly y: number;
  readonly hw: number;
  readonly hh: number;
}

/**
 * Ce qu'il y a sous le doigt (addendum 0.8 C) : parmi les zones qui contiennent le point, celle
 * dont le centre est le plus proche (rapporté à sa taille) ; `null` hors de toute zone.
 */
export function pickZone<T>(x: number, y: number, zones: readonly ScreenZone<T>[]): T | null {
  let best: ScreenZone<T> | null = null;
  let bestD = Infinity;
  for (const z of zones) {
    const dx = (x - z.x) / z.hw;
    const dy = (y - z.y) / z.hh;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = z;
    }
  }
  return best ? best.touch : null;
}

const toCamera = new Vector3();
const projected = new Vector3();

/**
 * Zone à l'écran d'un objet centré en `center` (monde), de demi-largeur et demi-hauteur données
 * (m) ; `null` s'il est derrière la caméra. Les matrices de la caméra doivent être à jour.
 */
export function screenZone<T>(
  camera: PerspectiveCamera,
  center: Vector3,
  halfWidth: number,
  halfHeight: number,
  touch: T,
): ScreenZone<T> | null {
  toCamera.copy(center).applyMatrix4(camera.matrixWorldInverse);
  const depth = -toCamera.z;
  if (depth <= camera.near) return null;
  projected.copy(center).project(camera);
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  return {
    touch,
    x: projected.x,
    y: projected.y,
    hw: halfWidth / (depth * tan * camera.aspect),
    hh: halfHeight / (depth * tan),
  };
}
