import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { CHUNK_SIZE, desiredChunks, chunkKey } from '../../../src/world/chunks';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CORRIDOR_FLAT, TerrainField, TERRAIN_RES } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

function track(seed = 5, count = 60): { index: TrackIndex; segs: Segment[] } {
  const gen = new TrackGenerator(createRng(seed), { biome: 'countryside' });
  const index = new TrackIndex();
  const segs = Array.from({ length: count }, () => gen.next());
  for (const s of segs) index.add(s);
  return { index, segs };
}

describe('TrackIndex — point de voie le plus proche', () => {
  it('trouve la voie sous un point posé dessus, et à la bonne distance à côté', () => {
    const { index, segs } = track();
    const p = segs[10]!.sample(3, newPose());
    expect(index.nearest(p.x, p.z, 20)!.distance).toBeLessThan(0.8);
    const lx = p.x - Math.sin(p.heading) * 10;
    const lz = p.z - Math.cos(p.heading) * 10;
    const hit = index.nearest(lx, lz, 20)!;
    expect(hit.distance).toBeGreaterThan(8);
    expect(hit.distance).toBeLessThanOrEqual(10.01);
  });

  it('ne trouve rien au-delà du rayon demandé ; oublie un segment retiré', () => {
    const { index, segs } = track();
    const p = segs[10]!.sample(3, newPose());
    expect(index.nearest(p.x + 500, p.z + 500, 20)).toBeNull();
    for (const s of segs) index.remove(s);
    expect(index.nearest(p.x, p.z, 20)).toBeNull();
  });
});

describe('TerrainField — relief aplati le long de la voie (GDD §5.7)', () => {
  it('est déterministe (même seed ⇒ même relief)', () => {
    const { index } = track();
    const a = new TerrainField(createRng(9), index);
    const b = new TerrainField(createRng(9), index);
    expect(a.heightAt(123.4, -56.7)).toBe(b.heightAt(123.4, -56.7));
  });

  it('est plat à hauteur de voie dans le couloir de ±6 m', () => {
    const { index, segs } = track();
    const field = new TerrainField(createRng(9), index);
    const p = newPose();
    for (const seg of segs.slice(5, 40)) {
      seg.sample(seg.length / 2, p);
      for (const lateral of [-CORRIDOR_FLAT + 0.5, 0, CORRIDOR_FLAT - 0.5]) {
        const x = p.x - Math.sin(p.heading) * lateral;
        const z = p.z - Math.cos(p.heading) * lateral;
        expect(Math.abs(field.heightAt(x, z) - field.trackHeightAt(x, z))).toBeLessThan(0.1);
      }
    }
  });

  it('remonte en pente douce (talus) puis suit le relief du biome', () => {
    const { index, segs } = track();
    const field = new TerrainField(createRng(9), index);
    const p = segs[20]!.sample(4, newPose());
    let previous = field.heightAt(p.x, p.z);
    for (let lateral = 7; lateral <= 18; lateral += 1) {
      const h = field.heightAt(
        p.x - Math.sin(p.heading) * lateral,
        p.z - Math.cos(p.heading) * lateral,
      );
      // Pente du talus raisonnable (pas de falaise au bord de la voie).
      expect(Math.abs(h - previous)).toBeLessThan(1.2);
      previous = h;
    }
  });

  it('remplit un chunk : hauteurs et couleurs pour (RES + 1)² sommets', () => {
    const { index } = track();
    const field = new TerrainField(createRng(9), index);
    const n = (TERRAIN_RES + 1) ** 2;
    const heights = new Float32Array(n);
    const colors = new Float32Array(n * 3);
    field.fillChunk(1, 0, heights, colors);
    expect(heights.every(Number.isFinite)).toBe(true);
    expect(colors.every((c) => c >= 0 && c <= 1.5)).toBe(true);
  });
});

