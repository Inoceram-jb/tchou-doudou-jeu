import type { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { lineSegment, newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import {
  TRACK_HALF_WIDTH,
  TRACK_TOP_Y,
  createTrackGeometry,
  fillTrackGeometry,
  ringCount,
} from '../../../src/track/trackMesh';

function batch(count = 6, seed = 12): Segment[] {
  const gen = new TrackGenerator(createRng(seed));
  return Array.from({ length: count }, () => gen.next());
}

describe('Maillage de la voie en bois', () => {
  it('une droite = 2 anneaux de profil ; une courbe est échantillonnée tous les ≤ 1,5 m', () => {
    expect(ringCount([lineSegment(newPose(), 16)])).toBe(2);
    const segs = batch();
    expect(ringCount(segs)).toBeGreaterThan(segs.length);
  });

  it('refuse un lot qui dépasse la capacité préallouée', () => {
    const g = createTrackGeometry(3);
    expect(() => fillTrackGeometry(g, batch(), 0, 0, 0)).toThrow();
  });

  it('tous les sommets utilisés restent sur la planche, autour du chemin', () => {
    const segs = batch();
    const anchor = segs[0]!.start;
    const g = createTrackGeometry(400);
    fillTrackGeometry(g, segs, anchor.x, anchor.z, 0);
    const pos = g.getAttribute('position') as BufferAttribute;
    const used = ringCount(segs) * 30;
    // Échantillons denses du chemin, en coordonnées locales.
    const samples: { x: number; z: number }[] = [];
    const p = newPose();
    for (const seg of segs) {
      for (let s = 0; s <= seg.length; s += 0.25) {
        seg.sample(s, p);
        samples.push({ x: p.x - anchor.x, z: p.z - anchor.z });
      }
    }
    const lowest = Math.min(...segs.flatMap((s) => [s.y0, s.y1]));
    const highest = Math.max(...segs.flatMap((s) => [s.y0, s.y1]));
    for (let i = 0; i < used; i++) {
      const y = pos.getY(i);
      expect(y).toBeGreaterThanOrEqual(lowest - 1e-6);
      expect(y).toBeLessThanOrEqual(highest + TRACK_TOP_Y + 1e-6);
      const d = Math.min(...samples.map((q) => Math.hypot(q.x - pos.getX(i), q.z - pos.getZ(i))));
      expect(d).toBeLessThan(TRACK_HALF_WIDTH + 0.05);
    }
  });

  it('les faces du dessus regardent vers le haut (bon sens d’enroulement)', () => {
    const segs = batch();
    const g = createTrackGeometry(400);
    fillTrackGeometry(g, segs, segs[0]!.start.x, segs[0]!.start.z, 0);
    const pos = g.getAttribute('position') as BufferAttribute;
    const nor = g.getAttribute('normal') as BufferAttribute;
    const idx = g.getIndex()!;
    let checked = 0;
    for (let t = 0; t < g.drawRange.count; t += 3) {
      const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (nor.getY(a) < 0.99) continue;
      const ux = pos.getX(b) - pos.getX(a);
      const uz = pos.getZ(b) - pos.getZ(a);
      const vx = pos.getX(c) - pos.getX(a);
      const vz = pos.getZ(c) - pos.getZ(a);
      // Composante y du produit vectoriel (b − a) × (c − a).
      expect(uz * vx - ux * vz).toBeGreaterThan(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('normales unitaires et sphère englobante limitée aux sommets utilisés', () => {
    const segs = batch();
    const g = createTrackGeometry(400);
    fillTrackGeometry(g, segs, segs[0]!.start.x, segs[0]!.start.z, 0);
    const nor = g.getAttribute('normal') as BufferAttribute;
    for (let i = 0; i < ringCount(segs) * 30; i++) {
      expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i))).toBeCloseTo(1, 6);
    }
    const length = segs.reduce((sum, s) => sum + s.length, 0);
    expect(g.boundingSphere!.radius).toBeLessThan(length / 2 + 2);
  });
});

describe('Voie et lueur de nuit', () => {
  it('la voie porte une lueur nulle (le matériau partagé lit `glow` partout)', async () => {
    const { createTrackGeometry } = await import('../../../src/track/trackMesh');
    const glow = createTrackGeometry(4).getAttribute('glow');
    expect(glow).toBeDefined();
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
  });
});

describe('Couleurs de la voie', () => {
  /** Couleurs des sommets d'un anneau (30 sommets, deux par arête du profil). */
  const ringColors = (g: ReturnType<typeof createTrackGeometry>, ring: number): string[] => {
    const c = g.getAttribute('color') as BufferAttribute;
    return Array.from({ length: 30 }, (_, i) => {
      const k = ring * 30 + i;
      return [c.getX(k), c.getY(k), c.getZ(k)].map((v) => v.toFixed(3)).join(',');
    });
  };

  it('le profil est symétrique : mêmes couleurs à gauche et à droite', () => {
    const g = createTrackGeometry(4);
    fillTrackGeometry(g, [lineSegment(newPose(), 16)], 0, 0, 0);
    const colors = ringColors(g, 0);
    // Arête e à gauche ↔ arête 14 − e à droite.
    for (let e = 0; e < 15; e++) expect(colors[e * 2], `arête ${e}`).toBe(colors[(14 - e) * 2]);
  });

  it('voie arc-en-ciel (surprise) : rainures et bords changent de couleur le long de la voie', () => {
    const plain = createTrackGeometry(400);
    const rainbow = createTrackGeometry(400);
    const segs = batch();
    fillTrackGeometry(plain, segs, 0, 0, 0);
    fillTrackGeometry(rainbow, segs, 0, 0, 0, true);
    // Fond de la rainure gauche (arête 5) : couleurs différentes d'un anneau à l'autre.
    const grooves = new Set(
      Array.from({ length: ringCount(segs) }, (_, r) => ringColors(rainbow, r)[10]),
    );
    expect(grooves.size).toBeGreaterThan(3);
    // Le dessus de la planche reste en bois clair.
    expect(ringColors(rainbow, 0)[14]).toBe(ringColors(plain, 0)[14]);
    // Sans l'option, les rainures restent en bois.
    const woodGrooves = new Set(
      Array.from({ length: ringCount(segs) }, (_, r) => ringColors(plain, r)[10]),
    );
    expect(woodGrooves.size).toBe(1);
  });
});
