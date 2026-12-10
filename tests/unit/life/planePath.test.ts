import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLANE_PATH, planePosition } from '../../../src/life/planePath';

/** Caméra posée en `eye`, regardant `target` (repère de rendu). */
function camera(
  fov: number,
  aspect: number,
  eye: [number, number, number],
  target: [number, number, number],
): PerspectiveCamera {
  const cam = new PerspectiveCamera(fov, aspect, 0.1, 350);
  cam.position.set(...eye);
  cam.lookAt(...target);
  cam.updateMatrixWorld();
  return cam;
}

const flat = (): number => 0;
/** Une montagne à 25 m de haut partout autour. */
const mountain = (): number => 25;

const VIEWS = {
  // Poursuite : 14 m derrière, 8,5 m de haut, regard 14 m devant (GDD §7).
  poursuite: camera(55, 16 / 9, [-14, 8.5, 0], [14, 0.8, 0]),
  'poursuite en courbe': camera(55, 16 / 9, [0, 8.5, 0], [20, 0.8, -20]),
  'poursuite en recul': camera(55, 16 / 9, [14, 8.5, 3], [-14, 0.8, 3]),
  'poursuite 4/3': camera(55, 4 / 3, [-14, 8.5, 0], [14, 0.8, 0]),
  // Latérales (addendum 0.2 CAM1, CAM2) : 20 m de côté, 8,6 m de haut.
  'latérale droite': camera(48, 16 / 9, [0, 8.6, 20], [0, 1.2, 0]),
  'latérale gauche': camera(48, 16 / 9, [0, 8.6, -20], [0, 1.2, 0]),
  cabine: camera(68, 16 / 9, [0, 3, 0], [30, 1.5, 0]),
  ciel: camera(50, 16 / 9, [-12, 45, 0], [8, 0, 0]),
};

function ndc(cam: PerspectiveCamera, p: Vector3): Vector3 {
  return p.clone().project(cam);
}

describe('Avion à banderole : toujours dans le champ quand le chiffre est dit (recette M4)', () => {
  for (const [name, cam] of Object.entries(VIEWS)) {
    for (const side of [1, -1] as const) {
      it(`${name}, ${side > 0 ? 'de droite à gauche' : 'de gauche à droite'}`, () => {
        const p = new Vector3();
        // Le chiffre se dit entre ces deux instants : l'avion est bien à l'écran, en haut.
        for (const u of [PLANE_PATH.sayFrom, 0.5, PLANE_PATH.sayUntil]) {
          planePosition(cam, u, side, flat, p);
          const s = ndc(cam, p);
          expect(Math.abs(s.x), `x à u=${u}`).toBeLessThan(0.8);
          expect(s.y, `y à u=${u}`).toBeGreaterThan(-0.2);
          expect(s.y, `y à u=${u}`).toBeLessThan(0.9);
          expect(s.z).toBeLessThan(1);
          // Jamais au-dessus du train : il passe devant, loin.
          const ahead = Math.hypot(p.x - cam.position.x, p.z - cam.position.z);
          expect(ahead).toBeGreaterThan(30);
          expect(p.y).toBeGreaterThanOrEqual(PLANE_PATH.clearance - 1e-6);
        }
        // Il entre et sort par les côtés de l'image, dans le sens annoncé.
        planePosition(cam, 0, side, flat, p);
        const enter = ndc(cam, p).x;
        planePosition(cam, 1, side, flat, p);
        const exit = ndc(cam, p).x;
        expect(Math.abs(enter)).toBeGreaterThan(1);
        expect(Math.abs(exit)).toBeGreaterThan(1);
        expect(Math.sign(enter)).toBe(side);
        expect(Math.sign(exit)).toBe(-side);
      });
    }
  }

  it('en montagne, il vole au-dessus du relief', () => {
    const p = new Vector3();
    for (let u = 0; u <= 1; u += 0.1) {
      planePosition(VIEWS.poursuite, u, 1, mountain, p);
      expect(p.y).toBeGreaterThanOrEqual(25 + PLANE_PATH.clearance - 1e-6);
    }
  });
});
