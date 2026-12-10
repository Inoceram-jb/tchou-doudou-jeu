import { BoxGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHED_HALF_WIDTH, SHED_LENGTH } from './engineShedSize';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

export { SHED_LENGTH };
const HALF_WIDTH = SHED_HALF_WIDTH;
const WALL_HEIGHT = 4.2;
const ROOF_RISE = 1.7;

const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 1, r);

/**
 * Remise du petit train (GDD §10.3) : un abri en bois à cheval sur la voie, ouvert aux deux
 * bouts (la loco s'arrête le nez dehors, on voit son visage), toit rouge à deux pans,
 * lanternes et enseignes à la lune au-dessus des deux portes. Repère : entrée au centre de la
 * voie (x = 0), l'abri s'étend vers +X (sens de marche), y = 0 au-dessus de la voie.
 */
export function createEngineShed(): BufferGeometry {
  const b = new PartsBuilder();
  const L = SHED_LENGTH;
  const wood = PALETTE.woodLight;
  // Murs latéraux en planches, avec un soubassement plus foncé.
  for (const z of [-HALF_WIDTH - 0.15, HALF_WIDTH + 0.15]) {
    b.add(box(L, WALL_HEIGHT, 0.3), wood, { position: [L / 2, WALL_HEIGHT / 2 - 0.2, z] });
    b.add(box(L + 0.1, 0.7, 0.36), PALETTE.woodDark, { position: [L / 2, 0.15, z] });
    // Fenêtres éclairées (lueur la nuit).
    for (const x of [L * 0.3, L * 0.7]) {
      b.add(box(1.4, 1.0, 0.36, 0.05), PALETTE.window, { position: [x, 2.5, z] }, { glow: 1 });
    }
  }
  // Encadrement des deux portes.
  for (const x of [0, L]) {
    for (const z of [-HALF_WIDTH, HALF_WIDTH]) {
      b.add(box(0.5, WALL_HEIGHT + 0.1, 0.5), PALETTE.tomato, {
        position: [x, WALL_HEIGHT / 2 - 0.15, z],
      });
    }
    b.add(box(0.5, 0.5, 2 * HALF_WIDTH + 0.5), PALETTE.tomato, {
      position: [x, WALL_HEIGHT - 0.05, 0],
    });
  }
  // Toit à deux pans (rouge), qui déborde.
  const pitch = Math.atan2(ROOF_RISE, HALF_WIDTH + 0.6);
  const slope = Math.hypot(ROOF_RISE, HALF_WIDTH + 0.6) + 0.3;
  for (const side of [-1, 1]) {
    b.add(box(L + 1.0, 0.22, slope, 0.06), PALETTE.tomato, {
      position: [L / 2, WALL_HEIGHT + ROOF_RISE / 2 - 0.05, (side * (HALF_WIDTH + 0.6)) / 2],
      rotation: [side * pitch, 0, 0],
    });
  }
  // Pignons triangulaires (fronton et fond) : une planche pleine sous le toit.
  for (const x of [0.05, L - 0.05]) {
    for (let k = 0; k < 4; k++) {
      const h = ROOF_RISE * (1 - k / 4);
      b.add(new BoxGeometry(0.22, ROOF_RISE / 4, 2 * (HALF_WIDTH + 0.4) * (h / ROOF_RISE)), wood, {
        position: [x, WALL_HEIGHT + (k + 0.5) * (ROOF_RISE / 4) - 0.1, 0],
      });
    }
  }
  // Enseigne ronde à la lune (croissant) au-dessus de chaque porte, et deux lanternes.
  for (const [x, out] of [
    [0, -1],
    [L, 1],
  ] as const) {
    b.add(new CylinderGeometry(0.75, 0.75, 0.12, 24), '#2E3A6B', {
      position: [x + out * 0.2, WALL_HEIGHT + 0.75, 0],
      rotation: [0, 0, Math.PI / 2],
    });
    b.add(
      new SphereGeometry(0.42, 16, 12),
      PALETTE.sun,
      { position: [x + out * 0.3, WALL_HEIGHT + 0.75, 0.1 * out], scale: [0.2, 1, 1] },
      { glow: 1 },
    );
    b.add(new SphereGeometry(0.4, 16, 12), '#2E3A6B', {
      position: [x + out * 0.34, WALL_HEIGHT + 0.85, -0.12 * out],
      scale: [0.2, 1, 1],
    });
    for (const z of [-HALF_WIDTH - 0.55, HALF_WIDTH + 0.55]) {
      b.add(new CylinderGeometry(0.05, 0.05, 0.5, 8), PALETTE.ink, {
        position: [x + out * 0.2, 3.3, z],
      });
      b.add(
        box(0.36, 0.46, 0.36, 0.08),
        PALETTE.sun,
        { position: [x + out * 0.2, 3.0, z] },
        { glow: 1 },
      );
    }
  }
  return b.build();
}
