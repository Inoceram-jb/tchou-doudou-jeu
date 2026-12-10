import { beforeEach, describe, expect, it } from 'vitest';
import { CHASE, ChaseCamera } from '../../../src/camera/ChaseCamera';
import { lineSegment } from '../../../src/track/segments';
import { TrackPath } from '../../../src/track/TrackPath';

const STEP = 1 / 60;
let path: TrackPath;
let cam: ChaseCamera;

beforeEach(() => {
  path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 400));
  cam = new ChaseCamera();
});

describe('ChaseCamera — poursuite (GDD §7)', () => {
  it('se place d’emblée derrière et au-dessus de la loco, regard vers l’avant', () => {
    cam.update(STEP, path, 100, 83, false);
    expect(cam.position.x).toBeCloseTo(100 - CHASE.back, 6);
    expect(cam.position.y).toBeCloseTo(CHASE.height, 6);
    expect(cam.target.x).toBeCloseTo(100 + CHASE.lookAhead, 6);
  });

  it('suit avec un léger retard (amorti), sans saut', () => {
    cam.update(STEP, path, 100, 83, false);
    cam.update(STEP, path, 110, 93, false);
    const moved = cam.position.x - (100 - CHASE.back);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(2);
    for (let i = 0; i < 180; i++) cam.update(STEP, path, 110, 93, false);
    expect(cam.position.x).toBeCloseTo(110 - CHASE.back, 2);
  });

  it('en marche arrière, passe en douceur à l’autre bout du convoi', () => {
    cam.update(STEP, path, 100, 83, false);
    cam.update(STEP, path, 100, 83, true);
    expect(cam.position.x).toBeLessThan(90);
    for (let i = 0; i < 240; i++) cam.update(STEP, path, 100, 83, true);
    expect(cam.position.x).toBeCloseTo(83 + CHASE.back, 1);
    expect(cam.target.x).toBeCloseTo(83 - CHASE.lookAhead, 1);
  });

  it('reset() replace la caméra sans amorti', () => {
    cam.update(STEP, path, 100, 83, false);
    cam.reset();
    cam.update(STEP, path, 300, 283, false);
    expect(cam.position.x).toBeCloseTo(300 - CHASE.back, 6);
  });
});
