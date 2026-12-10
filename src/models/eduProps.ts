import {
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Accessoires de l'éveil (GDD §10), style jouet : poteau de borne (le disque du chiffre est à
 * part), ballon-lettre (la lettre est une image tournée vers la caméra). Origine au pied,
 * regard vers +X.
 */

/** Hauteur du centre du disque d'une borne. */
export const MILESTONE_DISC_Y = 1.9;

export function createMilestonePost(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.11, 0.13, MILESTONE_DISC_Y, 8), PALETTE.woodDark, {
    position: [0, MILESTONE_DISC_Y / 2, 0],
  });
  b.add(new CylinderGeometry(0.3, 0.36, 0.25, 10), PALETTE.woodLight, { position: [0, 0.12, 0] });
  return b.build();
}

/** Ballon de baudruche : centre du ballon à `BALLOON_CENTER_Y` au-dessus de l'origine. */
export const BALLOON_CENTER_Y = 3;
export const BALLOON_RADIUS = 1.25;

export function createLetterBalloon(color: ColorRepresentation): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new SphereGeometry(BALLOON_RADIUS, 16, 12), color, {
    position: [0, BALLOON_CENTER_Y, 0],
    scale: [1, 1.15, 1],
  });
  b.add(new ConeGeometry(0.16, 0.24, 8), color, {
    position: [0, BALLOON_CENTER_Y - BALLOON_RADIUS * 1.15 - 0.06, 0],
    rotation: [Math.PI, 0, 0],
  });
  b.add(new CylinderGeometry(0.015, 0.015, 1.6, 4), PALETTE.white, {
    position: [0, BALLOON_CENTER_Y - BALLOON_RADIUS * 1.15 - 1, 0],
  });
  // Petit reflet, comme sur un vrai ballon.
  b.add(new SphereGeometry(0.22, 8, 6), PALETTE.white, {
    position: [0.5, BALLOON_CENTER_Y + 0.6, 0.6],
    scale: [1, 1.4, 0.4],
  });
  return b.build();
}
