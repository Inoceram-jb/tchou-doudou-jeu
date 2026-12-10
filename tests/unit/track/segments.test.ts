import { describe, expect, it } from 'vitest';
import {
  arcSegment,
  lineSegment,
  newPose,
  type Pose2,
  type Segment,
} from '../../../src/track/segments';

const deg = (d: number): number => (d * Math.PI) / 180;
const pose = (x: number, z: number, heading: number): Pose2 => ({ x, z, heading });

function expectPose(actual: Pose2, expected: Pose2, digits = 9): void {
  expect(actual.x).toBeCloseTo(expected.x, digits);
  expect(actual.z).toBeCloseTo(expected.z, digits);
  expect(actual.heading).toBeCloseTo(expected.heading, digits);
}

/** Le point avance à vitesse unité dans la direction du cap (cos θ, −sin θ). */
function expectUnitSpeedAlongHeading(seg: Segment): void {
  const a = newPose();
  const b = newPose();
  const h = 1e-4;
  for (let i = 0; i < 20; i++) {
    const s = (seg.length - h) * (i / 19);
    seg.sample(s, a);
    seg.sample(s + h, b);
    const dx = (b.x - a.x) / h;
    const dz = (b.z - a.z) / h;
    expect(Math.hypot(dx, dz)).toBeCloseTo(1, 4);
    expect(dx).toBeCloseTo(Math.cos(a.heading), 3);
    expect(dz).toBeCloseTo(-Math.sin(a.heading), 3);
  }
}

describe('lineSegment', () => {
  const seg = lineSegment(pose(2, 3, deg(30)), 16);

  it('a la longueur demandée et part de son origine', () => {
    expect(seg.kind).toBe('line');
    expect(seg.length).toBe(16);
    expectPose(seg.sample(0, newPose()), pose(2, 3, deg(30)));
  });

  it('avance dans la direction du cap (θ = 0 ⇒ +X)', () => {
    const straight = lineSegment(pose(0, 0, 0), 8);
    expectPose(straight.sample(8, newPose()), pose(8, 0, 0));
    expectUnitSpeedAlongHeading(seg);
  });

  it('expose une fin identique au dernier échantillon', () => {
    expectPose(seg.end, seg.sample(seg.length, newPose()));
  });

  it("borne l'abscisse à [0, longueur]", () => {
    expectPose(seg.sample(-5, newPose()), seg.start);
    expectPose(seg.sample(99, newPose()), seg.end);
  });
});

describe('arcSegment', () => {
  it('un quart de tour à gauche (angle > 0) tourne vers −Z', () => {
    const seg = arcSegment(pose(0, 0, 0), 10, deg(90));
    expect(seg.kind).toBe('arc');
    expect(seg.length).toBeCloseTo((Math.PI / 2) * 10, 9);
    expectPose(seg.end, pose(10, -10, deg(90)));
  });

  it('un quart de tour à droite (angle < 0) tourne vers +Z', () => {
    const seg = arcSegment(pose(0, 0, 0), 10, deg(-90));
    expectPose(seg.end, pose(10, 10, deg(-90)));
  });

  it('reste sur le cercle et avance à vitesse unité le long du cap', () => {
    const seg = arcSegment(pose(5, -2, deg(20)), 30, deg(-45));
    expectUnitSpeedAlongHeading(seg);
    const mid = seg.sample(seg.length / 2, newPose());
    expect(mid.heading).toBeCloseTo(deg(20 - 22.5), 9);
  });

  it('expose une fin identique au dernier échantillon', () => {
    const seg = arcSegment(pose(1, 1, deg(-10)), 40, deg(22.5));
    expectPose(seg.end, seg.sample(seg.length, newPose()));
  });

  it('refuse un rayon ou un angle nul', () => {
    expect(() => arcSegment(pose(0, 0, 0), 0, deg(45))).toThrow();
    expect(() => arcSegment(pose(0, 0, 0), 30, 0)).toThrow();
  });
});
