import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { spawnChunkAgents } from '../../../src/life/population';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { STATION_FLAT, TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/** Voie de montagne (relief marqué) avec une gare au 25e segment. */
function world() {
  const gen = new TrackGenerator(createRng(4), { biome: 'mountain' });
  const index = new TrackIndex();
  const segs: Segment[] = [];
  for (let i = 0; i < 60; i++) segs.push(gen.next(i === 25 ? { station: true } : {}));
  for (const s of segs) index.add(s);
  const field = new TerrainField(createRng(9), index);
  for (const s of segs) field.addCourses(s);
  return { index, field, station: segs[25] as Segment };
}

/** Point à `along` m du début de la gare, à `lateral` m à gauche de la voie. */
function at(station: Segment, along: number, lateral: number) {
  const p = station.sample(Math.min(Math.max(along, 0), station.length), newPose());
  const dx = Math.cos(p.heading);
  const dz = -Math.sin(p.heading);
  const extra = along - Math.min(Math.max(along, 0), station.length);
  return {
    x: p.x + dx * extra - Math.sin(p.heading) * lateral,
    z: p.z + dz * extra - Math.cos(p.heading) * lateral,
  };
}

describe('Abords d’une gare : une esplanade plate pour le quai et le bâtiment', () => {
  it('le sol est à hauteur de voie jusqu’à ±14 m le long du quai', () => {
    const { field, station } = world();
    expect(station.feature).toBe('station');
    const y = station.heightAt(0);
    for (let along = 2; along <= station.length - 2; along += 4) {
      for (const lateral of [-14, -9, 9, 14]) {
        const { x, z } = at(station, along, lateral);
        expect(Math.abs(field.heightAt(x, z) - y), `${along} m, ${lateral} m`).toBeLessThan(0.1);
      }
    }
    expect(STATION_FLAT).toBeGreaterThanOrEqual(14);
  });

  it('sans marche : le sol se raccorde en douceur autour de l’esplanade', () => {
    const { field, station } = world();
    for (const lateral of [-30, -20, -12, 12, 20, 30]) {
      let prev: number | null = null;
      for (let along = -50; along <= station.length + 50; along += 1) {
        const { x, z } = at(station, along, lateral);
        const h = field.heightAt(x, z);
        if (prev !== null) expect(Math.abs(h - prev), `${along}, ${lateral}`).toBeLessThan(0.7);
        prev = h;
      }
    }
    for (const along of [0, station.length / 2, station.length]) {
      let prev: number | null = null;
      for (let lateral = 4; lateral <= 60; lateral += 1) {
        const { x, z } = at(station, along, lateral);
        const h = field.heightAt(x, z);
        if (prev !== null) expect(Math.abs(h - prev), `${along}, ${lateral}`).toBeLessThan(0.7);
        prev = h;
      }
    }
  });

  it('ni décor ni animaux sur l’esplanade de la gare', () => {
    const { index, field, station } = world();
    const mid = at(station, station.length / 2, 0);
    const cx0 = Math.floor(mid.x / CHUNK_SIZE);
    const cz0 = Math.floor(mid.z / CHUNK_SIZE);
    const p = newPose();
    let checked = 0;
    for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
      for (let cz = cz0 - 1; cz <= cz0 + 1; cz++) {
        const decor = placeChunkDecor(createRng(2), cx, cz, field, index);
        const agents = spawnChunkAgents(createRng(3), cx, cz, field, index, decor);
        for (const o of [...decor, ...agents]) {
          const hit = index.nearest(o.x, o.z, 40);
          if (hit?.segment !== station) continue;
          station.sample(hit.u, p);
          // Le long du quai (pas au-delà de ses bouts), rien à moins de 15 m de la voie.
          if (hit.u > 1 && hit.u < station.length - 1) {
            checked++;
            expect(hit.distance, o.kind).toBeGreaterThan(15);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
