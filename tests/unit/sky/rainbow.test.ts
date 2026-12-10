import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RAINBOW, rainbowArch, rainbowOpacity } from '../../../src/sky/rainbow';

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

/** Points de l'arche dans le monde : ses pieds, ses flancs à 45°, son sommet. */
function archPoints(a: ReturnType<typeof rainbowArch>): Vector3[] {
  // Axe X local de l'arche après rotation de `rotationY` : (cos θ, 0, −sin θ).
  const lx = Math.cos(a.rotationY);
  const lz = -Math.sin(a.rotationY);
  return [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI].map(
    (t) =>
      new Vector3(
        a.x + lx * Math.cos(t) * a.radius,
        a.y + Math.sin(t) * a.radius,
        a.z + lz * Math.cos(t) * a.radius,
      ),
  );
}

describe('Arc-en-ciel du copilote (GDD §11) : une arche par-dessus la voie, devant le train', () => {
  it('enjambe la voie : pieds de part et d’autre, sommet bien au-dessus du train', () => {
    for (const heading of [0, 0.6, -1.1]) {
      const a = rainbowArch({ x: 50, z: -20, heading }, 3);
      const [footA, , top, , footB] = archPoints(a);
      // Les deux pieds, à égale distance de part et d'autre de l'axe de la voie.
      for (const foot of [footA!, footB!]) {
        expect(Math.hypot(foot.x - 50, foot.z + 20)).toBeCloseTo(RAINBOW.radius, 5);
      }
      // Perpendiculaire à la voie : le vecteur pied → pied est orthogonal à la direction.
      const dir = { x: Math.cos(heading), z: -Math.sin(heading) };
      expect((footB!.x - footA!.x) * dir.x + (footB!.z - footA!.z) * dir.z).toBeCloseTo(0, 5);
      // Le train et la caméra de poursuite (8,5 m) passent dessous.
      expect(top!.y - 3).toBeGreaterThan(12);
    }
  });

  const views = {
    // Poursuite : 14 m derrière la loco (en 0), 8,5 m de haut, regard 14 m devant.
    poursuite: camera(55, 16 / 9, [-14, 8.5, 0], [14, 0.8, 0]),
    'poursuite 4/3': camera(55, 4 / 3, [-14, 8.5, 0], [14, 0.8, 0]),
    cabine: camera(68, 16 / 9, [0, 3, 0], [30, 1.5, 0]),
  };
  for (const [name, cam] of Object.entries(views)) {
    it(`entièrement dans l’image à l’apparition (${name})`, () => {
      const a = rainbowArch({ x: RAINBOW.ahead, z: 0, heading: 0 }, 0);
      for (const p of archPoints(a)) {
        const n = p.clone().project(cam);
        expect(n.z, name).toBeLessThan(1);
        expect(Math.abs(n.x), name).toBeLessThan(1);
        expect(Math.abs(n.y), name).toBeLessThan(1);
      }
    });
  }
});

describe('rainbowOpacity : apparaît et s’efface en douceur', () => {
  it('fondus d’entrée et de sortie, plein au milieu', () => {
    expect(rainbowOpacity(0)).toBe(0);
    expect(rainbowOpacity(RAINBOW.fadeIn / 2)).toBeGreaterThan(0);
    expect(rainbowOpacity(RAINBOW.life / 2)).toBe(RAINBOW.opacity);
    expect(rainbowOpacity(RAINBOW.life - RAINBOW.fadeOut / 2)).toBeLessThan(RAINBOW.opacity);
    expect(rainbowOpacity(RAINBOW.life)).toBe(0);
  });
});
