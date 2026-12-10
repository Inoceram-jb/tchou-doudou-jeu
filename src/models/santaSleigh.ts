import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PartsBuilder } from './PartsBuilder';

/** Silhouette sombre sur le bleu de la nuit (addendum 0.8.1, B), et la lanterne du traîneau. */
export const SANTA_INK = '#141A35';
const LANTERN = '#FFD66B';
/** Les rennes, de plus en plus haut : l'attelage monte vers le ciel. */
const REINDEER: readonly (readonly [number, number])[] = [
  [2.7, 1.55],
  [4.7, 1.8],
  [6.7, 2.05],
];
/** Point du modèle posé devant la Lune : le Père Noël, au milieu du traîneau. */
const CENTER: readonly [number, number] = [-0.2, 1.7];

type Point = readonly [number, number];

/** Un bâton rond de `a` à `b` (plan XY), à la profondeur `z`. */
function stick(b: PartsBuilder, a: Point, to: Point, radius: number, z = 0): void {
  const dx = to[0] - a[0];
  const dy = to[1] - a[1];
  b.add(new CylinderGeometry(radius, radius, Math.hypot(dx, dy), 6), SANTA_INK, {
    position: [(a[0] + to[0]) / 2, (a[1] + to[1]) / 2, z],
    rotation: [0, 0, Math.atan2(-dx, dy)],
  });
}

function addSleigh(b: PartsBuilder): void {
  b.add(new RoundedBoxGeometry(2.4, 0.9, 1.3, 2, 0.15), SANTA_INK, { position: [-0.1, 0.95, 0] });
  // Le dossier, plus haut, et l'avant qui s'enroule en col de cygne.
  b.add(new RoundedBoxGeometry(0.45, 1.5, 1.3, 2, 0.15), SANTA_INK, { position: [-1.15, 1.3, 0] });
  b.add(new TorusGeometry(0.42, 0.14, 6, 14, Math.PI * 1.25), SANTA_INK, {
    position: [1.0, 1.15, 0],
    rotation: [0, 0, -Math.PI / 2],
  });
  for (const z of [-0.5, 0.5]) {
    // Les patins, relevés à l'avant, et leurs montants.
    b.add(new BoxGeometry(2.9, 0.1, 0.12), SANTA_INK, { position: [-0.05, 0.12, z] });
    b.add(new TorusGeometry(0.3, 0.06, 5, 10, Math.PI * 1.2), SANTA_INK, {
      position: [1.4, 0.42, z],
      rotation: [0, 0, -Math.PI / 2],
    });
    for (const x of [-0.9, 0, 0.9]) {
      b.add(new BoxGeometry(0.1, 0.42, 0.1), SANTA_INK, { position: [x, 0.33, z] });
    }
  }
  // La lanterne, au bout d'une perche : seule lumière de la silhouette.
  stick(b, [0.65, 1.35], [0.8, 1.95], 0.05);
  b.add(new SphereGeometry(0.16, 10, 8), LANTERN, { position: [0.85, 2.05, 0] });
}

function addSanta(b: PartsBuilder): void {
  b.add(new SphereGeometry(0.62, 14, 10), SANTA_INK, {
    position: [-0.3, 1.75, 0],
    scale: [1, 1.05, 0.9],
  });
  b.add(new SphereGeometry(0.34, 12, 8), SANTA_INK, { position: [-0.2, 2.55, 0] });
  // La barbe, en avant ; le bonnet, rabattu vers l'arrière, et son pompon.
  b.add(new SphereGeometry(0.3, 10, 8), SANTA_INK, {
    position: [0.02, 2.33, 0],
    scale: [0.9, 1.15, 0.9],
  });
  b.add(new CylinderGeometry(0.36, 0.36, 0.14, 12), SANTA_INK, {
    position: [-0.24, 2.76, 0],
    rotation: [0, 0, 0.35],
  });
  b.add(new CylinderGeometry(0.02, 0.33, 0.85, 10), SANTA_INK, {
    position: [-0.42, 3.1, 0],
    rotation: [0, 0, 0.75],
  });
  b.add(new SphereGeometry(0.15, 8, 6), SANTA_INK, { position: [-0.74, 3.36, 0] });
  // Les bras tendus qui tiennent les rênes, et la hotte derrière lui.
  for (const z of [-0.3, 0.3]) {
    stick(b, [-0.15, 2.0], [0.45, 1.75], 0.12, z);
    b.add(new SphereGeometry(0.12, 8, 6), SANTA_INK, { position: [0.48, 1.75, z] });
  }
  b.add(new SphereGeometry(0.55, 12, 8), SANTA_INK, {
    position: [-1.3, 2.1, 0],
    scale: [1, 1.1, 1],
  });
  b.add(new CylinderGeometry(0.06, 0.16, 0.3, 8), SANTA_INK, { position: [-1.3, 2.75, 0] });
}

