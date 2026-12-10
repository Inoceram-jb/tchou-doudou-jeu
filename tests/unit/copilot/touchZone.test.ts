import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CURSOR_HALF_PIXELS, touchPoints, underCursor } from '../../../src/copilot/touchZone';
import { WorldPicker, type Pickable } from '../../../src/copilot/WorldPicker';

/** Clic au centre d'un écran 1280 × 720. */
const CLICK = { x: 0, y: 0, pixelX: 2 / 1280, pixelY: 2 / 720 };

function pointsOf(click = CLICK): { x: number; y: number }[] {
  const flat = touchPoints(click, []);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < flat.length; i += 2)
    out.push({ x: flat[i] as number, y: flat[i + 1] as number });
  return out;
}

describe('Zone d’un clic (retour de recette M6 : toute la surface du curseur)', () => {
  it('commence par le point visé et couvre tout le curseur, jusqu’aux coins', () => {
    const points = pointsOf();
    expect(points[0]).toEqual({ x: 0, y: 0 });
    const hx = CURSOR_HALF_PIXELS * CLICK.pixelX;
    const hy = CURSOR_HALF_PIXELS * CLICK.pixelY;
    for (const corner of [
      [-hx, -hy],
      [hx, -hy],
      [-hx, hy],
      [hx, hy],
    ] as const) {
      expect(
        points.some((p) => Math.abs(p.x - corner[0]) < 1e-9 && Math.abs(p.y - corner[1]) < 1e-9),
      ).toBe(true);
    }
  });

  it('assez serré pour ne rater aucun objet de 15 px à l’écran sous le curseur', () => {
    const points = pointsOf();
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
    for (let dx = -CURSOR_HALF_PIXELS; dx <= 0; dx += 1) {
      for (let dy = -CURSOR_HALF_PIXELS; dy <= 0; dy += 1) {
        const hit = points.some((p) => {
          const px = p.x / CLICK.pixelX;
          const py = p.y / CLICK.pixelY;
          const inX = (px >= dx && px <= dx + 15) || near(px, dx) || near(px, dx + 15);
          const inY = (py >= dy && py <= dy + 15) || near(py, dy) || near(py, dy + 15);
          return inX && inY;
        });
        expect(hit, `carré de 15 px en (${dx}, ${dy})`).toBe(true);
      }
    }
  });

  it('un animal, si petit soit-il, est sous le curseur dès qu’il en touche un bord', () => {
    const px = CLICK.pixelX;
    const py = CLICK.pixelY;
    expect(underCursor(CLICK, 14 * px, -14 * py, 0, 0)).toBe(true);
    expect(underCursor(CLICK, 16 * px, 0, 0, 0)).toBe(false);
    expect(underCursor(CLICK, 16 * px, 0, 2 * px, 0)).toBe(true);
    expect(underCursor(CLICK, 0, 18 * py, 0, 2 * py)).toBe(false);
  });

  it('tourne autour du clic, en proportion de la taille de l’écran', () => {
    const big = pointsOf({ x: 0.5, y: -0.25, pixelX: 2 / 2560, pixelY: 2 / 1440 });
    expect(big[0]).toEqual({ x: 0.5, y: -0.25 });
    for (const p of big) {
      expect(Math.abs(p.x - 0.5)).toBeLessThanOrEqual(CURSOR_HALF_PIXELS * (2 / 2560) + 1e-9);
      expect(Math.abs(p.y + 0.25)).toBeLessThanOrEqual(CURSOR_HALF_PIXELS * (2 / 1440) + 1e-9);
    }
  });
});

/** Caméra à 20 m de z = 0, regardant vers −z. */
function scene(): {
  camera: PerspectiveCamera;
  group: Group;
  picker: WorldPicker<string>;
  add(name: string, x: number, y: number, z: number, size?: number): void;
} {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  camera.position.set(0, 0, 20);
  camera.updateMatrixWorld();
  const group = new Group();
  const material = new MeshBasicMaterial();
  const layer: Pickable<string> = {
    objects: () => [group],
    resolve: (hit) => (hit.object.name === 'mur' ? null : hit.object.name),
  };
  const add = (name: string, x: number, y: number, z: number, size = 0.4): void => {
    const mesh = new Mesh(new BoxGeometry(size, size, size), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  group.updateMatrixWorld();
  return { camera, group, picker: new WorldPicker([layer]), add };
}

describe('WorldPicker.pickAll : tout ce qui est sous le curseur', () => {
  /** Écart en mètres d'un point à `pixels` px du centre, à la distance de la caméra (z = 0). */
  const metres = (pixels: number): number => (pixels / 360) * 20 * Math.tan((25 * Math.PI) / 180);

  it('un objet à côté du point visé est touché', () => {
    const s = scene();
    s.add('poule', metres(12), metres(-12), 0, metres(14));
    s.group.updateMatrixWorld(true);
    expect(s.picker.pick(s.camera, 0, 0)).toBeNull();
    expect(s.picker.pickAll(s.camera, touchPoints(CLICK, []), [])).toEqual(['poule']);
  });

  it('plusieurs objets sous le curseur : tous, une seule fois chacun', () => {
    const s = scene();
    s.add('poule', metres(10), 0, 0, metres(14));
    s.add('canard', -metres(10), 0, 0, metres(14));
    s.group.updateMatrixWorld(true);
    expect(s.picker.pickAll(s.camera, touchPoints(CLICK, []), []).sort()).toEqual([
      'canard',
      'poule',
    ]);
  });

  it('distance du premier obstacle sur le rayon (un animal caché reste caché)', () => {
    const s = scene();
    s.add('mur', 0, 0, 5, 2);
    s.group.updateMatrixWorld(true);
    expect(s.picker.firstHitDistance(s.camera, 0, 0)).toBeCloseTo(14, 3);
    expect(s.picker.firstHitDistance(s.camera, 0.9, 0.9)).toBe(Infinity);
  });

  it('ce qui est caché derrière un mur (qui arrête le rayon) n’est pas touché', () => {
    const s = scene();
    s.add('poule', 0, 0, -5, 0.5);
    s.add('mur', 0, 0, 0, 8);
    s.group.updateMatrixWorld(true);
    expect(s.picker.pickAll(s.camera, touchPoints(CLICK, []), [])).toEqual([]);
  });

  it('à côté de la zone : rien', () => {
    const s = scene();
    s.add('poule', metres(30), 0, 0);
    s.group.updateMatrixWorld(true);
    expect(s.picker.pickAll(s.camera, touchPoints(CLICK, []), [])).toEqual([]);
  });
});
