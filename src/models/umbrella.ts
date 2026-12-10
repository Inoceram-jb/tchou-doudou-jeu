import {
  CylinderGeometry,
  Euler,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Matrix4,
} from 'three';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Parapluie des piétons et des enfants (addendum 0.3 §5), style jouet : une toile ronde et
 * blanche (teintée par la couleur d'instance), fermée en dessous, sur un manche sombre. Une
 * seule géométrie pour tous. Repère : le manche est sur l'axe Y, son pied à la main (y = 0,7).
 */
const CANOPY_RADIUS = 0.62;
const CANOPY_Y = 1.95;
const HAND_Y = 0.7;
/** Le manche tenu à côté du corps (m, pour un adulte) : un peu devant, contre le bras. */
const HAND = { x: 0.06, z: 0.33 } as const;
/** Le parapluie penche vers le porteur : la toile vient au-dessus de sa tête. */
const TILT = -0.15;
/** Taille du porteur (`person` de `models/animals`). */
const CARRIER_SIZE = { pedestrian: 1, child: 0.72 } as const;
export type UmbrellaCarrier = keyof typeof CARRIER_SIZE;

export function createUmbrellaGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.022, 0.022, CANOPY_Y - HAND_Y, 6), PALETTE.charcoal, {
    position: [0, (CANOPY_Y + HAND_Y) / 2, 0],
  });
  // La toile : une demi-sphère aplatie, et un disque un peu plus sombre qui la ferme en dessous.
  b.add(new SphereGeometry(CANOPY_RADIUS, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), PALETTE.white, {
    position: [0, CANOPY_Y, 0],
    scale: [1, 0.5, 1],
  });
  b.add(new CylinderGeometry(CANOPY_RADIUS, CANOPY_RADIUS, 0.02, 10), '#D9D9D9', {
    position: [0, CANOPY_Y - 0.01, 0],
  });
  b.add(new SphereGeometry(0.045, 6, 5), PALETTE.charcoal, {
    position: [0, CANOPY_Y + CANOPY_RADIUS * 0.5 + 0.02, 0],
  });
  return b.build();
}

const position = new Vector3();
const scale = new Vector3();
const tilt = new Quaternion().setFromEuler(new Euler(TILT, 0, 0));

/** Rebond de jouet : dépasse un peu avant de se poser (0 → 1). */
function pop(t: number): number {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

/**
 * Place du parapluie dans le repère de son porteur (pieds à l'origine, regard vers +X), à cette
 * ouverture (0 = rangé, 1 = grand ouvert) : il sort fin et court, puis s'ouvre d'un coup. Il est
 * rigide avec le corps : il suit ses réactions (coucou, saut) sans jamais toucher la tête.
 */
export function umbrellaMatrix(kind: UmbrellaCarrier, open: number, out: Matrix4): Matrix4 {
  const s = CARRIER_SIZE[kind];
  const o = open < 0 ? 0 : open > 1 ? 1 : open;
  const wide = 0.1 + 0.9 * pop(o);
  position.set(HAND.x * s, 0, HAND.z * s);
  scale.set(s * wide, s * (0.9 + 0.1 * o), s * wide);
  return out.compose(position, tilt, scale);
}
