import { describe, expect, it } from 'vitest';
import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import { arcSegment, lineSegment, type Segment } from '../../../src/track/segments';
import type { FeatureKind } from '../../../src/world/biomes';
import { FRONTIER_MARGIN } from '../../../src/world/chunks';
import {
  COURSE_REACH,
  courseDistance,
  coursesFor,
  pointOnCourse,
  RIVER_END_DISTANCE,
  type Course,
} from '../../../src/world/featureCourses';
import { TrackIndex } from '../../../src/world/TrackIndex';

const deg = (d: number) => (d * Math.PI) / 180;

/** Voie droite de 3 pièces dont celle du milieu est la pièce spéciale. */
function trackWith(feature: FeatureKind, heading = 0) {
  const index = new TrackIndex();
  const before = lineSegment({ x: 0, z: 0, heading }, 16, { piece: 'S', index: 0 });
  const seg = lineSegment(before.end, FEATURE_LENGTH[feature], {
    piece: feature.toUpperCase(),
    index: 1,
    startS: 16,
    feature,
  });
  const after = lineSegment(seg.end, 16, { piece: 'S', index: 2, startS: 16 + seg.length });
  for (const s of [before, seg, after]) index.add(s);
  return { index, seg };
}

/** Points de la polyligne, élargis de la demi-largeur totale (fond + berges). */
function extentMinX(c: Course): number {
  let min = Infinity;
  for (let i = 0; i < c.xs.length; i++) min = Math.min(min, c.xs[i]! - c.halfWidth - c.bank);
  return min;
}

/** Longueur du tracé de chaque côté de la voie (distance du bout au centre de la pièce). */
function reach(c: Course, seg: Segment): [number, number] {
  const p = seg.sample(seg.length / 2, { x: 0, z: 0, heading: 0 });
  const n = c.xs.length;
  return [
    Math.hypot(c.xs[0]! - p.x, c.zs[0]! - p.z),
    Math.hypot(c.xs[n - 1]! - p.x, c.zs[n - 1]! - p.z),
  ];
}

