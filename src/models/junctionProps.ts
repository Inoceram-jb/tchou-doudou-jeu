import { CylinderGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

const HALF_PI = Math.PI / 2;

/**
 * Accessoires d'aiguillage (GDD §5.4), modélisés en blanc : leur couleur vient du matériau
 * (une couleur de branche = un matériau en cache), pour ne créer aucune géométrie par
 * aiguillage. Repère : la voie part vers +X.
 */

/** Arche au-dessus de l'entrée d'une branche : deux poteaux et un demi-cercle. */
export function createArchGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  for (const z of [-1.45, 1.45]) {
    b.add(new CylinderGeometry(0.13, 0.15, 3.3, 10), PALETTE.white, { position: [0, 1.65, z] });
  }
  b.add(new TorusGeometry(1.45, 0.15, 8, 22, Math.PI), PALETTE.white, {
    position: [0, 3.3, 0],
    rotation: [0, HALF_PI, 0],
  });
  return b.build();
}

/** Panneau rond sur poteau ; le disque regarde vers −X (vers le train qui arrive). */
export function createSignGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.08, 0.08, 2.4, 8), PALETTE.woodDark, { position: [0, 1.2, 0] });
  b.add(new CylinderGeometry(0.95, 0.95, 0.1, 28), PALETTE.white, {
    position: [0, 2.9, 0],
    rotation: [0, 0, HALF_PI],
  });
  return b.build();
}

/** Socle du levier d'aiguillage (fixe). */
export function createLeverBaseGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new RoundedBoxGeometry(0.8, 0.45, 0.6, 2, 0.08), PALETTE.charcoal, {
    position: [0, 0.22, 0],
  });
  return b.build();
}

/** Manche du levier, pivot à l'origine, vers +Y (tourné autour de X pour basculer). */
export function createLeverHandleGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.06, 0.06, 1.1, 8), PALETTE.cream, { position: [0, 0.55, 0] });
  b.add(new SphereGeometry(0.17, 12, 8), PALETTE.tomato, { position: [0, 1.15, 0] });
  return b.build();
}

/** Butte fleurie qui termine la branche non choisie (« se fond dans le décor »). */
export function createEndMoundGeometry(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new SphereGeometry(3.2, 14, 8, 0, Math.PI * 2, 0, HALF_PI), PALETTE.leaf, {
    scale: [1, 0.55, 1],
  });
  const flowers: readonly (readonly [number, number, string])[] = [
    [0.8, 0.6, PALETTE.sun],
    [-1.2, 0.9, PALETTE.tomato],
    [0.2, -1.4, PALETTE.white],
    [-0.4, 1.8, PALETTE.violet],
    [1.6, -0.6, PALETTE.orange],
    [-1.7, -0.8, PALETTE.sun],
  ];
  for (const [x, z, color] of flowers) {
    const r = Math.hypot(x, z) / 3.2;
    b.add(new SphereGeometry(0.22, 8, 6), color, {
      position: [x, 1.76 * Math.sqrt(Math.max(0, 1 - r * r)) + 0.05, z],
    });
  }
  b.add(new SphereGeometry(1.0, 10, 7), PALETTE.pine, { position: [1.4, 1.2, 1.2] });
  b.add(new SphereGeometry(0.8, 10, 7), PALETTE.pine, { position: [-1.3, 1.1, -1.4] });
  return b.build();
}
