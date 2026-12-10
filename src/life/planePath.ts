import { MathUtils, Vector3, type PerspectiveCamera } from 'three';

/**
 * Trajet de l'avion à banderole (GDD §6.3), calé sur la caméra active : il traverse l'image de
 * part en part, dans le haut du cadre, loin devant. Retour de recette M4 : posé dans le monde,
 * il passait parfois au-dessus du train (le train le rattrapait) ou trop haut (relief, virage,
 * marche arrière), hors de l'image quand la voix disait le chiffre.
 */
export const PLANE_PATH = {
  /** Durée de la traversée (s). */
  life: 22,
  /** Distance devant la caméra (m), réduite quand la vue plonge (vue du ciel). */
  distance: 100,
  /** Hauteur dans l'image : part de la demi-ouverture verticale au-dessus du centre. */
  elevation: 0.55,
  /** Départ et arrivée hors champ : part de la demi-largeur de l'image. */
  sweep: 1.25,
  /** Le chiffre se dit entre ces deux moments de la traversée (avion bien à l'écran). */
  sayFrom: 0.35,
  sayUntil: 0.65,
  /** Hauteur minimale au-dessus du sol (m). */
  clearance: 8,
} as const;

const forward = new Vector3();
const flatForward = new Vector3();
const right = new Vector3();
const ray = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * Position (repère de rendu) de l'avion à l'avancement `u` (0 → 1) de sa traversée, de
 * `side` (+1 : à droite de l'image) vers l'autre côté. `ground` donne la hauteur du sol en
 * un point du repère de rendu. Écrit dans `out` et le renvoie.
 */
export function planePosition(
  camera: PerspectiveCamera,
  u: number,
  side: 1 | -1,
  ground: (x: number, z: number) => number,
  out: Vector3,
): Vector3 {
  camera.getWorldDirection(forward);
  flatForward.set(forward.x, 0, forward.z);
  // Vue presque verticale : l'avant de l'image est le « haut » de la caméra.
  if (flatForward.lengthSq() < 1e-4) flatForward.copy(UP).applyQuaternion(camera.quaternion);
  flatForward.y = 0;
  flatForward.normalize();
  right.set(-flatForward.z, 0, flatForward.x);
  const halfV = MathUtils.degToRad(camera.fov / 2);
  const pitch = Math.asin(MathUtils.clamp(forward.y, -1, 1));
  // Vue plongeante (ciel) : plus haut dans l'image, donc plus loin devant le train.
  const steep = MathUtils.smoothstep(-pitch, 0.5, 0.9);
  const elev = pitch + halfV * MathUtils.lerp(PLANE_PATH.elevation, 0.8, steep);
  // Rayon de visée : vers l'avant, à la hauteur voulue dans l'image.
  ray.copy(flatForward).multiplyScalar(Math.cos(elev)).setY(Math.sin(elev));
  let distance: number = PLANE_PATH.distance;
  if (ray.y < 0) {
    // Vue plongeante : on s'arrête au-dessus du sol pour ne pas s'y enfoncer.
    const floor = ground(camera.position.x, camera.position.z) + PLANE_PATH.clearance;
    distance = MathUtils.clamp((camera.position.y - floor) / -ray.y, 35, distance);
  }
  const halfWidth = distance * Math.tan(halfV) * camera.aspect;
  const lateral = side * halfWidth * PLANE_PATH.sweep * (1 - 2 * u);
  out.copy(camera.position).addScaledVector(ray, distance).addScaledVector(right, lateral);
  out.y = Math.max(out.y, ground(out.x, out.z) + PLANE_PATH.clearance);
  return out;
}

/** Cap (convention `rotation.y` du jeu) de l'avion qui traverse vers le côté opposé à `side`. */
export function planeHeading(camera: PerspectiveCamera, side: 1 | -1): number {
  camera.getWorldDirection(forward);
  flatForward.set(forward.x, 0, forward.z);
  if (flatForward.lengthSq() < 1e-4) flatForward.copy(UP).applyQuaternion(camera.quaternion);
  // Direction de vol : −side × droite de l'image, soit (side·fz, −side·fx) dans (x, z).
  return Math.atan2(side * flatForward.x, side * flatForward.z);
}
