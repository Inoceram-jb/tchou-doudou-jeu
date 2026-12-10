import { Group, MeshStandardMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { DolphinEvent } from '../../../src/life/events/DolphinEvent';
import { StageKit } from '../../../src/life/events/StageKit';
import type { EventType } from '../../../src/life/SpontaneousEvents';
import { TrackPath } from '../../../src/track/TrackPath';
import { lineSegment, type Segment } from '../../../src/track/segments';
import { newVehiclePose } from '../../../src/train/Consist';
import type { BiomeId } from '../../../src/world/biomeIds';
import { SEA_Y } from '../../../src/world/sea';

const STEP = 1 / 60;

/**
 * Une voie droite le long de +X (abscisse = x) : île, deux ponts de mer raboutés (60 à 156 m),
 * île, un pont (216 à 264 m), puis une longue île. La mer, profonde, est sous les ponts.
 */
function scene(
  bridgeAhead: { startS: number; length: number } | null,
  options: { dryValley?: boolean; biome?: () => BiomeId } = {},
) {
  const path = new TrackPath();
  let seg: Segment | null = null;
  const parts: [number, boolean][] = [
    [60, false],
    [48, true],
    [48, true],
    [60, false],
    [48, true],
    [800, false],
  ];
  let s = 0;
  parts.forEach(([length, bridge], index) => {
    seg = lineSegment(seg ? seg.end : { x: 0, z: 0, heading: 0 }, length, {
      piece: bridge ? 'SEA_BRIDGE' : 'S',
      index,
      startS: s,
      ...(bridge ? { feature: 'seaBridge' as const } : {}),
    });
    path.append(seg);
    s += length;
  });
  // Vallée sèche (bug 0.7 D1) : le second pont passe sur un fond aussi bas, mais sans eau.
  const low = (x: number): boolean => (x > 60 && x < 156) || (x > 216 && x < 264);
  const wet = (x: number): boolean => (options.dryValley ? x > 60 && x < 156 : low(x));
  const loco = newVehiclePose();
  const seen: EventType[] = [];
  const said: string[] = [];
  const cries: string[] = [];
  const kit = new StageKit(
    new Group(),
    new MeshStandardMaterial(),
    {
      origin: new FloatingOrigin(),
      path,
      camera: new PerspectiveCamera(),
      loco: () => loco,
      ground: (x) => (low(x) ? SEA_Y - 4 : 0),
      isWater: (x) => wet(x),
      crowd: new AgentCrowd(() => 0),
      crossingAhead: () => null,
      seaBridgeAhead: () => bridgeAhead,
      featureAt: () => false,
      biome: options.biome ?? (() => 'sea'),
    },
    {
      say: (key, priority) => said.push(`${key}:${priority ?? 'direct'}`),
      animal: (sound) => cries.push(sound),
      seen: (event) => seen.push(event),
      bells: () => undefined,
    },
  );
  const dolphins = new DolphinEvent(kit);
  /** Le train roule à `speed` m/s pendant `seconds`. */
  const run = (seconds: number, speed = 0): void => {
    kit.speed = speed;
    for (let t = 0; t < seconds; t += STEP) {
      loco.centerS += speed * STEP;
      dolphins.update(STEP, loco.centerS);
    }
  };
  return { dolphins, seen, said, cries, run, loco };
}

const BRIDGE = { startS: 60, length: 96 };

describe('Les dauphins en scène (retours de test, 0.4 D)', () => {
  it('sans pont de mer devant le train, pas de banc', () => {
    expect(scene(null).dolphins.start(1, 5)).toBe(false);
  });

  it('le banc arrive caché ; l’autocollant ne vient qu’à son premier saut', () => {
    const { dolphins, seen, run } = scene(BRIDGE);
    expect(dolphins.start(1, 5)).toBe(true);
    run(0.2);
    expect(dolphins.jumps).toBe(0);
    expect(seen).toEqual([]);
    run(2);
    expect(dolphins.jumps).toBeGreaterThan(0);
    expect(seen).toEqual(['dolphins']);
    run(5);
    expect(seen).toEqual(['dolphins']);
  });

  it('« Des dauphins ! » au premier saut seulement, en priorité basse (0.4 V)', () => {
    const { dolphins, said, run } = scene(BRIDGE);
    dolphins.start(1, 5);
    run(0.2);
    expect(said).toEqual([]);
    run(2);
    expect(dolphins.jumps).toBeGreaterThan(0);
    expect(said).toEqual(['dolphins:low']);
    dolphins.whistle();
    run(10, 12);
    expect(said).toEqual(['dolphins:low']);
  });

  it('il attend le train jusqu’à 90 s, puis s’en va', () => {
    const { dolphins, run } = scene(BRIDGE);
    dolphins.start(-1, 8);
    run(89);
    expect(dolphins.active).toBe(true);
    run(4);
    expect(dolphins.active).toBe(false);
  });

  it('la course dure 45 s à partir de l’arrivée du train, sans échouage ; il saute par-dessus le pont', () => {
    const { dolphins, run } = scene(BRIDGE);
    dolphins.start(1, 3);
    run(60);
    const count = dolphins.count;
    // Le train arrive (8 m/s) : le banc est rejoint vers 6 s, puis fait la course 45 s.
    run(6 + 2, 8);
    expect(dolphins.leaps).toBe(count);
    run(40, 8);
    expect(dolphins.active).toBe(true);
    run(5, 8);
    expect(dolphins.active).toBe(false);
    expect(dolphins.aground).toBe(0);
  });
});

describe('Les dauphins restent dans la mer (bugs de 0.7 D1)', () => {
  /** Le train arrive à 8 m/s et fait la course jusqu'au bout. */
  const race = (s: ReturnType<typeof scene>): void => {
    s.dolphins.start(1, 3);
    s.run(10);
    s.run(60, 8);
  };

  it('au-dessus d’une vallée sèche aussi basse que la mer, aucun dauphin ne nage ni ne saute', () => {
    const s = scene(BRIDGE, { dryValley: true });
    race(s);
    expect(s.dolphins.aground).toBe(0);
  });

  it('le banc s’en va quand la loco quitte la mer', () => {
    const s = scene(BRIDGE, { biome: () => (s.loco.centerS > 120 ? 'mountain' : 'sea') });
    s.dolphins.start(1, 3);
    s.run(10);
    s.run(15.2, 8);
    expect(s.loco.centerS).toBeGreaterThan(120);
    expect(s.dolphins.active).toBe(true);
    s.run(1 + 5, 8);
    expect(s.dolphins.active).toBe(false);
  });

  it('au sifflet, le banc ne répond que si le train l’a rejoint (il est en vue)', () => {
    const s = scene(BRIDGE);
    s.dolphins.start(1, 3);
    s.run(3);
    expect(s.dolphins.jumps).toBeGreaterThan(0);
    s.cries.length = 0;
    expect(s.dolphins.whistle()).toBe(false);
    expect(s.cries).toEqual([]);
    // Le train le rejoint ; le banc répond dès qu'il n'est plus en train de sauter par-dessus le
    // pont.
    let answered = false;
    for (let t = 0; t < 20 && !answered; t += 0.5) {
      s.run(0.5, 8);
      answered = s.dolphins.whistle();
    }
    expect(answered).toBe(true);
    expect(s.cries).toContain('dolphin');
  });
});
