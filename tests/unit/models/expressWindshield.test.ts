import { describe, expect, it } from 'vitest';
import { EXPRESS_BODY, EXPRESS_NOSE, WINDSHIELD } from '../../../src/models/vehicles/express';

type Vec = readonly [number, number, number];

/** Le point est-il dans cet ellipsoïde ? */
const inEllipsoid = (p: Vec, e: { center: Vec; radii: Vec }): boolean =>
  ((p[0] - e.center[0]) / e.radii[0]) ** 2 +
    ((p[1] - e.center[1]) / e.radii[1]) ** 2 +
    ((p[2] - e.center[2]) / e.radii[2]) ** 2 <
  1;

const inBody = (p: Vec): boolean =>
  [0, 1, 2].every((k) => Math.abs(p[k]! - EXPRESS_BODY.center[k]!) < EXPRESS_BODY.size[k]! / 2);

/** Points répartis sur la surface de la verrière. */
function windshieldSurface(): Vec[] {
  const out: Vec[] = [];
  for (let i = 1; i < 24; i++) {
    for (let j = 0; j < 48; j++) {
      const polar = (i / 24) * Math.PI;
      const around = (j / 48) * Math.PI * 2;
      out.push([
        WINDSHIELD.center[0] + WINDSHIELD.radii[0] * Math.sin(polar) * Math.cos(around),
        WINDSHIELD.center[1] + WINDSHIELD.radii[1] * Math.cos(polar),
        WINDSHIELD.center[2] + WINDSHIELD.radii[2] * Math.sin(polar) * Math.sin(around),
      ]);
    }
  }
  return out;
}

describe('Train rapide : son pare-brise se voit (addendum 0.1.1, B2)', () => {
  const surface = windshieldSurface();
  const visible = surface.filter((p) => !inEllipsoid(p, EXPRESS_NOSE) && !inBody(p));

  it('une bonne part de la verrière dépasse du nez et de la caisse (elle n’y est pas noyée)', () => {
    expect(visible.length / surface.length).toBeGreaterThan(0.25);
  });

  it('ce qui dépasse est devant la caisse, sur le dessus du nez, bien au milieu', () => {
    const front = EXPRESS_BODY.center[0] + EXPRESS_BODY.size[0] / 2;
    const ahead = visible.filter((p) => p[0] > front);
    expect(ahead.length / visible.length).toBeGreaterThan(0.9);
    const zs = ahead.map((p) => p[2]);
    expect(Math.min(...zs)).toBeCloseTo(-Math.max(...zs), 6);
    // Une vraie vitre : au moins 0,8 m de large et 0,5 m de long, vue de dessus.
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.8);
    const xs = ahead.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.5);
    for (const p of ahead) expect(p[1]).toBeGreaterThan(EXPRESS_NOSE.center[1]);
  });

  it('elle ne dépasse ni du toit ni des flancs du nez', () => {
    const roof = EXPRESS_BODY.center[1] + EXPRESS_BODY.size[1] / 2;
    expect(WINDSHIELD.center[1] + WINDSHIELD.radii[1]).toBeLessThanOrEqual(roof + 1e-9);
    expect(WINDSHIELD.radii[2]).toBeLessThan(EXPRESS_NOSE.radii[2]);
    // Son avant se raccorde au nez (pas de vitre en l'air devant lui).
    const tip: Vec = [WINDSHIELD.center[0] + WINDSHIELD.radii[0], WINDSHIELD.center[1], 0];
    expect(inEllipsoid([tip[0], tip[1] - 0.05, 0], EXPRESS_NOSE)).toBe(true);
  });
});
