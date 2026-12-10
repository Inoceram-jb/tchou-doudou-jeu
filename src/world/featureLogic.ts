/**
 * Logique pure des pièces spéciales animées (sans Three) : barrières du passage à niveau et
 * butte du tunnel qui s'efface quand la caméra y entre.
 */

/** Les barrières se baissent quand le train est à moins de cette distance (≈ 4 s à 13 m/s). */
export const BARRIER_CLOSE_AHEAD = 45;
/** Elles se relèvent dès que le dernier véhicule a dégagé la route de cette marge. */
const BARRIER_CLEAR = 3;

/**
 * Barrières baissées ? `front`/`tail` : abscisses de l'avant et de l'arrière du train ;
 * le passage occupe [start, start + length]. En marche arrière, la queue arrive la première.
 */
export function barrierClosed(
  front: number,
  tail: number,
  start: number,
  length: number,
  reversing: boolean,
): boolean {
  const end = start + length;
  return reversing
    ? tail <= end + BARRIER_CLOSE_AHEAD && front >= start - BARRIER_CLEAR
    : front >= start - BARRIER_CLOSE_AHEAD && tail <= end + BARRIER_CLEAR;
}

/** Butte du tunnel : demi-ellipsoïde centré sur la pièce, débordant de 5 m à chaque bout. */
export const TUNNEL_MOUND = { overhang: 5, halfWidth: 10, height: 8 } as const;
/** Marge autour de la butte (le plan proche de la caméra ne doit pas la traverser). */
const MOUND_MARGIN = 1.2;

/**
 * La caméra est-elle dans (ou contre) la butte ? Coordonnées locales à la pièce : `u` le long
 * de la voie depuis son début, `lateral` de côté, `height` au-dessus de la voie.
 */
export function cameraInMound(u: number, lateral: number, height: number, length: number): boolean {
  const a = length / 2 + TUNNEL_MOUND.overhang;
  const du = (u - length / 2) / a;
  const dl = lateral / TUNNEL_MOUND.halfWidth;
  const dh = height / TUNNEL_MOUND.height;
  return du * du + dl * dl + dh * dh < MOUND_MARGIN * MOUND_MARGIN;
}