describe('Chunks — couloir de ±150 m, frontière sûre', () => {
  const samples = (segs: Segment[]) => {
    const pts: { x: number; z: number }[] = [];
    const p = newPose();
    for (const seg of segs) {
      for (let s = 0; s <= seg.length; s += 8) {
        seg.sample(s, p);
        pts.push({ x: p.x, z: p.z });
      }
    }
    return pts;
  };

  it('couvre la voie et ses abords', () => {
    const { segs } = track();
    const pts = samples(segs.slice(0, 30));
    const set = desiredChunks(pts, Infinity);
    for (const p of pts)
      expect(set.has(chunkKey(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE)))).toBe(
        true,
      );
    const p = pts[20]!;
    expect(
      set.has(chunkKey(Math.floor(p.x / CHUNK_SIZE), Math.floor((p.z + 140) / CHUNK_SIZE))),
    ).toBe(true);
    expect(
      set.has(chunkKey(Math.floor(p.x / CHUNK_SIZE), Math.floor((p.z + 400) / CHUNK_SIZE))),
    ).toBe(false);
  });

  it('ne construit jamais un chunk qui déborde la frontière (la voie future y passerait)', () => {
    const { segs } = track();
    const frontier = 300;
    for (const key of desiredChunks(samples(segs), frontier)) {
      const cx = Number(key.split(',')[0]);
      expect((cx + 1) * CHUNK_SIZE).toBeLessThanOrEqual(frontier);
    }
  });
});