describe('Tracés des pièces spéciales (route, rivière, vallée) prolongés loin de la voie', () => {
  it('pont → rivière, viaduc → vallée (avec rivière au fond), passage à niveau → route, tunnel → rien', () => {
    const kinds = (f: FeatureKind) => {
      const { index, seg } = trackWith(f);
      return coursesFor(seg, index).map((c) => c.kind);
    };
    expect(kinds('bridge')).toEqual(['river']);
    expect(kinds('viaduct')).toEqual(['valley', 'river']);
    expect(kinds('crossing')).toEqual(['road']);
    expect(kinds('tunnel')).toEqual([]);
  });

  it('s’étendent loin des deux côtés quand rien ne gêne', () => {
    for (const f of ['bridge', 'crossing', 'viaduct'] as const) {
      const { index, seg } = trackWith(f);
      for (const c of coursesFor(seg, index)) {
        const [a, b] = reach(c, seg);
        expect(Math.min(a, b)).toBeGreaterThan(COURSE_REACH[c.kind] * 0.8);
      }
    }
  });

  it('ne reviennent jamais sur les chunks déjà construits (derrière la frontière)', () => {
    for (let h = -70; h <= 70; h += 10) {
      for (const f of ['bridge', 'crossing', 'viaduct'] as const) {
        const { index, seg } = trackWith(f, deg(h));
        for (const c of coursesFor(seg, index)) {
          expect(extentMinX(c)).toBeGreaterThan(seg.start.x - FRONTIER_MARGIN);
        }
      }
    }
  });

  it('s’arrêtent avant une autre portion de voie (pas de route ni de rivière sur les rails)', () => {
    const { index, seg } = trackWith('crossing');
    // Une autre voie parallèle, 40 m sur le côté (+z).
    index.add(lineSegment({ x: -50, z: 40, heading: 0 }, 150, { piece: 'S', index: 9 }));
    const [road] = coursesFor(seg, index);
    for (let i = 0; i < road!.xs.length; i++) {
      expect(road!.zs[i]!).toBeLessThan(40 - 6);
    }
    // De l'autre côté, rien ne gêne : la route continue.
    expect(Math.min(...Array.from(road!.zs))).toBeLessThan(-COURSE_REACH.road * 0.8);
  });

  it('point du tracé à une distance de la voie, d’un côté (+) ou de l’autre (−)', () => {
    const { index, seg } = trackWith('crossing');
    const [road] = coursesFor(seg, index);
    const mid = seg.sample(seg.length / 2, { x: 0, z: 0, heading: 0 });
    const at = (along: number) => pointOnCourse(road!, along);
    expect(Math.hypot(at(0).x - mid.x, at(0).z - mid.z)).toBeLessThan(1e-6);
    for (const along of [5, -5, 9.5, -9.5]) {
      const p = at(along);
      expect(Math.hypot(p.x - mid.x, p.z - mid.z)).toBeCloseTo(Math.abs(along), 1);
    }
    expect(Math.sign(at(5).z - mid.z)).toBe(-Math.sign(at(-5).z - mid.z));
  });

  it('distance au tracé : nulle sur l’axe, croissante sur le côté', () => {
    const { index, seg } = trackWith('bridge');
    const [river] = coursesFor(seg, index);
    const x = river!.xs[3]!;
    const z = river!.zs[3]!;
    expect(courseDistance(river!, x, z)).toBeLessThan(0.01);
    expect(courseDistance(river!, x + 5, z)).toBeGreaterThan(3);
  });

  it('contournent les virages voisins au lieu de s’arrêter net (retour de recette)', () => {
    for (const f of ['bridge', 'crossing', 'viaduct'] as const) {
      for (const turn of [1, -1]) {
        for (const before of [0, 1, -1]) {
          const index = new TrackIndex();
          const a = deg(45) * (before || 1);
          const s0 = before
            ? arcSegment({ x: 0, z: 0, heading: -a }, 30, a, { piece: 'C', index: 0 })
            : lineSegment({ x: 0, z: 0, heading: 0 }, 16, { piece: 'S', index: 0 });
          const seg = lineSegment(s0.end, FEATURE_LENGTH[f], {
            piece: f.toUpperCase(),
            index: 1,
            feature: f,
          });
          const s2 = arcSegment(seg.end, 30, turn * deg(45), { piece: 'C', index: 2 });
          const s3 = arcSegment(s2.end, 30, turn * deg(30), { piece: 'C', index: 3 });
          for (const s of [s0, seg, s2, s3]) index.add(s);
          for (const c of coursesFor(seg, index)) {
            const label = `${f} virage ${turn} avant ${before} ${c.kind}`;
            const [l, r] = reach(c, seg);
            expect(Math.min(l, r), label).toBeGreaterThan(COURSE_REACH[c.kind] * 0.6);
            // Jamais sur les rails.
            for (let i = 0; i < c.xs.length; i++) {
              expect(index.nearest(c.xs[i]!, c.zs[i]!, c.halfWidth + 1, seg), label).toBeNull();
            }
            expect(extentMinX(c), label).toBeGreaterThan(seg.start.x - FRONTIER_MARGIN);
          }
        }
      }
    }
  });

  it('sur de vraies voies (virages, aiguillages), les tracés vont loin des deux côtés', async () => {
    const { createRng } = await import('../../../src/core/Rng');
    const { TrackGenerator } = await import('../../../src/track/TrackGenerator');
    const { TrackPath } = await import('../../../src/track/TrackPath');
    const { TrackStreamer } = await import('../../../src/track/TrackStreamer');
    const reaches: number[] = [];
    for (const seed of [5, 6, 7, 8]) {
      for (const biome of ['countryside', 'city', 'mountain', 'forest'] as const) {
        const path = new TrackPath();
        const index = new TrackIndex();
        const found: Segment[] = [];
        const streamer = new TrackStreamer(path, {
          generator: new TrackGenerator(createRng(seed).fork('track'), { biome }),
          junctions: { rng: createRng(seed).fork('junctions') },
          listener: {
            onBatchAdded: (b) => {
              for (const s of b) index.add(s);
              found.push(...b.filter((s) => s.feature));
            },
            onJunctionCreated: (j) => {
              for (const s of [...j.branches.left.segments, ...j.branches.right.segments]) {
                index.add(s);
              }
            },
          },
        });
        let front = 30;
        while (front < 2500) {
          front = Math.min(front + 7, path.endS);
          streamer.update(front, front - 20);
          const j = streamer.pendingJunction;
          if (j && front >= j.s - 5) streamer.resolve(j.id % 2 ? 'left' : 'right');
          while (found.length) {
            const seg = found.shift()!;
            for (const c of coursesFor(seg, index)) {
              const [l, r] = reach(c, seg);
              reaches.push(Math.min(l, r) / COURSE_REACH[c.kind]);
              for (let i = 0; i < c.xs.length; i++) {
                expect(index.nearest(c.xs[i]!, c.zs[i]!, c.halfWidth + 1, seg)).toBeNull();
              }
              expect(extentMinX(c)).toBeGreaterThan(seg.start.x - FRONTIER_MARGIN);
            }
          }
        }
      }
    }
    reaches.sort((a, b) => a - b);
    // Au moins 90 % des tracés font plus de la moitié de leur longueur des deux côtés.
    expect(reaches[Math.floor(reaches.length * 0.1)]!).toBeGreaterThan(0.5);
  });
});

