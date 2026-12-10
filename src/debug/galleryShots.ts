import { Box3, Vector3, type PerspectiveCamera } from 'three';
import type { EyeSpot } from '../models/vehicles';

/**
 * Galerie des modèles (addendum 0.1.1 §A2) : les 5 prises de chaque loco et de chaque wagon,
 * 4 angles et un gros plan de la face. Cadrage seul (logique pure, testée sans WebGL).
 */
export const GALLERY_SHOTS = ['front', 'threeQuarter', 'side', 'rear', 'face'] as const;
export type GalleryShot = (typeof GALLERY_SHOTS)[number];

/** Part de l'image (hauteur ou largeur, la plus contraignante) occupée par le sujet. */
const FILL = 0.85;

/** Du sujet vers la caméra. Les modèles regardent +X ; leur gauche (le conducteur) est −Z. */
const TOWARD_CAMERA: Readonly<Record<GalleryShot, readonly [number, number, number]>> = {
  front: [1, 0.15, 0],
  threeQuarter: [1, 0.4, -0.9],
  side: [0, 0.12, -1],
  rear: [-1, 0.2, 0],
  // Un peu plongeant : le dessus du nez (pare-brise du train rapide) se lit avec la bouche.
  face: [1, 0.35, 0],
};

/** Profondeur du nez gardée pour le gros plan d'un wagon (sans visage) : son bout avant. */
const WAGON_NOSE_DEPTH = 0.5;

/**
 * Ce que la prise doit cadrer : tout le véhicule, ou pour le gros plan sa face (pour une loco,
 * la bouche sous les yeux et le dessus du nez ; pour un wagon, son bout avant).
 */
export function shotSubject(body: Box3, eyes: EyeSpot | undefined, shot: GalleryShot): Box3 {
  if (shot !== 'face') return body.clone();
  if (!eyes) {
    return new Box3(
      new Vector3(body.max.x - WAGON_NOSE_DEPTH, body.min.y, body.min.z),
      body.max.clone(),
    );
  }
  const s = eyes.spread;
  return new Box3(
    new Vector3(eyes.x - 0.2, eyes.y - 2.4 * s, -2 * s),
    new Vector3(eyes.x + 0.1, eyes.y + 3 * s, 2 * s),
  );
}

const center = new Vector3();
const toward = new Vector3();
const right = new Vector3();
const up = new Vector3();
const corner = new Vector3();

/** Place la caméra pour que le sujet entier tienne dans l'image, centré, sur `FILL` de sa taille. */
export function frameShot(subject: Box3, shot: GalleryShot, camera: PerspectiveCamera): void {
  frameToward(subject, TOWARD_CAMERA[shot], camera);
}

/** Comme `frameShot`, la caméra placée dans la direction `from` (du sujet vers elle). */
export function frameToward(
  subject: Box3,
  from: readonly [number, number, number],
  camera: PerspectiveCamera,
): void {
  subject.getCenter(center);
  toward.set(...from).normalize();
  camera.position.copy(center).add(toward);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  const tanV = Math.tan((camera.fov * Math.PI) / 360) * FILL;
  const tanH = tanV * camera.aspect;
  let distance = 0;
  for (let i = 0; i < 8; i++) {
    corner
      .set(
        i & 1 ? subject.max.x : subject.min.x,
        i & 2 ? subject.max.y : subject.min.y,
        i & 4 ? subject.max.z : subject.min.z,
      )
      .sub(center);
    const depth = corner.dot(toward);
    distance = Math.max(
      distance,
      depth + Math.abs(corner.dot(up)) / tanV,
      depth + Math.abs(corner.dot(right)) / tanH,
    );
  }
  camera.position.copy(center).addScaledVector(toward, distance);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
