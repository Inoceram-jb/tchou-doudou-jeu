import { ConeGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AgentKind } from '../life/agentKinds';
import { createBoatGeometry } from './meshes/boat';
import { createCamelGeometry } from './meshes/camel';
import { createCowGeometry } from './meshes/cow';
import { createDeerGeometry } from './meshes/deer';
import { createDogGeometry } from './meshes/dog';
import { createFennecGeometry } from './meshes/fennec';
import { createGoatGeometry } from './meshes/goat';
import { createGullGeometry } from './meshes/gull';
import { createGummyBearGeometry } from './meshes/gummyBear';
import { createMarmotGeometry } from './meshes/marmot';
import { createOwlGeometry } from './meshes/owl';
import { createRabbitGeometry } from './meshes/rabbit';
import { createSheepGeometry } from './meshes/sheep';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Agents d'ambiance procéduraux, style jouet (GDD §6.1, §18) : formes rondes, couleurs
 * franches, gros yeux gentils. Origine aux pieds, regard vers +X. Une géométrie par espèce
 * (instanciée) ; les vêtements des gens sont blancs pour prendre la couleur d'instance.
 */
const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 1, r);
const leg = (h: number, r = 0.07) => new CylinderGeometry(r, r, h, 6);

function eyes(b: PartsBuilder, x: number, y: number, dz: number, r = 0.05): void {
  for (const z of [-dz, dz]) {
    b.add(new SphereGeometry(r, 6, 5), PALETTE.ink, { position: [x, y, z] });
  }
}

/**
 * Personnage : corps blanc (teinté par instance), tête, cheveux ; `s` = taille. `arms` : côtés
 * dont le bras est dessiné (le chef de gare a son bras droit à part, pour agiter son drapeau).
 */
export function person(
  b: PartsBuilder,
  s: number,
  hair: string,
  arms: readonly number[] = [-0.27, 0.27],
): void {
  b.add(leg(0.5 * s, 0.08 * s), PALETTE.charcoal, { position: [0, 0.25 * s, -0.1 * s] });
  b.add(leg(0.5 * s, 0.08 * s), PALETTE.charcoal, { position: [0, 0.25 * s, 0.1 * s] });
  b.add(box(0.36 * s, 0.6 * s, 0.42 * s, 0.12 * s), PALETTE.white, { position: [0, 0.8 * s, 0] });
  for (const z of arms) {
    b.add(leg(0.45 * s, 0.06 * s), PALETTE.white, {
      position: [0, 0.82 * s, z * s],
      rotation: [z > 0 ? -0.2 : 0.2, 0, 0],
    });
  }
  b.add(new SphereGeometry(0.22 * s, 10, 8), PALETTE.skin, { position: [0, 1.32 * s, 0] });
  b.add(new SphereGeometry(0.23 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair, {
    position: [-0.02 * s, 1.36 * s, 0],
  });
  eyes(b, 0.2 * s, 1.34 * s, 0.08 * s, 0.035 * s);
}

export function createAnimalGeometry(kind: AgentKind): BufferGeometry {
  if (kind === 'boat') return createBoatGeometry();
  if (kind === 'camel') return createCamelGeometry();
  if (kind === 'cow') return createCowGeometry();
  if (kind === 'deer') return createDeerGeometry();
  if (kind === 'dog') return createDogGeometry();
  if (kind === 'fennec') return createFennecGeometry();
  if (kind === 'goat') return createGoatGeometry();
  if (kind === 'gull') return createGullGeometry();
  if (kind === 'gummyBear') return createGummyBearGeometry();
  if (kind === 'marmot') return createMarmotGeometry();
  if (kind === 'owl') return createOwlGeometry();
  if (kind === 'rabbit') return createRabbitGeometry();
  if (kind === 'sheep') return createSheepGeometry();
  const b = new PartsBuilder();
  switch (kind) {
    case 'chicken':
      b.add(leg(0.18, 0.025), PALETTE.sun, { position: [0, 0.09, -0.06] });
      b.add(leg(0.18, 0.025), PALETTE.sun, { position: [0, 0.09, 0.06] });
      b.add(new SphereGeometry(0.2, 10, 8), PALETTE.white, { position: [0, 0.32, 0] });
      b.add(new SphereGeometry(0.12, 8, 6), PALETTE.white, { position: [0.16, 0.5, 0] });
      b.add(new ConeGeometry(0.04, 0.1, 6), PALETTE.sun, {
        position: [0.3, 0.5, 0],
        rotation: [0, 0, -Math.PI / 2],
      });
      b.add(box(0.1, 0.1, 0.03, 0.02), PALETTE.tomato, { position: [0.16, 0.63, 0] });
      eyes(b, 0.24, 0.53, 0.07, 0.025);
      break;
    case 'bird':
      b.add(new SphereGeometry(0.13, 8, 6), PALETTE.sky, { position: [0, 0.15, 0] });
      b.add(new SphereGeometry(0.08, 6, 5), PALETTE.sky, { position: [0.12, 0.25, 0] });
      b.add(new ConeGeometry(0.03, 0.08, 6), PALETTE.orange, {
        position: [0.22, 0.25, 0],
        rotation: [0, 0, -Math.PI / 2],
      });
      for (const z of [-0.14, 0.14]) {
        b.add(box(0.16, 0.03, 0.14, 0.01), '#2F6BB0', { position: [-0.02, 0.18, z] });
      }
      eyes(b, 0.17, 0.28, 0.04, 0.018);
      break;
    case 'pedestrian':
      person(b, 1, PALETTE.woodDark);
      break;
    case 'child':
      person(b, 0.72, PALETTE.orange);
      break;
    case 'farmer':
      person(b, 1, PALETTE.woodDark);
      // Chapeau de paille.
      b.add(new CylinderGeometry(0.42, 0.42, 0.04, 16), PALETTE.sun, { position: [0, 1.52, 0] });
      b.add(new CylinderGeometry(0.2, 0.22, 0.2, 14), PALETTE.sun, { position: [0, 1.62, 0] });
      break;
  }
  return b.build();
}
