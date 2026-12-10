import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  AGENT_TRACK_CLEARANCE,
  PERCH_HEIGHT,
  spawnChunkAgents,
} from '../../../src/life/population';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { newPose } from '../../../src/track/segments';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { decorKept, MIN_DECOR_DENSITY } from '../../../src/world/decorThinning';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';
import type { BiomeId } from '../../../src/world/biomeIds';
import { BIOME_DEFS } from '../../../src/world/biomes';

function world(biome: BiomeId) {
  const gen = new TrackGenerator(createRng(3), { biome });
  const index = new TrackIndex();
  const segs = Array.from({ length: 120 }, () => gen.next({ feature: true }));
  for (const s of segs) index.add(s);
  const field = new TerrainField(createRng(9), index);
  for (const s of segs) field.addCourses(s);
  return { index, field };
}

describe('Population des agents par chunk (seedée, par biome)', () => {
  for (const biome of ['countryside', 'forest', 'mountain', 'city'] as const) {
    it(`${biome} : des animaux ou des gens du biome, loin de la voie`, () => {
      const { index, field } = world(biome);
      const kinds = new Set<string>();
      let total = 0;
      let near = 0;
      for (let cx = 0; cx < 12; cx++) {
        for (let cz = -2; cz <= 2; cz++) {
          const decor = placeChunkDecor(createRng(2), cx, cz, field, index);
          for (const a of spawnChunkAgents(createRng(1), cx, cz, field, index, decor)) {
            total++;
            kinds.add(a.kind);
            if (index.nearest(a.x, a.z, 34)) near++;
            expect(a.x).toBeGreaterThanOrEqual(cx * CHUNK_SIZE - 3);
            expect(a.x).toBeLessThan((cx + 1) * CHUNK_SIZE + 3);
            expect(index.nearest(a.x, a.z, AGENT_TRACK_CLEARANCE - 3)).toBeNull();
            expect(BIOME_DEFS[biome].agents[a.kind] ?? 0, `${a.kind} en ${biome}`).toBeGreaterThan(
              0,
            );
          }
        }
      }
      expect(total).toBeGreaterThan(15);
      expect(kinds.size).toBeGreaterThanOrEqual(3);
      // La plupart sont à portée de sifflet et de regard (GDD §6.2 : 40 m).
      expect(near / total).toBeGreaterThan(0.6);
    });
  }

  it('déterministe : même seed, mêmes agents au même endroit', () => {
    const { index, field } = world('countryside');
    const decor = placeChunkDecor(createRng(2), 3, 1, field, index);
    const a = spawnChunkAgents(createRng(5), 3, 1, field, index, decor);
    const b = spawnChunkAgents(createRng(5), 3, 1, field, index, decor);
    expect(a).toEqual(b);
  });

  it('chaque groupe garde son indice de troupeau ; ses bêtes se suivent, d’une seule espèce', () => {
    const { index, field } = world('countryside');
    let groups = 0;
    for (let cx = 0; cx < 12; cx++) {
      for (let cz = -2; cz <= 2; cz++) {
        const decor = placeChunkDecor(createRng(2), cx, cz, field, index);
        const spawns = spawnChunkAgents(createRng(1), cx, cz, field, index, decor);
        const herds = spawns.map((s) => s.herd);
        // Indices croissants (0, 0, 0, 1, 1…) : un troupeau ne se coupe jamais en deux.
        expect(herds).toEqual([...herds].sort((p, q) => p! - q!));
        expect(herds.every((h) => h === 0 || h === 1)).toBe(true);
        for (const h of new Set(herds)) {
          expect(new Set(spawns.filter((s) => s.herd === h).map((s) => s.kind)).size).toBe(1);
          groups++;
        }
      }
    }
    expect(groups).toBeGreaterThan(20);
  });
});

describe('Hiboux perchés (retour de recette M4 : pas de branche posée par terre)', () => {
  for (const biome of ['forest', 'countryside', 'mountain'] as const) {
    it(`${biome} : un hibou a toujours un arbre ou un champignon sous lui, en hauteur`, () => {
      const { index, field } = world(biome);
      let owls = 0;
      for (let cx = 0; cx < 16; cx++) {
        for (let cz = -2; cz <= 2; cz++) {
          const decor = placeChunkDecor(createRng(2), cx, cz, field, index);
          for (let seed = 1; seed <= 4; seed++) {
            for (const a of spawnChunkAgents(createRng(seed), cx, cz, field, index, decor)) {
              if (a.kind !== 'owl') {
                expect(a.y, `${a.kind} au sol`).toBeUndefined();
                continue;
              }
              owls++;
              const perch = decor.find((d) => d.x === a.x && d.z === a.z);
              expect(perch, 'support sous le hibou').toBeDefined();
              const height = PERCH_HEIGHT[perch!.kind];
              expect(height, `${perch!.kind} peut porter un hibou`).toBeDefined();
              expect(a.y).toBeCloseTo(perch!.y + height! * perch!.scale, 6);
              // Assez haut pour être perché, pas posé par terre.
              expect(a.y! - perch!.y).toBeGreaterThan(1.8);
              // Son support ne disparaît jamais, même quand la qualité éclaircit le décor.
              expect(decorKept(perch!.x, perch!.z, MIN_DECOR_DENSITY)).toBe(true);
              expect(index.nearest(a.x, a.z, AGENT_TRACK_CLEARANCE - 0.01)).toBeNull();
              // Il regarde la voie la plus proche (l'enfant voit sa tête).
              const hit = index.nearest(a.x, a.z, 300)!;
              const p = newPose();
              hit.segment.sample(hit.u, p);
              const toTrack = Math.atan2(-(p.z - a.z), p.x - a.x);
              const d = Math.atan2(Math.sin(a.heading! - toTrack), Math.cos(a.heading! - toTrack));
              expect(Math.abs(d)).toBeLessThan(0.3);
            }
          }
        }
      }
      expect(owls).toBeGreaterThan(0);
    });
  }

  it('sans arbre ni champignon, pas de hibou', () => {
    const { index, field } = world('forest');
    for (let cx = 0; cx < 16; cx++) {
      for (let seed = 1; seed <= 4; seed++) {
        const agents = spawnChunkAgents(createRng(seed), cx, 0, field, index, []);
        expect(agents.some((a) => a.kind === 'owl')).toBe(false);
      }
    }
  });
});
