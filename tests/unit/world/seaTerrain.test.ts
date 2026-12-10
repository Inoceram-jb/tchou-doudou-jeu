import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { AGENT_INFO } from '../../../src/life/agentKinds';
import { spawnChunkAgents } from '../../../src/life/population';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { SEA_Y } from '../../../src/world/sea';
import { GROUND_UNDER_TRACK, TerrainField, TERRAIN_RES } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/** Une voie en mer de 1,5 km (ponts compris), indexée, et son terrain. */
function seaWorld(seed: number, elevation = 0) {
  const root = createRng(seed);
  const gen = new TrackGenerator(root.fork('track'), { biome: 'sea', elevation });
  const index = new TrackIndex();
  const segs: Segment[] = [];
  for (let s = 0; s < 1500;) {
    const seg = gen.next({ feature: true });
    segs.push(seg);
    index.add(seg);
    s += seg.length;
  }
  const field = new TerrainField(root.fork('world'), index);
  for (const seg of segs) field.addCourses(seg);
  return { segs, index, field, root };
}

const isBridge = (s: Segment | undefined): boolean => s?.feature === 'seaBridge';
/** Pont de mer, ou port (jalon D) : l'eau y vient au pied du mur, à 4 m de la voie. */
const byWater = (s: Segment | undefined): boolean => isBridge(s) || s?.feature === 'harbour';
const pose = newPose();

/** Point à `lateral` m à gauche de l'abscisse locale `u` du segment. */
function beside(seg: Segment, u: number, lateral: number): { x: number; z: number } {
  seg.sample(u, pose);
  return {
    x: pose.x - Math.sin(pose.heading) * lateral,
    z: pose.z - Math.cos(pose.heading) * lateral,
  };
}

describe('La mer : fond, îles et ponts (addendum 0.4, jalon C)', () => {
  it('hors pont de mer et hors du port, le sol est à hauteur de voie sur ±6 m', () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { segs, field } = seaWorld(seed);
      for (const seg of segs) {
        if (byWater(seg)) continue;
        const u = seg.length / 2;
        for (const lateral of [-6, -3, 0, 3, 6]) {
          const p = beside(seg, u, lateral);
          expect(field.heightAt(p.x, p.z)).toBeCloseTo(seg.heightAt(u) - GROUND_UNDER_TRACK, 3);
          expect(field.isWater(p.x, p.z)).toBe(false);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('l’île a la place d’une maison : de la terre à 10 m de la voie, loin des ponts', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { segs, field } = seaWorld(seed);
      segs.forEach((seg, i) => {
        if (byWater(seg) || byWater(segs[i - 1]) || byWater(segs[i + 1])) return;
        for (const lateral of [-10, 10]) {
          const p = beside(seg, seg.length / 2, lateral);
          expect(field.isWater(p.x, p.z)).toBe(false);
        }
      });
    }
  });

  it('au milieu d’un pont de mer, le sol est sous la mer, et c’est de l’eau', () => {
    let bridges = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { segs, field } = seaWorld(seed);
      for (const seg of segs.filter(isBridge)) {
        for (const lateral of [-4, 0, 4]) {
          const p = beside(seg, seg.length / 2, lateral);
          expect(field.heightAt(p.x, p.z)).toBeLessThan(SEA_Y);
          expect(field.isWater(p.x, p.z)).toBe(true);
        }
        bridges++;
      }
    }
    expect(bridges).toBeGreaterThan(20);
  });

  it('les rails ne sont jamais sous l’eau, même quand la voie arrive très bas', () => {
    for (const elevation of [0, -3, -8]) {
      for (const seed of [5, 6]) {
        const { segs, field } = seaWorld(seed, elevation);
        for (const seg of segs) {
          if (isBridge(seg)) continue;
          for (let u = 0; u <= seg.length; u += 2) {
            for (const lateral of [-1.5, 0, 1.5]) {
              const p = beside(seg, u, lateral);
              expect(field.isWater(p.x, p.z), `${elevation} m, graine ${seed}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('on voit la mer : l’eau couvre l’essentiel des chunks le long de la voie', () => {
    const { segs, field } = seaWorld(8);
    const n = (TERRAIN_RES + 1) ** 2;
    const heights = new Float32Array(n);
    const colors = new Float32Array(n * 3);
    let water = 0;
    let total = 0;
    const seen = new Set<string>();
    for (const seg of segs) {
      const cx = Math.floor(seg.end.x / CHUNK_SIZE);
      const cz = Math.floor(seg.end.z / CHUNK_SIZE);
      if (seen.has(`${cx},${cz}`)) continue;
      seen.add(`${cx},${cz}`);
      field.fillChunk(cx, cz, heights, colors);
      for (const h of heights) {
        total++;
        // La surface maillée de l'eau est posée au niveau de la mer.
        expect(h).toBeGreaterThanOrEqual(SEA_Y - 1e-6);
        if (Math.abs(h - SEA_Y) < 1e-6) water++;
      }
    }
    expect(water / total).toBeGreaterThan(0.5);
  });

  it('rien de terrestre ne se pose sur l’eau : ni décor ni animaux', () => {
    let items = 0;
    let agents = 0;
    for (const seed of [1, 2, 3]) {
      const { segs, index, field, root } = seaWorld(seed);
      const decorRng = root.fork('decor');
      const agentRng = root.fork('agents');
      const seen = new Set<string>();
      for (const seg of segs) {
        const cx = Math.floor(seg.end.x / CHUNK_SIZE);
        const cz = Math.floor(seg.end.z / CHUNK_SIZE);
        for (let i = cx - 1; i <= cx + 1; i++) {
          for (let j = cz - 1; j <= cz + 1; j++) {
            if (seen.has(`${i},${j}`)) continue;
            seen.add(`${i},${j}`);
            const decor = placeChunkDecor(decorRng, i, j, field, index);
            for (const d of decor) {
              expect(field.isWater(d.x, d.z), d.kind).toBe(false);
              items++;
            }
            for (const a of spawnChunkAgents(agentRng, i, j, field, index, decor)) {
              // Et les bateaux (jalon D) toujours sur l'eau ; les mouettes volent partout.
              const habitat = AGENT_INFO[a.kind].habitat ?? 'land';
              if (habitat === 'air') continue;
              expect(field.isWater(a.x, a.z), a.kind).toBe(habitat === 'water');
              agents++;
            }
          }
        }
      }
    }
    // Des palmiers sur les îles, et des habitants.
    expect(items).toBeGreaterThan(100);
    expect(agents).toBeGreaterThan(10);
  });
});