describe('Une rivière ne s’arrête jamais net en vue de la voie (addendum 0.1.1, B3)', () => {
  /** Les rivières (ponts et fonds de vallée) de vraies voies, avec la voie connue à leur pose. */
  async function rivers(count: number) {
    const { createRng } = await import('../../../src/core/Rng');
    const { TrackGenerator } = await import('../../../src/track/TrackGenerator');
    const { TrackPath } = await import('../../../src/track/TrackPath');
    const { TrackStreamer } = await import('../../../src/track/TrackStreamer');
    const out: { river: Course; index: TrackIndex; seg: Segment; label: string }[] = [];
    for (let seed = 1; out.length < count; seed++) {
      for (const biome of ['countryside', 'forest', 'mountain'] as const) {
        const path = new TrackPath();
        const index = new TrackIndex();
        const found: Segment[] = [];
        const streamer = new TrackStreamer(path, {
          generator: new TrackGenerator(createRng(seed).fork('track'), { biome }),
          junctions: { rng: createRng(seed).fork('junctions') },
          listener: {
            onBatchAdded: (b) => {
              for (const s of b) index.add(s);
              found.push(...b.filter((s) => s.feature === 'bridge' || s.feature === 'viaduct'));
            },
            onJunctionCreated: (j) => {
              for (const s of [...j.branches.left.segments, ...j.branches.right.segments]) {
                index.add(s);
              }
            },
          },
        });
        for (let front = 30; front < 2500 && out.length < count;) {
          front = Math.min(front + 7, path.endS);
          streamer.update(front, front - 20);
          const j = streamer.pendingJunction;
          if (j && front >= j.s - 5) streamer.resolve(j.id % 2 ? 'left' : 'right');
          while (found.length && out.length < count) {
            const seg = found.shift()!;
            for (const c of coursesFor(seg, index)) {
              if (c.kind === 'river') {
                out.push({ river: c, index, seg, label: `seed ${seed} ${biome} ${seg.feature}` });
              }
            }
          }
        }
      }
    }
    return out;
  }

  it('1 000 rivières : chaque bout est à 160 m de la voie au moins, ou dans un lac', async () => {
    const list = await rivers(1000);
    expect(list.length).toBe(1000);
    let far = 0;
    let lakes = 0;
    let valleyHeads = 0;
    for (const { river: c, index, seg, label } of list) {
      const n = c.xs.length;
      // Le tracé reste une seule ligne continue, d'un bout à l'autre (pas de 3 m).
      for (let i = 1; i < n; i++) {
        expect(Math.hypot(c.xs[i]! - c.xs[i - 1]!, c.zs[i]! - c.zs[i - 1]!), label).toBeLessThan(
          3.01,
        );
      }
      for (const [end, lake] of [
        [0, c.lakes[0]],
        [n - 1, c.lakes[1]],
      ] as const) {
        const isFar = index.nearest(c.xs[end]!, c.zs[end]!, RIVER_END_DISTANCE - 0.01) === null;
        if (isFar) far++;
        if (lake > 0) lakes++;
        if (isFar || lake > 0) continue;
        // Seule exception : le filet d'eau d'un viaduc qui naît à la tête de sa vallée, au pied
        // du talus (la vallée n'a pas la place d'aller plus loin de ce côté).
        expect(seg.feature, `${label} bout ${end}`).toBe('viaduct');
        valleyHeads++;
      }
      // Un lac est un vrai lac : large, fermé en pointe, jamais sur les rails ni sur les chunks
      // déjà construits derrière la frontière.
      const widest = Math.max(...Array.from(c.widths));
      if (c.lakes[0] || c.lakes[1]) expect(widest, label).toBeGreaterThan(1.4 * c.halfWidth);
      if (c.lakes[0]) expect(c.widths[0]!, label).toBeLessThan(1);
      if (c.lakes[1]) expect(c.widths[n - 1]!, label).toBeLessThan(1);
      for (let i = 0; i < n; i++) {
        const w = c.widths[i]!;
        expect(index.nearest(c.xs[i]!, c.zs[i]!, w + 1, seg), `${label} point ${i}`).toBeNull();
        expect(c.xs[i]! - w - c.bank, label).toBeGreaterThan(seg.start.x - FRONTIER_MARGIN);
      }
    }
    // Presque tous les bouts finissent dans un lac ; la moitié va en plus se perdre à 160 m de
    // toute voie (l'autre longe la voie, qui file du même côté : le lac la ferme).
    expect(lakes / 2000).toBeGreaterThan(0.99);
    expect(far / 2000).toBeGreaterThan(0.45);
    expect(valleyHeads / 2000).toBeLessThan(0.01);
  }, 120_000);

  it('une route garde sa longueur et sa largeur (seules les rivières changent)', () => {
    const { index, seg } = trackWith('crossing');
    const [road] = coursesFor(seg, index);
    expect(road!.lakes).toEqual([0, 0]);
    expect(new Set(Array.from(road!.widths))).toEqual(new Set([road!.halfWidth]));
    const [a, b] = reach(road!, seg);
    expect(Math.max(a, b)).toBeLessThan(COURSE_REACH.road + 1);
  });
});