/** Un renne en plein galop dans le ciel, centré sur son corps. */
function addReindeer(b: PartsBuilder, x: number, y: number): void {
  const at = (p: Point): Point => [x + p[0], y + p[1]];
  // Un poitrail rond, une croupe, le ventre plus mince entre les deux.
  b.add(new RoundedBoxGeometry(1.15, 0.5, 0.42, 2, 0.2), SANTA_INK, { position: [x, y, 0] });
  b.add(new SphereGeometry(0.31, 10, 8), SANTA_INK, {
    position: [x + 0.36, y + 0.03, 0],
    scale: [1, 1, 0.7],
  });
  b.add(new SphereGeometry(0.26, 10, 8), SANTA_INK, {
    position: [x - 0.4, y + 0.03, 0],
    scale: [1, 1, 0.8],
  });
  stick(b, at([0.45, 0.15]), at([0.75, 0.58]), 0.14);
  b.add(new RoundedBoxGeometry(0.58, 0.28, 0.26, 2, 0.11), SANTA_INK, {
    position: [x + 0.95, y + 0.62, 0],
    rotation: [0, 0, -0.35],
  });
  b.add(new CylinderGeometry(0.0, 0.07, 0.22, 6), SANTA_INK, {
    position: [x + 0.66, y + 0.8, 0],
    rotation: [0, 0, 0.9],
  });
  // La queue, dressée.
  b.add(new CylinderGeometry(0.0, 0.08, 0.24, 6), SANTA_INK, {
    position: [x - 0.72, y + 0.22, 0],
    rotation: [0, 0, 0.8],
  });
  for (const z of [-0.12, 0.12]) {
    // Les bois : une perche qui monte vers l'arrière, deux andouillers.
    stick(b, at([0.8, 0.72]), at([0.62, 1.3]), 0.05, z);
    stick(b, at([0.72, 0.98]), at([0.95, 1.2]), 0.04, z);
    stick(b, at([0.67, 1.14]), at([0.45, 1.36]), 0.04, z);
    // Les pattes : devant repliées en avant, derrière tendues en arrière (galop volant).
    const lift = z > 0 ? 0.06 : 0;
    stick(b, at([0.45, -0.15]), at([0.72, -0.5 + lift]), 0.07, z);
    stick(b, at([0.72, -0.5 + lift]), at([1.02, -0.52 + lift]), 0.06, z);
    stick(b, at([-0.45, -0.15]), at([-0.85, -0.48 + lift]), 0.07, z);
    stick(b, at([-0.85, -0.48 + lift]), at([-1.22, -0.5 + lift]), 0.06, z);
  }
}

/** Les traits de l'attelage et les rênes, du traîneau aux rennes. */
function addHarness(b: PartsBuilder): void {
  let from: Point = [1.2, 1.0];
  for (const [x, y] of REINDEER) {
    stick(b, from, [x - 0.55, y - 0.05], 0.05);
    from = [x + 0.55, y - 0.05];
  }
  const first = REINDEER[0] as Point;
  stick(b, [0.5, 1.78], [first[0] + 0.75, first[1] + 0.55], 0.03);
}

/**
 * Le Père Noël dans son traîneau, tiré par trois rennes (addendum 0.8.1, B), style jouet en
 * bois, tout d'une seule couleur sombre sauf la lanterne : une silhouette dans le ciel de nuit,
 * un seul draw call. Regard vers +X ; l'origine est le Père Noël (`CENTER`), qui passe devant la
 * Lune. Unités du jouet : l'événement l'agrandit.
 */
export function createSantaSleigh(): BufferGeometry {
  const b = new PartsBuilder();
  addSleigh(b);
  addSanta(b);
  for (const [x, y] of REINDEER) addReindeer(b, x, y);
  addHarness(b);
  const geometry = b.build();
  geometry.translate(-CENTER[0], -CENTER[1], 0);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
