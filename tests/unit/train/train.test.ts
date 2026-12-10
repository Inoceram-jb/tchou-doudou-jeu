import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { newPose } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { Consist, newVehiclePose, type VehiclePose } from '../../../src/train/Consist';
import { Train } from '../../../src/train/Train';

const STEP = 1 / 60;
const SPECS = [
  { length: 4.4, bogieInset: 0.8 },
  { length: 3.8, bogieInset: 0.7 },
  { length: 3.8, bogieInset: 0.7 },
  { length: 3.8, bogieInset: 0.7 },
];
const GAP = 0.6;

function makePath(seed = 21, count = 400): TrackPath {
  const gen = new TrackGenerator(createRng(seed));
  const path = new TrackPath();
  for (let i = 0; i < count; i++) path.append(gen.next());
  return path;
}

const end = (p: VehiclePose, side: 1 | -1, length: number) => ({
  x: p.x + side * (length / 2) * Math.cos(p.heading),
  z: p.z - side * (length / 2) * Math.sin(p.heading),
});

/** Distance entre l'arrière du véhicule i et l'avant du véhicule i+1 (l'attelage). */
function couplingGaps(poses: VehiclePose[]): number[] {
  const gaps: number[] = [];
  for (let i = 0; i + 1 < poses.length; i++) {
    const rear = end(poses[i]!, -1, SPECS[i]!.length);
    const front = end(poses[i + 1]!, 1, SPECS[i + 1]!.length);
    gaps.push(Math.hypot(rear.x - front.x, rear.z - front.z));
  }
  return gaps;
}

describe('Consist — attelage par décalage d’abscisse (GDD §8.2)', () => {
  const consist = new Consist(SPECS, GAP);

  it('longueur totale = véhicules + attelages', () => {
    expect(consist.totalLength).toBeCloseTo(4.4 + 3 * 3.8 + 3 * GAP, 9);
  });

  it('chaque véhicule reste aligné sur la voie, attelage constant, même en courbe', () => {
    const path = makePath();
    const poses = SPECS.map(newVehiclePose);
    const p = newPose();
    for (let s = consist.totalLength; s < path.endS; s += 0.7) {
      consist.computePoses(path, s, poses);
      for (const gap of couplingGaps(poses)) {
        expect(gap).toBeGreaterThan(GAP - 0.15);
        expect(gap).toBeLessThan(GAP + 0.15);
      }
      for (const pose of poses) {
        path.sample(pose.centerS, p);
        expect(Math.abs(pose.heading - p.heading)).toBeLessThan(0.05);
        expect(Math.hypot(pose.x - p.x, pose.z - p.z)).toBeLessThan(0.1);
      }
    }
  });

  it('la pose ne dépend que de l’abscisse : identique à l’aller et au retour', () => {
    const path = makePath();
    const a = SPECS.map(newVehiclePose);
    const b = SPECS.map(newVehiclePose);
    consist.computePoses(path, 120, a);
    consist.computePoses(path, 180, b);
    consist.computePoses(path, 120, b);
    expect(b).toEqual(a);
  });
});

describe('Train — avance, recule, heurtoir (GDD §5.5)', () => {
  function makeTrain(onBufferStop = vi.fn()) {
    const path = makePath();
    const consist = new Consist(SPECS, GAP);
    const train = new Train(path, consist, consist.totalLength + 40, { onBufferStop });
    return { train, path, consist, onBufferStop };
  }

  const pressAt = (train: Train, action: 'ACCELERATE' | 'BRAKE', ms: number) =>
    train.speedController.handle(action, 'press', ms);

  it('avance à la vitesse du cran', () => {
    const { train } = makeTrain();
    const s0 = train.frontS;
    pressAt(train, 'ACCELERATE', 0);
    pressAt(train, 'ACCELERATE', 300);
    for (let i = 0; i < 600; i++) train.update(STEP);
    // ≈ 8 m/s pendant 10 s, moins la mise en vitesse.
    expect(train.frontS - s0).toBeGreaterThan(75);
    expect(train.frontS - s0).toBeLessThan(80);
  });

  it('en marche arrière, s’arrête en douceur contre le heurtoir au bout de l’historique', () => {
    const { train, path, consist, onBufferStop } = makeTrain();
    pressAt(train, 'BRAKE', 0);
    let previousSpeed = 0;
    let maxJump = 0;
    for (let i = 0; i < 60 * 30; i++) {
      train.update(STEP);
      maxJump = Math.max(maxJump, Math.abs(train.speedController.speed - previousSpeed));
      previousSpeed = train.speedController.speed;
      expect(train.frontS).toBeGreaterThanOrEqual(path.startS + consist.totalLength - 1e-9);
    }
    expect(train.tailS).toBeCloseTo(path.startS, 1);
    expect(onBufferStop).toHaveBeenCalledTimes(1);
    expect(maxJump).toBeLessThan(0.5);
    expect(train.speedController.notch).toBe(0);
  });

  it('après le heurtoir, un appui sur A repart en avant', () => {
    const { train } = makeTrain();
    pressAt(train, 'BRAKE', 0);
    for (let i = 0; i < 60 * 30; i++) train.update(STEP);
    const s = train.frontS;
    pressAt(train, 'ACCELERATE', 100_000);
    for (let i = 0; i < 120; i++) train.update(STEP);
    expect(train.frontS).toBeGreaterThan(s + 1);
  });

  it('posé dans sa remise (rechargé verrouillé) : à l’arrêt, à la place voulue, sur la voie', () => {
    const { train, path } = makeTrain();
    pressAt(train, 'ACCELERATE', 0);
    for (let i = 0; i < 60; i++) train.update(STEP);
    train.placeAt(120);
    expect(train.frontS).toBe(120);
    expect(train.previousFrontS).toBe(120);
    expect(train.speedController.speed).toBe(0);
    train.placeAt(path.endS + 50);
    expect(train.frontS).toBe(path.endS);
  });

  it('garde la position précédente pour interpoler le rendu', () => {
    const { train } = makeTrain();
    pressAt(train, 'ACCELERATE', 0);
    for (let i = 0; i < 60; i++) train.update(STEP);
    expect(train.frontS - train.previousFrontS).toBeCloseTo(train.speedController.speed * STEP, 9);
    expect(train.interpolatedFrontS(0.5)).toBeCloseTo((train.frontS + train.previousFrontS) / 2, 9);
  });
});
