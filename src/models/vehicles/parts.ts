import {
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GROOVE_OFFSET } from '../../track/trackMesh';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';

/**
 * Pièces partagées des véhicules procéduraux, style jouet en bois : formes arrondies, couleurs
 * franches, visage bienveillant sur la loco. Chaque modèle regarde vers +X, origine au centre,
 * y = 0 au niveau du dessus de la voie. Les roues sont à part (instanciées, elles tournent).
 */
export const WHEEL_RADIUS = 0.42;
export const WHEEL_Y = WHEEL_RADIUS - 0.05;
/** La plus longue des locos (train rapide). */
export const MAX_LOCO_LENGTH = 5.2;
export const HALF_PI = Math.PI / 2;

export interface WheelSlot {
  readonly x: number;
  readonly z: number;
}

export interface VehicleModel {
  readonly geometry: BufferGeometry;
  readonly length: number;
  readonly bogieInset: number;
  readonly wheels: readonly WheelSlot[];
  /** Sommet de la cheminée, en repère local (fumée). */
  readonly chimneyTop?: readonly [number, number, number];
  /** Loco : tête du conducteur penché à la fenêtre (côté gauche), s'il a un chapeau. */
  readonly driverAt?: readonly [number, number, number];
  /** Loco : ses yeux (fin de session, elle les ferme). */
  readonly eyes?: EyeSpot;
  /** Wagon-lettres : emplacements des panneaux où s'affiche la lettre (un par côté). */
  readonly letterPanels?: readonly LetterPanel[];
  /** Wagon arc-en-ciel : panneaux où défilent les rayures (un par côté). */
  readonly stripePanels?: readonly StripePanel[];
  /** Wagon de jouets : ses ballons, à part de la carrosserie (ils s'envolent, puis regonflent). */
  readonly balloons?: readonly BalloonSlot[];
}

/** Un ballon de baudruche posé sur un wagon : centre du ballon en repère local, couleur. */
export interface BalloonSlot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: keyof typeof PALETTE;
}

/** Yeux d'une loco : centre (x, y), écart de chaque œil (±z), couleur du visage autour. */
export interface EyeSpot {
  readonly x: number;
  readonly y: number;
  readonly spread: number;
  readonly skin: string;
}

/** Panneau rectangulaire (face vers +Z une fois tourné de `rotationY`), en repère local. */
export interface StripePanel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly width: number;
  readonly height: number;
}

/** Panneau plat (face vers +Z une fois tourné de `rotationY`), en repère local. */
export interface LetterPanel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
  readonly size: number;
}

/** Boîte arrondie : 2 subdivisions (≈ 300 triangles) ; `seg = 1` pour les petites pièces. */
export const box = (w: number, h: number, d: number, r: number, seg = 2) =>
  new RoundedBoxGeometry(w, h, d, seg, r);
/** Cylindre couché le long de l'axe X. */
export const tubeX = (r: number, len: number, seg = 20) => new CylinderGeometry(r, r, len, seg);
export const sideWheels = (xs: readonly number[]): WheelSlot[] =>
  xs.flatMap((x) => [
    { x, z: GROOVE_OFFSET },
    { x, z: -GROOVE_OFFSET },
  ]);

export function chassis(b: PartsBuilder, length: number, color: ColorRepresentation): void {
  b.add(box(length - 0.1, 0.32, 1.2, 0.1), color, { position: [0, 0.62, 0] });
  // Attelages visibles aux deux bouts.
  b.add(box(0.3, 0.16, 0.22, 0.05, 1), PALETTE.charcoal, { position: [length / 2, 0.6, 0] });
  b.add(box(0.3, 0.16, 0.22, 0.05, 1), PALETTE.charcoal, { position: [-length / 2, 0.6, 0] });
}

/** Les yeux sont à cette hauteur au-dessus du centre du visage (m). */
export const EYE_ABOVE = 0.12;
/** Sourire : demi-cercle qui pend à `below` m sous le centre du visage, boudin de rayon `tube`. */
export const MOUTH = { below: 0.08, radius: 0.16, tube: 0.03 } as const;

/**
 * Visage bienveillant (yeux ronds, reflets, sourire) sur une face tournée vers +X.
 * `mouthAhead` : avancée du sourire, pour un nez bombé où il resterait noyé.
 */
export function face(b: PartsBuilder, x: number, y: number, spread = 0.2, mouthAhead = 0.01): void {
  for (const z of [-spread, spread]) {
    b.add(new SphereGeometry(0.11, 14, 10), PALETTE.ink, { position: [x, y + EYE_ABOVE, z] });
    b.add(new SphereGeometry(0.035, 8, 6), PALETTE.white, {
      position: [x + 0.09, y + 0.17, z + 0.03],
    });
  }
  b.add(new TorusGeometry(MOUTH.radius, MOUTH.tube, 6, 14, Math.PI), PALETTE.ink, {
    position: [x + mouthAhead, y - MOUTH.below, 0],
    rotation: [Math.PI, HALF_PI, 0],
  });
}

export const WAGON_LENGTH = 3.8;
export const WAGON_WHEELS = sideWheels([1.1, -1.1]);

/** Modèle d'un wagon (longueur, bogies et roues communs à tous). */
export const wagon = (b: PartsBuilder, extra: Partial<VehicleModel> = {}): VehicleModel => ({
  geometry: b.build(),
  length: WAGON_LENGTH,
  bogieInset: 0.7,
  wheels: WAGON_WHEELS,
  ...extra,
});

/** Roue épaisse : bandage sombre et moyeu rouge, axe le long de Z. */
export function createWheelGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.22, 18), PALETTE.ink, {
    rotation: [HALF_PI, 0, 0],
  });
  b.add(new CylinderGeometry(0.26, 0.26, 0.26, 14), PALETTE.tomato, { rotation: [HALF_PI, 0, 0] });
  // Un rayon clair pour voir la roue tourner.
  b.add(box(0.6, 0.09, 0.27, 0.03, 1), PALETTE.sun, {});
  return b.build();
}
