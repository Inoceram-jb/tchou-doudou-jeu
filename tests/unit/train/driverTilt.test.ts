import { MeshStandardMaterial, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { driverGeometry } from '../../../src/models/hats';
import { createWheelGeometry } from '../../../src/models/vehicles/parts';
import { createLocomotive } from '../../../src/models/vehicles';
import { HATS } from '../../../src/save/schema';
import { LOCO_IDS } from '../../../src/train/catalog';
import { TrainView } from '../../../src/train/TrainView';

const view = (id: (typeof LOCO_IDS)[number]) =>
  new TrainView(
    [createLocomotive(id)],
    [],
    createWheelGeometry(),
    new MeshStandardMaterial(),
    new FloatingOrigin(),
  );

/** Le conducteur : l'enfant du corps de la loco qui porte la géométrie tête + chapeau. */
function driverOf(v: TrainView, hat: (typeof HATS)[number]): Mesh | undefined {
  const geometry = driverGeometry(hat);
  let found: Mesh | undefined;
  v.group.traverse((o) => {
    if ((o as Mesh).geometry === geometry) found = o as Mesh;
  });
  return found;
}

describe('Chauffeur à chapeau (V3) : la tête penche vers la fenêtre', () => {
  for (const id of LOCO_IDS) {
    it(`${id} : tête et chapeau penchés d'environ 20° vers l'extérieur de la cabine`, () => {
      const v = view(id);
      for (const hat of HATS.filter((h) => h !== 'none')) {
        v.setHat(hat);
        const driver = driverOf(v, hat)!;
        expect(driver, hat).toBeDefined();
        // Le haut de la tête (et le chapeau) dans le repère de la loco.
        const up = new Vector3(0, 1, 0).applyQuaternion(driver.quaternion);
        const tilt = (Math.acos(up.y) * 180) / Math.PI;
        expect(tilt).toBeGreaterThan(15);
        expect(tilt).toBeLessThan(25);
        // La fenêtre est du côté du conducteur : la tête penche du même côté que lui.
        expect(Math.sign(up.z)).toBe(Math.sign(driver.position.z));
        expect(Math.abs(up.x)).toBeLessThan(1e-9);
      }
    });
  }
});
