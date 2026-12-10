import {
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  ConeGeometry,
  type BufferGeometry,
} from 'three';
import type { HatId } from '../save/schema';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

const HALF_PI = Math.PI / 2;
const HEAD = 0.21;
const cache = new Map<HatId, BufferGeometry>();

/** Tête ronde du conducteur, qui regarde vers l'avant (+X), visage souriant. */
function head(b: PartsBuilder): void {
  b.add(new SphereGeometry(HEAD, 18, 12), PALETTE.skin, {});
  for (const z of [-0.075, 0.075]) {
    b.add(new SphereGeometry(0.035, 8, 6), PALETTE.ink, { position: [0.18, 0.04, z] });
  }
  b.add(new SphereGeometry(0.04, 8, 6), '#E8A07A', { position: [0.21, -0.02, 0] });
  b.add(new TorusGeometry(0.06, 0.014, 5, 10, Math.PI), PALETTE.ink, {
    position: [0.19, -0.07, 0],
    rotation: [Math.PI, HALF_PI, 0],
  });
}

function hat(b: PartsBuilder, id: HatId): void {
  switch (id) {
    case 'topHat':
      b.add(new CylinderGeometry(0.3, 0.3, 0.03, 20), PALETTE.ink, { position: [0, 0.17, 0] });
      b.add(new CylinderGeometry(0.17, 0.19, 0.34, 18), PALETTE.ink, { position: [0, 0.35, 0] });
      b.add(new CylinderGeometry(0.195, 0.195, 0.06, 18), PALETTE.tomato, {
        position: [0, 0.22, 0],
      });
      break;
    case 'cap':
      b.add(new SphereGeometry(0.225, 18, 8, 0, Math.PI * 2, 0, HALF_PI), PALETTE.sky, {
        position: [0, 0.06, 0],
      });
      b.add(new CylinderGeometry(0.16, 0.16, 0.02, 16, 1, false, -HALF_PI, Math.PI), PALETTE.sky, {
        position: [0.16, 0.07, 0],
      });
      b.add(new SphereGeometry(0.035, 8, 6), PALETTE.white, { position: [0, 0.29, 0] });
      break;
    case 'crown':
      b.add(new CylinderGeometry(0.2, 0.18, 0.16, 16, 1, true), PALETTE.sun, {
        position: [0, 0.24, 0],
      });
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        b.add(new ConeGeometry(0.05, 0.14, 8), PALETTE.sun, {
          position: [0.19 * Math.cos(a), 0.38, 0.19 * Math.sin(a)],
        });
        b.add(
          new SphereGeometry(0.03, 8, 6),
          i % 2 === 0 ? PALETTE.tomato : PALETTE.sky,
          { position: [0.2 * Math.cos(a), 0.24, 0.2 * Math.sin(a)] },
          { glow: 1 },
        );
      }
      break;
    case 'none':
      break;
  }
}

/**
 * Conducteur penché à la fenêtre de la cabine, avec son chapeau (surprise, GDD §12) :
 * haut-de-forme, casquette ou couronne. `null` sans chapeau (pas de conducteur : la loco
 * reste telle qu'avant la surprise). Origine au centre de la tête ; géométries en cache.
 */
export function driverGeometry(id: HatId): BufferGeometry | null {
  if (id === 'none') return null;
  const cached = cache.get(id);
  if (cached) return cached;
  const b = new PartsBuilder();
  head(b);
  hat(b, id);
  const geometry = b.build();
  cache.set(id, geometry);
  return geometry;
}

export function disposeDriverGeometries(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}
