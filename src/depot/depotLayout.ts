import { LOCO_IDS } from '../train/catalog';
import { WAGON_LENGTH } from '../models/vehicles';

/**
 * Disposition du dépôt (GDD §8.3), logique pure. Repère du hangar : sol en y = 0, la caméra
 * regarde vers −z, la porte de sortie est à droite (+x), comme la vue maquette.
 */
const SHELF_SCALE = 0.24;

export const DEPOT = {
  fov: 50,
  /** Plaque tournante : centre, rayon, distance du centre d'une loco au centre de la plaque. */
  table: { x: 0, z: -4, radius: 7.4, spoke: 4.4 },
  /** Étape wagons : le train est composé sur la voie droite qui traverse la plaque. */
  trainZ: -4,
  /** Nez de la loco ; les wagons s'ajoutent vers la gauche. */
  trainFrontX: 8,
  /** Sortie : la porte du hangar, à droite. */
  doorX: 34,
  /** Étagère de wagons, attachée à la caméra (toujours en bas de l'image). */
  shelf: {
    scale: SHELF_SCALE,
    wagonLength: WAGON_LENGTH * SHELF_SCALE,
    spacing: 1.12,
    distance: 7,
    drop: -2.05,
    tilt: 0.28,
    lift: 0.28,
  },
  /** Cadrage de l'étape wagons : recul minimal et inclinaison de la caméra. */
  minDistance: 16,
  elevation: (22 * Math.PI) / 180,
  /** Format d'écran le plus étroit pour lequel le train doit tenir dans l'image. */
  narrowestAspect: 4 / 3,
} as const;

const SPOKE_STEP = (2 * Math.PI) / LOCO_IDS.length;

/** Place de l'étagère : parts de la largeur de l'écran laissées libres, taille au plus. */
export interface ShelfReserve {
  readonly left: number;
  readonly right: number;
  readonly maxScale: number;
}

export interface FlatPose {
  readonly x: number;
  readonly z: number;
  /** Cap (convention du jeu : direction (cos θ, −sin θ), le modèle regarde vers +X). */
  readonly heading: number;
}

/** Angle de la plaque pour que la loco `index` regarde la caméra (+z). */
export function tableAngleFor(index: number): number {
  return -Math.PI / 2 - index * SPOKE_STEP;
}

/** Pose de la loco `index` sur son rayon, la plaque tournée de `tableAngle`. */
export function spokePose(index: number, tableAngle: number): FlatPose {
  const heading = tableAngle + index * SPOKE_STEP;
  return {
    x: DEPOT.table.x + Math.cos(heading) * DEPOT.table.spoke,
    z: DEPOT.table.z - Math.sin(heading) * DEPOT.table.spoke,
    heading,
  };
}

/** Abscisse locale (repère de l'étagère) de la case `index` sur `count`, cases centrées. */
export function shelfSlotX(index: number, count: number): number {
  return (index - (count - 1) / 2) * DEPOT.shelf.spacing;
}

export interface DepotCamera {
  readonly position: { x: number; y: number; z: number };
  readonly target: { x: number; y: number; z: number };
}

/** Cadrage de chaque étape ; à l'étape wagons, le train entier tient dans l'image. */
export function depotCamera(step: 'loco' | 'wagons', trainLength: number): DepotCamera {
  if (step === 'loco') {
    return {
      position: { x: DEPOT.table.x, y: 4.6, z: DEPOT.table.z + 13 },
      target: { x: DEPOT.table.x, y: 1.3, z: DEPOT.table.z + 1.5 },
    };
  }
  const halfFov = (DEPOT.fov * Math.PI) / 360;
  const fit = (trainLength + 6) / (2 * Math.tan(halfFov) * DEPOT.narrowestAspect);
  const distance = Math.max(DEPOT.minDistance, fit);
  const target = { x: DEPOT.trainFrontX - trainLength / 2, y: 1.2, z: DEPOT.trainZ };
  return {
    position: {
      x: target.x,
      y: target.y + distance * Math.sin(DEPOT.elevation),
      z: target.z + distance * Math.cos(DEPOT.elevation),
    },
    target,
  };
}
