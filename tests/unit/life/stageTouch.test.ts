// @vitest-environment jsdom
import { MeshStandardMaterial, PerspectiveCamera, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { BOING } from '../../../src/copilot/touchFx';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { EventStage } from '../../../src/life/EventStage';
import { TrackPath } from '../../../src/track/TrackPath';
import { lineSegment } from '../../../src/track/segments';
import { newVehiclePose } from '../../../src/train/Consist';

/** Une longue voie droite, un terrain plat, les événements en scène. */
function stage(): EventStage {
  const path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 2000, { piece: 'S', index: 0, startS: 0 }));
  const loco = newVehiclePose();
  const camera = new PerspectiveCamera();
  camera.position.set(0, 8, 10);
  camera.updateMatrixWorld();
  return new EventStage(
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
      say: () => undefined,
      animal: () => undefined,
      seen: () => undefined,
      bells: () => undefined,
    },
  );
}

/** Une pièce de la montgolfière, comme le lancer de rayon la rencontre. */
const deepest = (o: Object3D): Object3D => (o.children[0] ? deepest(o.children[0]) : o);

describe('Le copilote touche ce qui passe (0.4.1 B2)', () => {
  it('rien à toucher sans événement', () => {
    const s = stage();
    expect(s.touchables()).toHaveLength(0);
  });

  it('la montgolfière fait boing, puis reprend exactement sa taille', () => {
    const s = stage();
    expect(s.start({ type: 'balloon', side: 1, color: 0 })).toBe(true);
    const [balloon] = s.touchables();
    expect(balloon).toBeDefined();
    const base = balloon!.scale.clone();
    expect(s.touch(deepest(balloon!), undefined)).toEqual({ kind: 'object' });
    s.update(0.1, 0, 0, 0);
    expect(balloon!.scale.y).not.toBeCloseTo(base.y, 3);
    s.update(BOING.seconds, 0, 0, 0);
    expect(balloon!.scale.toArray()).toEqual(base.toArray());
  });

  it('l’avion (et sa banderole) dit son chiffre (recette 0.8) ; la vache sur la voie meugle', () => {
    const s = stage();
    s.start({ type: 'plane', side: 1, number: 3 });
    s.start({ type: 'cowOnTrack' });
    const results = s.touchables().map((o) => s.touch(deepest(o), undefined));
    expect(results).toContainEqual({ kind: 'line', line: 'n3' });
    expect(results).toContainEqual({ kind: 'animal', sound: 'moo' });
  });

  it('l’avion touché fait boing et redit son chiffre à chaque toucher', () => {
    const s = stage();
    s.start({ type: 'plane', side: -1, number: 7 });
    const [plane] = s.touchables();
    const base = plane!.scale.clone();
    expect(s.touch(plane!, undefined)).toEqual({ kind: 'line', line: 'n7' });
    s.update(0.1, 0, 0, 0);
    expect(plane!.scale.y).not.toBeCloseTo(base.y, 3);
    expect(s.touch(deepest(plane!), undefined)).toEqual({ kind: 'line', line: 'n7' });
  });

  it('l’hélice de l’avion tourne pendant la traversée ; touchée, elle dit le chiffre (0.9 D2)', () => {
    const s = stage();
    s.start({ type: 'plane', side: 1, number: 4 });
    const [plane] = s.touchables();
    const propeller = plane!.getObjectByName('propeller');
    expect(propeller).toBeDefined();
    const angles = [0.05, 0.05, 0.05].map(() => {
      s.update(0.05, 0, 0, 0);
      return propeller!.rotation.x;
    });
    expect(new Set(angles).size).toBe(3);
    expect(propeller!.rotation.y).toBe(0);
    expect(propeller!.rotation.z).toBe(0);
    expect(s.touch(propeller!, undefined)).toEqual({ kind: 'line', line: 'n4' });
  });

  it('l’étoile filante ne se touche pas (trop rapide)', () => {
    const s = stage();
    s.start({ type: 'shootingStar', side: 1 });
    expect(s.touchables()).toHaveLength(0);
  });
});
