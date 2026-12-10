import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import type { BiomeId } from '../../../src/world/biomeIds';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { SEA_Y } from '../../../src/world/sea';
import { TerrainField, TERRAIN_RES } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/**
 * Une voie `before` (biome, longueur), puis, si `other` est donné, un aiguillage : deux branches
 * partent du même point ; `taken` est suivie (ses chunks sont mesurés), `other` reste dans l'index,
 * comme en jeu. Sans `other`, `taken` prolonge simplement la voie.
 */
function world(
  seed: number,
  before: [BiomeId, number],
  taken: [BiomeId, number],
  other?: [BiomeId, number],
) {
  const root = createRng(seed);
  const trackRng = root.fork('track');
  const gen = new TrackGenerator(trackRng.fork('0'), { biome: before[0] });
  const index = new TrackIndex();
  const segs: Segment[] = [];
  const all: Segment[] = [];
  const grow = (g: TrackGenerator, length: number, followed: boolean): void => {
    for (let s = 0; s < length;) {
      const seg = g.next({ feature: true });
      if (followed) segs.push(seg);
      all.push(seg);
      index.add(seg);
      s += seg.length;
    }
  };
  grow(gen, before[1], true);
  grow(gen.fork(trackRng.fork('a'), { biome: taken[0] }), taken[1], true);
  if (other) grow(gen.fork(trackRng.fork('b'), { biome: other[0] }), other[1], false);
  const field = new TerrainField(root.fork('world'), index);
  for (const seg of all) field.addCourses(seg);
  return { segs, field };
}

const N = TERRAIN_RES + 1;
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Le plus haut mur d'eau sur les chunks traversés et leurs voisins : dénivelé entre un sommet d'eau
 * (posé à `SEA_Y`) et un sommet sec voisin plus bas que lui (m, 0 sans mur).
 */
function worstWall(segs: readonly Segment[], field: TerrainField): number {
  const heights = new Float32Array(N * N);
  const colors = new Float32Array(N * N * 3);
  const isWater = (h: number): boolean => Math.abs(h - SEA_Y) < 1e-6;
  const seen = new Set<string>();
  let worst = 0;
  for (const seg of segs) {
    const cx0 = Math.floor(seg.end.x / CHUNK_SIZE);
    const cz0 = Math.floor(seg.end.z / CHUNK_SIZE);
    for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
      for (let cz = cz0 - 1; cz <= cz0 + 1; cz++) {
        if (seen.has(`${cx},${cz}`)) continue;
        seen.add(`${cx},${cz}`);
        field.fillChunk(cx, cz, heights, colors);
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const h = heights[j * N + i]!;
            if (isWater(h)) continue;
            for (const [di, dj] of NEIGHBOURS) {
              const ni = i + di;
              const nj = j + dj;
              if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
              if (isWater(heights[nj * N + ni]!)) worst = Math.max(worst, SEA_Y - h);
            }
          }
        }
      }
    }
  }
  return worst;
}

describe('Le rivage, aux jointures de la mer (bugs de 0.7 D2)', () => {
  // Avant le correctif : 2,5 m (le bassin du port, creusé là où la mer pèse trop peu pour l'eau).
  it('en arrivant de la montagne, le port n’ouvre pas de trou ni de mur au bord de l’eau', () => {
    for (const seed of [1, 2]) {
      const { segs, field } = world(seed, ['mountain', 700], ['sea', 400]);
      expect(worstWall(segs, field), `graine ${seed}`).toBeLessThan(0.3);
    }
  }, 30_000);

  // Avant le correctif : 8,4 m (la vallée de la branche de montagne, sèche, au pied de l'eau).
  it('à un aiguillage mer / montagne, pas de mur d’eau au-dessus de la vallée', () => {
    for (const seed of [1, 2]) {
      for (const [taken, other] of [
        ['mountain', 'sea'],
        ['sea', 'mountain'],
      ] as [BiomeId, BiomeId][]) {
        const { segs, field } = world(seed, ['sea', 400], [taken, 600], [other, 600]);
        expect(worstWall(segs, field), `graine ${seed}, ${taken}`).toBeLessThan(0.3);
      }
    }
    // Quelques secondes seul ; plus, tous les tests en parallèle.
  }, 30_000);
});
