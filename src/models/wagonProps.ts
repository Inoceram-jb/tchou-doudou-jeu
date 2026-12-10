import {
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  type BufferGeometry,
} from 'three';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Accessoires des événements de wagons (addendum 0.3 §9), style jouet. Les parties blanches
 * prennent la couleur d'instance (`dressedWood`) : pétales des fleurs, ballons.
 */

/**
 * Hauteur du cœur de la fleur (m) ; elle pousse depuis son pied, à l'origine. Grosse tête, comme
 * un jouet : vue de la poursuite, une fleur de taille réelle n'était qu'un point (captures F).
 */
export const FLOWER_HEAD_Y = 0.8;
const PETAL = { radius: 0.17, ring: 0.21 } as const;

/** Fleur des champs : tige et deux feuilles, cinq pétales (blancs, teints), cœur jaune. */
export function createFlower(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.035, 0.045, FLOWER_HEAD_Y, 5), PALETTE.apple, {
    position: [0, FLOWER_HEAD_Y / 2, 0],
  });
  for (const side of [1, -1]) {
    b.add(new SphereGeometry(0.13, 6, 4), PALETTE.leaf, {
      position: [0.11 * side, 0.28, 0],
      rotation: [0, 0, -0.7 * side],
      scale: [1.4, 0.35, 0.7],
    });
  }
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    b.add(new SphereGeometry(PETAL.radius, 7, 5), PALETTE.white, {
      position: [Math.cos(a) * PETAL.ring, FLOWER_HEAD_Y, Math.sin(a) * PETAL.ring],
      rotation: [0, -a, 0.25],
      scale: [1.25, 0.4, 0.8],
    });
  }
  b.add(new SphereGeometry(0.12, 8, 6), PALETTE.sun, {
    position: [0, FLOWER_HEAD_Y + 0.04, 0],
    scale: [1, 0.7, 1],
  });
  return b.build();
}

/**
 * Ce que la citerne fait pousser en Bonbons (addendum 0.4, jalon E) : une petite sucette à la
 * hauteur d'une fleur, bâton crème, tête en trois anneaux. Le bord et le cœur (blancs) prennent
 * la couleur d'instance ; l'anneau du milieu reste crème : une spirale de bonbon.
 */
export function createLollipopSprout(): BufferGeometry {
  const b = new PartsBuilder();
  const stick = '#FBF4EA';
  b.add(new CylinderGeometry(0.03, 0.03, FLOWER_HEAD_Y, 6), stick, {
    position: [0, FLOWER_HEAD_Y / 2, 0],
  });
  for (const [r, depth, color] of [
    [0.3, 0.08, PALETTE.white],
    [0.2, 0.1, '#FFF6E8'],
    [0.1, 0.12, PALETTE.white],
  ] as const) {
    b.add(new CylinderGeometry(r, r, depth, 16), color, {
      position: [0, FLOWER_HEAD_Y + 0.15, 0],
      rotation: [Math.PI / 2, 0, 0],
    });
  }
  return b.build();
}

/** Rayon du ballon de baudruche (m) ; son centre est à l'origine, la ficelle pend dessous. */
export const TOY_BALLOON_RADIUS = 0.32;
/** Longueur de la ficelle (m), sous le nœud. */
const TOY_BALLOON_STRING = 1;
/** Le bout de la ficelle, sous le centre du ballon (m). */
export const TOY_BALLOON_DROP = TOY_BALLOON_RADIUS * 1.15 + 0.05 + TOY_BALLOON_STRING;

/** Ballon de baudruche du wagon de jouets : ballon blanc (teint), nœud, ficelle crème. */
export function createToyBalloon(): BufferGeometry {
  const b = new PartsBuilder();
  const r = TOY_BALLOON_RADIUS;
  b.add(new SphereGeometry(r, 14, 10), PALETTE.white, { scale: [1, 1.15, 1] });
  b.add(new ConeGeometry(0.06, 0.09, 6), PALETTE.white, {
    position: [0, -r * 1.15 - 0.03, 0],
    rotation: [Math.PI, 0, 0],
  });
  b.add(new CylinderGeometry(0.01, 0.01, TOY_BALLOON_STRING, 4), PALETTE.cream, {
    position: [0, TOY_BALLOON_STRING / 2 - TOY_BALLOON_DROP, 0],
  });
  return b.build();
}

/** Goutte du jet de la citerne : une petite perle bleu clair. */
export function createDroplet(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new IcosahedronGeometry(0.075, 0), '#BFE6FF');
  return b.build();
}
