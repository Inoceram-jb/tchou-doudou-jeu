import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { CURVE_ANGLES, MIN_RADIUS, STRAIGHT_LENGTHS } from '../../../src/track/PieceCatalog';
import { newPose, type Segment } from '../../../src/track/segments';
import {
  MAX_DRIFT,
  MAX_OFFSET_FROM_DRIFT,
  TrackGenerator,
} from '../../../src/track/TrackGenerator';

const generate = (seed: number, count: number): Segment[] => {
  const gen = new TrackGenerator(createRng(seed));
  return Array.from({ length: count }, () => gen.next());
};

const describeSeg = (s: Segment): string =>
  `${s.piece}|${s.length.toFixed(9)}|${s.end.x.toFixed(6)}|${s.end.z.toFixed(6)}|${s.end.heading.toFixed(9)}`;

/** Polyligne échantillonnée tous les ≤ 4 m (écart à l'arc < 7 cm pour R ≥ 25 m). */
function polyline(segments: readonly Segment[]): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [];
  const p = newPose();
  for (const seg of segments) {
    const n = Math.max(1, Math.ceil(seg.length / 4));
    for (let i = pts.length === 0 ? 0 : 1; i <= n; i++) {
      seg.sample((seg.length * i) / n, p);
      pts.push({ x: p.x, z: p.z });
    }
  }
  return pts;
}

function segmentsIntersect(
  a: { x: number; z: number },
  b: { x: number; z: number },
  c: { x: number; z: number },
  d: { x: number; z: number },
): boolean {
  const cross = (o: typeof a, p: typeof a, q: typeof a): number =>
    (p.x - o.x) * (q.z - o.z) - (p.z - o.z) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Compte les croisements entre arêtes non consécutives (grille spatiale de 20 m). */
function countCrossings(pts: readonly { x: number; z: number }[]): number {
  const CELL = 20;
  const grid = new Map<string, number[]>();
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const x0 = Math.floor(Math.min(a.x, b.x) / CELL);
    const x1 = Math.floor(Math.max(a.x, b.x) / CELL);
    const z0 = Math.floor(Math.min(a.z, b.z) / CELL);
    const z1 = Math.floor(Math.max(a.z, b.z) / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = `${cx},${cz}`;
        const cell = grid.get(key);
        if (cell) cell.push(i);
        else grid.set(key, [i]);
      }
    }
  }
  let crossings = 0;
  for (const edges of grid.values()) {
    for (let m = 0; m < edges.length; m++) {
      for (let n = m + 1; n < edges.length; n++) {
        const i = edges[m]!;
        const j = edges[n]!;
        if (Math.abs(i - j) <= 1) continue;
        if (segmentsIntersect(pts[i]!, pts[i + 1]!, pts[j]!, pts[j + 1]!)) crossings++;
      }
    }
  }
  return crossings;
}

describe('TrackGenerator — voie infinie déterministe', () => {
  it('même seed ⇒ même voie (pièce par pièce)', () => {
    expect(generate(1234, 500).map(describeSeg)).toEqual(generate(1234, 500).map(describeSeg));
  });

  it('seeds différentes ⇒ voies différentes', () => {
    expect(generate(1, 50).map(describeSeg)).not.toEqual(generate(2, 50).map(describeSeg));
  });

  it('les pièces sont raccordées sans saut de position ni de cap', () => {
    const segs = generate(77, 2000);
    for (let i = 1; i < segs.length; i++) {
      const prev = segs[i - 1]!.end;
      const cur = segs[i]!.start;
      expect(Math.abs(cur.x - prev.x)).toBeLessThan(1e-9);
      expect(Math.abs(cur.z - prev.z)).toBeLessThan(1e-9);
      expect(Math.abs(cur.heading - prev.heading)).toBeLessThan(1e-12);
    }
  });

  it('numérote les pièces dans l’ordre', () => {
    expect(generate(5, 10).map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('n’utilise que les pièces du catalogue circuit en bois (GDD §5.2)', () => {
    for (const seg of generate(99, 3000)) {
      if (seg.kind === 'line') {
        expect(STRAIGHT_LENGTHS).toContain(seg.length);
      } else {
        expect(seg.radius).toBeGreaterThanOrEqual(MIN_RADIUS);
        expect(CURVE_ANGLES.map((a) => a.toFixed(12))).toContain(Math.abs(seg.angle).toFixed(12));
      }
    }
  });

  it('produit de la variété : droites, virages à gauche et à droite', () => {
    const segs = generate(42, 1000);
    expect(segs.some((s) => s.kind === 'line')).toBe(true);
    expect(segs.some((s) => s.kind === 'arc' && s.angle > 0)).toBe(true);
    expect(segs.some((s) => s.kind === 'arc' && s.angle < 0)).toBe(true);
    const maxHeading = Math.max(...segs.map((s) => Math.abs(s.end.heading)));
    expect(maxHeading).toBeGreaterThan((30 * Math.PI) / 180);
  });

  it('le cap reste dans ±70° de la dérive, elle-même bornée à ±15° de l’axe', () => {
    const gen = new TrackGenerator(createRng(8));
    for (let i = 0; i < 5000; i++) {
      const seg = gen.next();
      expect(Math.abs(gen.drift)).toBeLessThanOrEqual(MAX_DRIFT + 1e-12);
      expect(Math.abs(seg.end.heading - gen.drift)).toBeLessThanOrEqual(
        MAX_OFFSET_FROM_DRIFT + 1e-12,
      );
    }
  });

  it('contrôle du test : le détecteur de croisements voit bien une boucle', () => {
    const loop = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 5, z: -5 },
    ];
    expect(countCrossings(loop)).toBe(1);
  });

  it('la voie ne se recroise jamais : 10 000 segments × 100 seeds (GDD §13 M1)', () => {
    let totalCrossings = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const segs = generate(seed * 7919, 10_000);
      // Garantie structurelle : le cap reste < 90° de l'axe +X, donc x croît strictement.
      for (const s of segs) expect(Math.abs(s.end.heading)).toBeLessThan(Math.PI / 2);
      totalCrossings += countCrossings(polyline(segs));
    }
    expect(totalCrossings).toBe(0);
  }, 60_000);
});
