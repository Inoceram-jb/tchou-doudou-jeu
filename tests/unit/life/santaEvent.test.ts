// @vitest-environment jsdom
import { Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { EventStage } from '../../../src/life/EventStage';
import { SANTA } from '../../../src/life/santa';
import { MOON_DIR, SKY_BODY_DISTANCE } from '../../../src/sky/SkyView';
import { TrackPath } from '../../../src/track/TrackPath';
import { lineSegment } from '../../../src/track/segments';
import { newVehiclePose } from '../../../src/train/Consist';
import type { LineKey } from '../../../src/voice/voiceLines';

const STEP = 1 / 60;
const FLIGHT = { type: 'santa' } as const;
/** Plus long que n'importe quelle traversée. */
const LONG = SANTA.crossing * 2;

/**
 * Les événements en scène, la caméra tournée un peu à droite de la Lune (elle est à gauche dans
 * l'image, comme en vue de poursuite), ou à l'opposé.
 */
function stage(lookAtMoon = true) {
  const path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 2000, { piece: 'S', index: 0, startS: 0 }));
  const loco = newVehiclePose();
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 400);
  camera.position.set(0, 8, 10);
  const look = MOON_DIR.clone().applyAxisAngle(new Vector3(0, 1, 0), -0.4);
  camera.lookAt(look.multiplyScalar(lookAtMoon ? 100 : -100).add(camera.position));
  camera.updateMatrixWorld();
  const said: LineKey[] = [];
  const seen: string[] = [];
  let bells = 0;
  const s = new EventStage(
    new MeshStandardMaterial(),
    {
      origin: new FloatingOrigin(),
      path,
      camera,
      loco: () => loco,
      ground: () => 0,
      isWater: () => false,
      crowd: new AgentCrowd(() => 0),
      crossingAhead: () => null,
      seaBridgeAhead: () => null,
      featureAt: () => false,
      biome: () => 'countryside',
    },
    {
      say: (key) => said.push(key),
      animal: () => undefined,
      seen: (e) => seen.push(e),
      bells: () => bells++,
    },
  );
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += STEP) s.update(STEP, 0, 0, 0);
  };
  return { s, camera, said, seen, bells: () => bells, run };
}

describe('Le Père Noël en scène (addendum 0.8.1, B)', () => {
  it('il attend que la Lune soit à l’écran pour partir', () => {
    expect(stage(false).s.start(FLIGHT)).toBe(false);
    expect(stage(true).s.start(FLIGHT)).toBe(true);
  });

  it('les grelots au départ, puis « Ho ! Ho ! Ho ! Joyeux Noël ! » une fois, sans autocollant', () => {
    const { s, said, seen, bells, run } = stage();
    s.start(FLIGHT);
    expect(bells()).toBe(1);
    expect(said).toEqual([]);
    run(SANTA.helloAt + 0.1);
    expect(said).toEqual(['santaMerryChristmas']);
    run(LONG);
    expect(said).toEqual(['santaMerryChristmas']);
    expect(seen).toEqual([]);
  });

  it('il entre par le bord opposé à la Lune, passe juste devant elle, puis sort de l’image', () => {
    const { s, camera, run } = stage();
    const moon = MOON_DIR.clone().multiplyScalar(SKY_BODY_DISTANCE).add(camera.position);
    const moonX = moon.clone().project(camera).x;
    expect(moonX).toBeLessThan(0);
    s.start(FLIGHT);
    const santa = s.touchables()[0] as Mesh;
    const screen = (): Vector3 => santa.position.clone().project(camera);
    // Tout l'attelage (sa boîte, coins projetés) : plus petit et plus grand x à l'écran.
    const span = (): [number, number] => {
      santa.updateMatrixWorld();
      const box = santa.geometry.boundingBox!;
      const xs: number[] = [];
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z])
            xs.push(new Vector3(x, y, z).applyMatrix4(santa.matrixWorld).project(camera).x);
      return [Math.min(...xs), Math.max(...xs)];
    };
    expect(span()[0]).toBeGreaterThan(1);
    let closest = Infinity;
    let lastX = Infinity;
    let lastSpan = span();
    while (s.touchables().length > 0) {
      expect(santa.position.distanceTo(camera.position)).toBeLessThan(SKY_BODY_DISTANCE);
      const at = screen();
      expect(at.x).toBeLessThan(lastX);
      lastX = at.x;
      lastSpan = span();
      const m = moon.clone().project(camera);
      closest = Math.min(closest, Math.hypot(at.x - m.x, at.y - m.y));
      run(STEP);
    }
    expect(closest).toBeLessThan(0.02);
    expect(lastSpan[1]).toBeLessThan(-1);
  });

  it('un seul à la fois ; parti, il peut revenir', () => {
    const { s, run } = stage();
    s.start(FLIGHT);
    expect(s.start(FLIGHT)).toBe(false);
    run(LONG);
    expect(s.touchables()).toHaveLength(0);
    expect(s.start(FLIGHT)).toBe(true);
  });

  it('une silhouette : un seul maillage, une seule draw call', () => {
    const { s } = stage();
    s.start(FLIGHT);
    const [santa] = s.touchables();
    expect(santa).toBeInstanceOf(Mesh);
    expect(santa!.children).toHaveLength(0);
    expect(s.group.children).toContain(santa);
  });

  it('on siffle : il répond « Ho ! Ho ! Ho ! », juste après le sifflet', () => {
    const { s, said, run } = stage();
    expect(s.whistle()).toBe(false);
    s.start(FLIGHT);
    run(SANTA.helloAt + 0.1);
    said.length = 0;
    expect(s.whistle()).toBe(true);
    expect(said).toEqual([]);
    run(SANTA.answerAfter + 0.05);
    expect(said).toEqual(['santaHoHoHo']);
  });

  it('touché au doigt, il fait boing et répond « Ho ! Ho ! Ho ! » à chaque toucher', () => {
    const { s, run } = stage();
    s.start(FLIGHT);
    run(2);
    const [santa] = s.touchables();
    const base = santa!.scale.clone();
    expect(s.touch(santa!, undefined)).toEqual({ kind: 'line', line: 'santaHoHoHo' });
    run(0.1);
    expect(santa!.scale.y).not.toBeCloseTo(base.y, 3);
    expect(s.touch(santa!, undefined)).toEqual({ kind: 'line', line: 'santaHoHoHo' });
  });

  it('il vole loin, devant le ciel : la caméra le voit de profil', () => {
    const { s, camera, run } = stage();
    s.start(FLIGHT);
    run(SANTA.crossing / 2);
    const santa = s.touchables()[0]!;
    // Son avant (+X du modèle) est à peu près perpendiculaire à la ligne de visée.
    const forward = new Vector3(1, 0, 0).applyQuaternion(santa.quaternion);
    const sight = santa.position.clone().sub(camera.position).normalize();
    expect(Math.abs(forward.dot(sight))).toBeLessThan(0.1);
  });
});