describe('Décor par chunk (échantillonnage de Poisson)', () => {
  it('est déterministe, espacé, et jamais sur la voie', () => {
    const { index } = track();
    const field = new TerrainField(createRng(9), index);
    const place = () => placeChunkDecor(createRng(7), 1, 0, field, index);
    const items = place();
    expect(items).toEqual(place());
    expect(items.length).toBeGreaterThan(5);
    for (const it of items) {
      const near = index.nearest(it.x, it.z, 10);
      const min = it.kind === 'fence' ? 3.5 : 6;
      if (near) expect(near.distance).toBeGreaterThanOrEqual(min - 0.8);
      expect(it.x).toBeGreaterThanOrEqual(CHUNK_SIZE);
      expect(it.x).toBeLessThan(2 * CHUNK_SIZE);
      expect(it.y).toBeCloseTo(field.surfaceHeightAt(it.x, it.z), 6);
    }
    const trees = items.filter((i) => i.kind !== 'fence');
    for (let i = 0; i < trees.length; i++) {
      for (let j = i + 1; j < trees.length; j++) {
        const d = Math.hypot(trees[i]!.x - trees[j]!.x, trees[i]!.z - trees[j]!.z);
        expect(d).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('TerrainField — sol sous les pièces spéciales', () => {
  function featured(biome: 'countryside' | 'mountain', kind: string, longCourse = false) {
    const gen = new TrackGenerator(createRng(3), { biome });
    const index = new TrackIndex();
    const segs = Array.from({ length: 400 }, () => gen.next({ feature: true }));
    for (const s of segs) index.add(s);
    const field = new TerrainField(createRng(9), index);
    for (const s of segs) field.addCourses(s);
    const seg = segs.find(
      (s, i) =>
        s.feature === kind &&
        i > 3 &&
        i < segs.length - 3 &&
        (!longCourse || field.coursesOf(s)[0]!.xs.length > 40),
    )!;
    return { field, seg };
  }
  const at = (seg: Segment, u: number, lateral: number) => {
    const p = seg.sample(u, newPose());
    return { x: p.x - Math.sin(p.heading) * lateral, z: p.z - Math.cos(p.heading) * lateral };
  };

  it('un ruisseau est creusé sous le petit pont, le sol reste au ras de la voie à ses bouts', () => {
    const { field, seg } = featured('countryside', 'bridge');
    const mid = at(seg, seg.length / 2, 0);
    expect(field.heightAt(mid.x, mid.z)).toBeLessThan(seg.y0 - 1.5);
    for (const u of [-1, seg.length + 1]) {
      const end = at(seg, u, 0);
      expect(Math.abs(field.heightAt(end.x, end.z) - seg.y0)).toBeLessThan(0.1);
    }
  });

  it('la rivière et la vallée continuent loin de la voie (pas d’arrêt net)', () => {
    for (const [biome, kind, depth] of [
      ['countryside', 'bridge', 0.5], // peu profonde loin du pont
      ['mountain', 'viaduct', 6],
    ] as const) {
      const { field, seg } = featured(biome, kind, true);
      const [c] = field.coursesOf(seg);
      // Un point du tracé à ≈ 50 m de la voie, du côté le plus long.
      const m = seg.sample(seg.length / 2, newPose());
      let mid = 0;
      for (let k = 0; k < c!.xs.length; k++) {
        if (Math.hypot(c!.xs[k]! - m.x, c!.zs[k]! - m.z) < 0.01) mid = k;
      }
      const i = mid > c!.xs.length / 2 ? mid - 17 : mid + 17;
      const x = c!.xs[i]!;
      const z = c!.zs[i]!;
      expect(field.heightAt(x, z)).toBeLessThan(seg.y0 - depth);
    }
  });

  it('loin du pont, la rivière est peu profonde (visible depuis la caméra de poursuite)', () => {
    const { field, seg } = featured('countryside', 'bridge', true);
    const [c] = field.coursesOf(seg);
    for (const k of [c!.center + 15, c!.center - 15]) {
      if (k < 1 || k >= c!.xs.length - 1) continue;
      const x = c!.xs[k]!;
      const z = c!.zs[k]!;
      // Côté du tracé, à 9 m de l'axe.
      const dx = c!.xs[k + 1]! - c!.xs[k - 1]!;
      const dz = c!.zs[k + 1]! - c!.zs[k - 1]!;
      const len = Math.hypot(dx, dz);
      const bank = field.heightAt(x - (dz / len) * 9, z + (dx / len) * 9);
      const depth = bank - field.heightAt(x, z);
      expect(depth).toBeGreaterThan(0.4);
      expect(depth).toBeLessThan(1.3);
    }
  });

  it('une vallée profonde passe sous le viaduc', () => {
    const { field, seg } = featured('mountain', 'viaduct');
    const mid = at(seg, seg.length / 2, 0);
    expect(field.heightAt(mid.x, mid.z)).toBeLessThan(seg.y0 - 6);
  });

  it('sans marche brutale autour (sommets voisins de 2 m)', () => {
    for (const [biome, kind] of [
      ['countryside', 'bridge'],
      ['mountain', 'viaduct'],
    ] as const) {
      const { field, seg } = featured(biome, kind);
      for (let lateral = -50; lateral <= 50; lateral += 5) {
        let prev: number | null = null;
        for (let u = -20; u <= seg.length + 20; u += 2) {
          const p = at(seg, u, lateral);
          const h = field.heightAt(p.x, p.z);
          if (prev !== null) expect(Math.abs(h - prev)).toBeLessThan(2.6);
          prev = h;
        }
      }
    }
  });
});

describe('Décor et tracés des pièces spéciales', () => {
  it('aucune maison sur la route du passage à niveau, aucun arbre dans la rivière', async () => {
    const { DECOR_INFO } = await import('../../../src/models/decor');
    const { courseDistance } = await import('../../../src/world/featureCourses');
    for (const [biome, kind] of [
      ['city', 'crossing'],
      ['countryside', 'bridge'],
    ] as const) {
      const gen = new TrackGenerator(createRng(4), { biome });
      const index = new TrackIndex();
      const segs = Array.from({ length: 300 }, () => gen.next({ feature: true }));
      for (const s of segs) index.add(s);
      const field = new TerrainField(createRng(9), index);
      for (const s of segs) field.addCourses(s);
      const courses = segs.filter((s) => s.feature === kind).flatMap((s) => field.coursesOf(s));
      expect(courses.length).toBeGreaterThan(2);
      let checked = 0;
      for (const c of courses.slice(0, 4)) {
        for (
          let cx = Math.floor(c.minX / CHUNK_SIZE);
          cx <= Math.floor(c.maxX / CHUNK_SIZE);
          cx++
        ) {
          for (
            let cz = Math.floor(c.minZ / CHUNK_SIZE);
            cz <= Math.floor(c.maxZ / CHUNK_SIZE);
            cz++
          ) {
            for (const item of placeChunkDecor(createRng(1), cx, cz, field, index)) {
              checked++;
              const clear = c.halfWidth + DECOR_INFO[item.kind].radius;
              expect(courseDistance(c, item.x, item.z)).toBeGreaterThan(clear);
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(50);
    }
  });
});
