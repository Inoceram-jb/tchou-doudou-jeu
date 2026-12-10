import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { spawnChunkAgents, type AgentSpawn } from '../../../src/life/population';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import {
  HARBOUR_REACH,
  HARBOUR_WALL,
  harbourGullSpot,
  harbourMoorings,
  harbourWaterSide,
  JETTY_END,
  JETTY_X,
  QUAY_WIDTH,
} from '../../../src/world/harbour';
import { SEA_Y } from '../../../src/world/sea';
import { GROUND_UNDER_TRACK, TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/** Une voie qui part en mer (le port en tête), indexée, et son terrain. */
function harbourWorld(seed: number) {
  const root = createRng(seed);
  const gen = new TrackGenerator(root.fork('track'), { biome: 'sea' });
  const index = new TrackIndex();
  const segs: Segment[] = [];
  for (let s = 0; s < 600;) {
    const seg = gen.next({ feature: true });
    segs.push(seg);
    index.add(seg);
    s += seg.length;
  }
  const field = new TerrainField(root.fork('world'), index);
  for (const seg of segs) field.addCourses(seg);
  const harbour = segs.find((s) => s.feature === 'harbour');
  if (!harbour) throw new Error('pas de port');
  return { harbour, index, field, root };
}

const pose = newPose();

/** Point à `off` m de la voie, du côté de la mer (négatif : côté quai), à l'abscisse `u`. */
function seaward(seg: Segment, u: number, off: number): { x: number; z: number } {
  seg.sample(u, pose);
  const right = off * harbourWaterSide(seg);
  return {
    x: pose.x + Math.sin(pose.heading) * right,
    z: pose.z + Math.cos(pose.heading) * right,
  };
}

describe('Le port : quai, mur et jetée (addendum 0.4, jalon D)', () => {
  it('côté mer, l’eau commence au pied du mur ; sous la jetée, elle est profonde', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { harbour, field } = harbourWorld(seed);
      for (const u of [10, 24, 40]) {
        for (const off of [HARBOUR_WALL + 1, HARBOUR_WALL + 6, 14]) {
          const p = seaward(harbour, u, off);
          expect(field.isWater(p.x, p.z), `graine ${seed}, u ${u}, ${off} m`).toBe(true);
        }
      }
      const jetty = (JETTY_X[0] + JETTY_X[1]) / 2;
      for (const off of [HARBOUR_WALL + 2, JETTY_END / 2, JETTY_END]) {
        const p = seaward(harbour, jetty, off);
        expect(field.heightAt(p.x, p.z)).toBeLessThan(SEA_Y - 2);
      }
    }
  });

  it('côté quai, le sol est à hauteur de voie jusqu’au bout du pavé, sur la terre', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { harbour, field } = harbourWorld(seed);
      for (const u of [4, 24, 44]) {
        for (const off of [0, -1.4, -6, -QUAY_WIDTH]) {
          const p = seaward(harbour, u, off);
          const track = harbour.heightAt(u) - GROUND_UNDER_TRACK;
          expect(field.heightAt(p.x, p.z), `graine ${seed}, u ${u}, ${off} m`).toBeCloseTo(
            track,
            3,
          );
          expect(field.isWater(p.x, p.z)).toBe(false);
        }
      }
    }
  });

  it('ni décor ni animal sur le quai, la jetée ou le phare (sauf les habitants du port)', () => {
    let checked = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { harbour, index, field, root } = harbourWorld(seed);
      const moorings = harbourMoorings(harbour);
      const spot = harbourGullSpot(harbour);
      // Les bateaux amarrés, et la volée de mouettes qui tourne au-dessus.
      const moored = (a: AgentSpawn): boolean =>
        (a.kind === 'boat' && moorings.some((m) => m.x === a.x && m.z === a.z)) ||
        (a.kind === 'gull' && a.x === spot.x && a.z === spot.z);
      const mid = seaward(harbour, harbour.length / 2, 0);
      const cx = Math.floor(mid.x / CHUNK_SIZE);
      const cz = Math.floor(mid.z / CHUNK_SIZE);
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (let j = cz - 1; j <= cz + 1; j++) {
          const decor = placeChunkDecor(root.fork('decor'), i, j, field, index);
          const agents = spawnChunkAgents(root.fork('agents'), i, j, field, index, decor);
          for (const p of [...decor, ...agents.filter((a) => !moored(a))]) {
            const hit = index.nearest(p.x, p.z, HARBOUR_REACH - 1);
            expect(hit?.segment.feature).not.toBe('harbour');
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
