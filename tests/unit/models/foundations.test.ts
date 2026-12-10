import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { createDecorGeometry, type DecorKind } from '../../../src/models/decor';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { BIOMES } from '../../../src/world/biomeIds';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/** Demi-emprise au sol (m) des objets à base large, le long de leurs axes X et Z. */
const FOOTPRINT: Partial<Record<DecorKind, readonly [number, number]>> = {
  barn: [3, 2.3],
  farmhouse: [2.3, 1.8],
  cabin: [2, 1.6],
  chalet: [2.5, 2],
  building: [3, 3],
  tallBuilding: [3.25, 3.25],
  windmill: [1.7, 1.7],
  kiosk: [2.6, 2.6],
  fountain: [2.5, 2.5],
  haystack: [1.15, 1.15],
  gingerbread: [2, 1.86],
  // Base en losange (cône à 4 faces de 11 m) : coins sur les axes, voir `corners` (0.4.1 B3).
  pyramid: [11, 11],
  // Le cadre de bois de la tente (le tapis, devant, est plat) ; 0.7 D4 : elle flottait.
  tent: [2, 1.95],
};

/** Losanges : les coins sont sur les axes, pas aux angles du rectangle. */
const DIAMOND: ReadonlySet<DecorKind> = new Set<DecorKind>(['pyramid']);

/** Coins de l'emprise au sol, dans le repère de l'objet (échelle 1). */
function corners(kind: DecorKind, [hx, hz]: readonly [number, number]): [number, number][] {
  if (DIAMOND.has(kind)) {
    return [
      [hx, 0],
      [-hx, 0],
      [0, hz],
      [0, -hz],
    ];
  }
  return [
    [hx, hz],
    [hx, -hz],
    [-hx, hz],
    [-hx, -hz],
  ];
}

/** Profondeur de la base sous le pied de l'objet (repère du modèle, échelle 1). */
function baseDepth(kind: DecorKind): number {
  const geometry = createDecorGeometry(kind);
  geometry.computeBoundingBox();
  return -(geometry.boundingBox?.min.y ?? 0);
}

/**
 * Retour de recette : une maison posée sur une pente avait un coin au-dessus du vide. Chaque base
 * large se prolonge sous terre, assez pour le plus bas de ses coins, dans tous les biomes.
 */
describe('Soubassements du décor : jamais de coin au-dessus du vide', () => {
  it('la base descend sous le pied de l’objet', () => {
    for (const kind of Object.keys(FOOTPRINT) as DecorKind[]) {
      expect(baseDepth(kind), kind).toBeGreaterThan(0.3);
    }
  });

  it('assez profond pour le coin le plus bas, sur tous les biomes et 12 voies', () => {
    const depth = new Map<DecorKind, number>();
    for (const biome of BIOMES) {
      for (let seed = 1; seed <= 12; seed++) {
        const gen = new TrackGenerator(createRng(seed), { biome });
        const index = new TrackIndex();
        const segs: Segment[] = [];
        for (let i = 0; i < 40; i++) segs.push(gen.next(i % 11 === 5 ? { feature: true } : {}));
        for (const s of segs) index.add(s);
        const field = new TerrainField(createRng(seed + 100), index);
        for (const s of segs) field.addCourses(s);
        const rng = createRng(seed + 200);
        const cells = new Set<string>();
        for (const s of segs) {
          const cx = Math.floor(s.start.x / CHUNK_SIZE);
          const cz = Math.floor(s.start.z / CHUNK_SIZE);
          for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) cells.add(`${cx + dx},${cz + dz}`);
          }
        }
        for (const cell of cells) {
          const [cx, cz] = cell.split(',').map(Number) as [number, number];
          for (const item of placeChunkDecor(rng, cx, cz, field, index)) {
            const half = FOOTPRINT[item.kind];
            if (!half) continue;
            const c = Math.cos(item.rotation);
            const s = Math.sin(item.rotation);
            let low = Infinity;
            for (const [u, v] of corners(item.kind, half)) {
              const lx = u * item.scale;
              const lz = v * item.scale;
              low = Math.min(
                low,
                field.surfaceHeightAt(item.x + lx * c + lz * s, item.z - lx * s + lz * c),
              );
            }
            if (!depth.has(item.kind)) depth.set(item.kind, baseDepth(item.kind));
            expect(item.y - low, `${item.kind}, ${biome}, voie ${seed}`).toBeLessThanOrEqual(
              (depth.get(item.kind) as number) * item.scale,
            );
          }
        }
      }
    }
    expect(depth.size).toBeGreaterThan(5);
    expect(depth.has('pyramid'), 'au moins une pyramide posée').toBe(true);
  }, 60_000);
});
