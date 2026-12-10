import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FEATURE_LENGTH } from '../track/PieceCatalog';
import { createRedButteGeometry } from './meshes/redButte';
import { createTunnelMoundGeometry } from './meshes/tunnelMound';
import { createTunnelPortalsGeometry } from './meshes/tunnelPortals';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Pièces spéciales de la voie (GDD §5.2), style jouet en bois. Repère local : x le long de la
 * voie (de 0 à la longueur de la pièce), y vers le haut depuis le dessous de la planche de voie,
 * z de côté. Une géométrie par type, partagée par toutes les instances.
 */
const STONE = '#C9C3BA';
const STONE_DARK = '#A9A39B';

/** Garde-corps des deux côtés : poteaux et lisse. */
function railings(b: PartsBuilder, length: number, post: string, rail: string, z = 1.6): void {
  for (const side of [-1, 1]) {
    for (let x = 0.4; x <= length - 0.3; x += 2) {
      b.add(new CylinderGeometry(0.08, 0.08, 0.95, 8), post, { position: [x, 0.47, side * z] });
    }
    b.add(new RoundedBoxGeometry(length, 0.14, 0.14, 1, 0.05), rail, {
      position: [length / 2, 0.98, side * z],
    });
  }
}

/** Petit pont en bois : tablier, culées en pierre, garde-corps (la rivière : `courseRibbon`). */
export function createBridge(): BufferGeometry {
  const L = FEATURE_LENGTH.bridge;
  const b = new PartsBuilder();
  b.add(new RoundedBoxGeometry(L + 1, 0.36, 3.4, 2, 0.08), PALETTE.woodDark, {
    position: [L / 2, -0.19, 0],
  });
  for (const z of [-1.45, 1.45]) {
    b.add(new BoxGeometry(L, 0.5, 0.3), PALETTE.woodDark, { position: [L / 2, -0.6, z] });
  }
  for (const x of [0.6, L - 0.6]) {
    b.add(new RoundedBoxGeometry(2.2, 3, 4.2, 2, 0.15), STONE, { position: [x, -1.85, 0] });
  }
  railings(b, L, PALETTE.tomato, PALETTE.sun);
  return b.build();
}

/** Viaduc en pierre au-dessus d'une vallée : piles, arches, tablier, garde-corps blancs. */
export function createViaduct(): BufferGeometry {
  const L = FEATURE_LENGTH.viaduct;
  const b = new PartsBuilder();
  b.add(new RoundedBoxGeometry(L + 1, 0.5, 3.6, 2, 0.1), STONE, { position: [L / 2, -0.26, 0] });
  const piers = [0, 8, 24, 40, L];
  for (const x of piers) {
    b.add(new RoundedBoxGeometry(2.2, 16, 3.2, 2, 0.2), STONE_DARK, { position: [x, -8.4, 0] });
  }
  for (let i = 0; i + 1 < piers.length; i++) {
    const x0 = piers[i] as number;
    const x1 = piers[i + 1] as number;
    const r = (x1 - x0) / 2;
    b.add(new TorusGeometry(r, 0.6, 8, 24, Math.PI), STONE, {
      position: [(x0 + x1) / 2, -0.5 - r, 0],
      scale: [1, 1, 2.6],
    });
  }
  railings(b, L, PALETTE.white, PALETTE.white, 1.7);
  return b.build();
}

/**
 * Portails du tunnel (refonte low-poly Blender) : deux arches en pierres de taille chaudes avec
 * clé de voûte ocre, socles évasés, 4 lanternes de façade et 10 appliques murales intérieures
 * lumineuses la nuit (`glow: 1`), respectant strictement le gabarit libre `PORTAL` (2,6 × 3,6 m).
 */
export function createTunnelPortals(): BufferGeometry {
  return createTunnelPortalsGeometry();
}

/**
 * Butte du tunnel montagne (refonte low-poly Blender) : colline alpine à deux bosses, sommet
 * rocheux enneigé, sapins et rochers au pied, percée au gabarit libre `PORTAL`.
 */
export function createTunnelMound(): BufferGeometry {
  return createTunnelMoundGeometry();
}

/**
 * Butte rouge du désert (refonte low-poly Blender) : canyon en gradins terre-cuite à deux pitons
 * asymétriques coiffés de grès abricot, ourlet de sable doré, cactus saguaro et rochers ocre,
 * percé de part en part au gabarit libre `PORTAL`.
 */
export function createRedButte(): BufferGeometry {
  return createRedButteGeometry();
}

/** Passage à niveau : poteaux des barrières (la route : `courseRibbon`). */
export function createCrossing(): BufferGeometry {
  const b = new PartsBuilder();
  for (const [x, z] of CROSSING_POSTS) {
    b.add(new CylinderGeometry(0.14, 0.16, 1.3, 10), PALETTE.white, { position: [x, 0.65, z] });
    b.add(new RoundedBoxGeometry(0.5, 0.5, 0.5, 1, 0.08), PALETTE.charcoal, {
      position: [x, 1.15, z],
    });
  }
  return b.build();
}

/** Pied des deux barrières, de part et d'autre de la voie (une par côté de la route). */
export const CROSSING_POSTS: readonly (readonly [number, number])[] = [
  [FEATURE_LENGTH.crossing / 2 - 2.7, 3.1],
  [FEATURE_LENGTH.crossing / 2 + 2.7, -3.1],
];
export const BARRIER_PIVOT_Y = 1.15;

/** Lisse de barrière rayée rouge et blanc, pivot à l'origine, couchée le long de +X. */
export function createBarrierArm(): BufferGeometry {
  const b = new PartsBuilder();
  for (let i = 0; i < 5; i++) {
    b.add(new BoxGeometry(0.9, 0.16, 0.12), i % 2 ? PALETTE.white : PALETTE.tomato, {
      position: [0.25 + i * 0.9, 0, 0],
    });
  }
  return b.build();
}

/** Feux du passage à niveau (deux sur chaque face du boîtier), clignotants. */
export function createCrossingLights(): BufferGeometry {
  const b = new PartsBuilder();
  for (const [x, z] of CROSSING_POSTS) {
    for (const dx of [-0.27, 0.27]) {
      for (const dz of [-0.13, 0.13]) {
        b.add(new SphereGeometry(0.09, 10, 8), PALETTE.white, {
          position: [x + dx, 1.15, z + dz],
        });
      }
    }
  }
  return b.build();
}
