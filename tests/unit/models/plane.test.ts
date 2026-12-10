import type { Box3, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import {
  createPlaneGeometry,
  createPropellerGeometry,
  PROPELLER_PIVOT,
} from '../../../src/models/meshes/plane';

const box = (g: BufferGeometry): Box3 => {
  g.computeBoundingBox();
  return g.boundingBox as Box3;
};
const triangles = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

describe('L’avion à hélice (0.9 D2 : Meshy T2.5 retouché)', () => {
  const body = createPlaneGeometry();
  const propeller = createPropellerGeometry();

  it('corps et hélice au matériau du jeu, dans le budget de triangles', () => {
    for (const g of [body, propeller]) {
      expect(g.getAttribute('color')).toBeDefined();
      expect(g.getAttribute('glow')).toBeDefined();
    }
    expect(triangles(body) + triangles(propeller)).toBeLessThanOrEqual(1050);
  });

  it('l’hélice tourne sur l’axe de l’avion, au bout du nez (+X)', () => {
    // Origine de l'avion sur l'axe de l'hélice : elle tourne autour de son propre X.
    expect(PROPELLER_PIVOT[1]).toBe(0);
    expect(PROPELLER_PIVOT[2]).toBe(0);
    const p = box(propeller);
    expect(Math.abs((p.min.y + p.max.y) / 2)).toBeLessThan(0.05);
    expect(Math.abs((p.min.z + p.max.z) / 2)).toBeLessThan(0.05);
    // Deux pales : bien plus hautes et larges que le cône est long.
    expect(p.max.y - p.min.y).toBeGreaterThan(1);
    expect(p.max.z - p.min.z).toBeGreaterThan(1);
    expect(p.max.x - p.min.x).toBeLessThan(0.7);
    const b = box(body);
    expect(PROPELLER_PIVOT[0]).toBeGreaterThan(b.max.x - 0.2);
  });

  it('4 m du cône à la queue ; roues sous l’axe ; queue devant la banderole', () => {
    const b = box(body);
    const nose = PROPELLER_PIVOT[0] + box(propeller).max.x;
    expect(nose - b.min.x).toBeCloseTo(4, 1);
    expect(b.min.y).toBeLessThan(-1);
    // La toile de la banderole commence à x = −2,7 (`PlaneEvent`) : rien de l'avion n'y entre.
    expect(b.min.x).toBeGreaterThan(-2.6);
  });
});
