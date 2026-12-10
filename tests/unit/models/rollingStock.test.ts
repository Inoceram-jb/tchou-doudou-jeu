import { describe, expect, it } from 'vitest';
import { BASE_COLORS, PALETTE } from '../../../src/models/palette';
import {
  createLocomotive,
  createWagon,
  LOCO_LOOK,
  type VehicleModel,
} from '../../../src/models/vehicles';
import { GROOVE_OFFSET } from '../../../src/track/trackMesh';
import { LOCKED_BY, LOCO_IDS, WAGON_KINDS } from '../../../src/train/catalog';

const extent = (m: VehicleModel) => {
  const box = m.geometry.boundingBox!;
  return { x: box.max.x - box.min.x, y: box.max.y - box.min.y, z: box.max.z - box.min.z };
};
const triangles = (m: VehicleModel) => m.geometry.getAttribute('position').count / 3;

/** Les sommets portent-ils la couleur demandée (au moins une partie peinte) ? */
function hasColor(m: VehicleModel, hex: string): boolean {
  const c = m.geometry.getAttribute('color');
  const target = hex
    .slice(1)
    .match(/../g)!
    .map((h) => parseInt(h, 16) / 255);
  for (let i = 0; i < c.count; i++) {
    // Couleurs stockées en linéaire : comparaison large sur l'ordre des canaux.
    const [r, g, b] = [c.getX(i), c.getY(i), c.getZ(i)];
    const lin = target.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    if (
      Math.abs(r - lin[0]!) < 0.01 &&
      Math.abs(g - lin[1]!) < 0.01 &&
      Math.abs(b - lin[2]!) < 0.01
    )
      return true;
  }
  return false;
}

function checkVehicle(m: VehicleModel): void {
  expect(m.geometry.getAttribute('color')).toBeDefined();
  expect(extent(m).x).toBeGreaterThan(m.length - 0.2);
  expect(extent(m).x).toBeLessThan(m.length + 0.6);
  // Gabarit : passe dans le tunnel (2,6 m de demi-largeur, 3,6 m de haut).
  expect(extent(m).z).toBeLessThan(2.2);
  expect(m.geometry.boundingBox!.max.y).toBeLessThan(3.4);
  // Roues dans les rainures, essieux dans la longueur du véhicule.
  for (const w of m.wheels) {
    expect(Math.abs(w.z)).toBeCloseTo(GROOVE_OFFSET, 5);
    expect(Math.abs(w.x)).toBeLessThan(m.length / 2);
  }
  // Budget (GDD §16) : un véhicule reste léger, même avec 8 wagons.
  expect(triangles(m)).toBeLessThan(9000);
}

describe('Les 5 locomotives (GDD §8.1)', () => {
  it.each(LOCO_IDS)('%s : modèle jouet complet, couleur principale du GDD', (id) => {
    const m = createLocomotive(id);
    checkVehicle(m);
    expect(m.wheels.length).toBeGreaterThanOrEqual(4);
    expect(hasColor(m, PALETTE[LOCO_LOOK[id].color])).toBe(true);
  });

  it('les locos à vapeur fument (vapeur, montagne), pas les autres', () => {
    expect(createLocomotive('steam').chimneyTop).toBeDefined();
    expect(createLocomotive('mountain').chimneyTop).toBeDefined();
    for (const id of ['diesel', 'express', 'tram'] as const) {
      expect(createLocomotive(id).chimneyTop).toBeUndefined();
    }
  });

  it('chaque loco a une silhouette différente', () => {
    const sizes = LOCO_IDS.map((id) => {
      const e = extent(createLocomotive(id));
      return `${e.x.toFixed(1)}×${e.y.toFixed(1)}`;
    });
    expect(new Set(sizes).size).toBe(LOCO_IDS.length);
  });
});

describe('Les 8 wagons, chacun dans les 6 couleurs (GDD §8.2)', () => {
  // « Chaque wagon (hors surprises) existe dans les 6 couleurs de base. »
  const base = WAGON_KINDS.filter((k) => LOCKED_BY[k] === undefined);

  it.each(base)('%s : 4 roues, peint dans chaque couleur de base', (kind) => {
    for (const color of BASE_COLORS) {
      const m = createWagon(kind, color);
      checkVehicle(m);
      expect(m.wheels).toHaveLength(4);
      expect(hasColor(m, PALETTE[color])).toBe(true);
    }
  });

  it('le wagon arc-en-ciel (surprise) : 4 roues, des rayures des deux côtés', () => {
    const m = createWagon('rainbow', 'sky');
    checkVehicle(m);
    expect(m.wheels).toHaveLength(4);
    expect(m.stripePanels).toHaveLength(2);
  });

  it('le wagon-lettres réserve un panneau pour la lettre, des deux côtés', () => {
    const m = createWagon('letters', 'sky');
    expect(m.letterPanels).toHaveLength(2);
    expect(createWagon('logs', 'sky').letterPanels).toBeUndefined();
  });
});
