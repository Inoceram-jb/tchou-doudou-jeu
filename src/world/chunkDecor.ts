import type { Rng, WeightedEntry } from '../core/Rng';
import { DECOR_INFO, type DecorKind } from '../models/decor';
import { newPose } from '../track/segments';
import { biomeWeightsAt, newBiomeWeights } from './biomeBlend';
import { BIOMES, type BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import { CHUNK_SIZE } from './chunks';
import { habitatAllows, type Habitat } from './habitat';
import { clearOfHarbour } from './harbour';
import type { TerrainField } from './terrain';
import type { TrackIndex } from './TrackIndex';

export interface DecorItem {
  kind: DecorKind;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
  /** Variation de teinte dans [0, 1). */
  tint: number;
}

/** Rien ne se pose à moins de 6 m de la voie (clôtures : 3,5 m). */
export const MIN_TRACK_CLEARANCE = 6;
export const FENCE_CLEARANCE = 3.5;
const FENCE_OFFSET = 4.5;
const FENCE_PIECE = 4;
/** Espace libre minimal entre deux objets, en plus de leurs rayons. */
const SPACING = 1.5;
const CHUNK_AREA_K = (CHUNK_SIZE * CHUNK_SIZE) / 1000;

const DECOR_TABLES: Readonly<Record<BiomeId, readonly WeightedEntry<DecorKind>[]>> =
  Object.fromEntries(
    BIOMES.map((id) => [id, BIOME_DEFS[id].decor.map((d) => ({ item: d.kind, weight: d.weight }))]),
  ) as Record<BiomeId, WeightedEntry<DecorKind>[]>;

/**
 * Décor d'un chunk (GDD §5.7) : échantillonnage de Poisson par lancers de fléchettes, tirage du
 * biome selon le mélange local puis de l'objet selon la table du biome ; clôtures le long des
 * droites de campagne. Déterministe pour une seed, un chunk et une voie connue donnés.
 */
export function placeChunkDecor(
  root: Rng,
  cx: number,
  cz: number,
  field: TerrainField,
  index: TrackIndex,
): DecorItem[] {
  const rng = root.fork(`chunk:${cx},${cz}`);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const w = newBiomeWeights();
  field.biomeWeights(x0 + CHUNK_SIZE / 2, z0 + CHUNK_SIZE / 2, w);
  let density = 0;
  for (const id of BIOMES) density += w[id] * BIOME_DEFS[id].density;
  const target = Math.round(CHUNK_AREA_K * density);
  const items: DecorItem[] = [];
  const biomeTable: WeightedEntry<BiomeId>[] = BIOMES.map((id) => ({ item: id, weight: 0 }));

  for (let attempt = 0; attempt < target * 4 && items.length < target; attempt++) {
    const x = x0 + rng.range(0, CHUNK_SIZE);
    const z = z0 + rng.range(0, CHUNK_SIZE);
    field.biomeWeights(x, z, w);
    BIOMES.forEach((id, i) => ((biomeTable[i] as { weight: number }).weight = w[id]));
    const biome = rng.weighted(biomeTable);
    const kind = rng.weighted(DECOR_TABLES[biome]);
    const radius = DECOR_INFO[kind].radius;
    const rotation = rng.range(0, Math.PI * 2);
    const big = radius > 3;
    const scale = big ? rng.range(0.9, 1.12) : rng.range(0.85, 1.25);
    const tint = rng.next();
    if (!decorAllowed(field, index, x, z, radius, DECOR_INFO[kind].habitat)) continue;
    if (
      items.some((o) => Math.hypot(o.x - x, o.z - z) < DECOR_INFO[o.kind].radius + radius + SPACING)
    ) {
      continue;
    }
    items.push({ kind, x, y: field.surfaceHeightAt(x, z), z, rotation, scale, tint });
  }

  placeFences(root, x0, z0, field, index, items);
  return items;
}

/**
 * Un objet du décor de rayon `radius` peut-il se poser en (x, z) : assez loin de toute voie
 * (branches comprises), hors des routes, rivières, lacs et esplanades de gare, et sur la terre
 * (ou sur l'eau, selon son habitat) ?
 */
export function decorAllowed(
  field: TerrainField,
  index: TrackIndex,
  x: number,
  z: number,
  radius: number,
  habitat: Habitat = 'land',
): boolean {
  if (index.nearest(x, z, Math.max(MIN_TRACK_CLEARANCE, radius + 4))) return false;
  return (
    field.clearOfCourses(x, z, radius) &&
    field.clearOfStations(x, z, radius) &&
    clearOfHarbour(index, x, z, radius) &&
    habitatAllows(field, habitat, x, z)
  );
}

/** Clôtures le long des droites, au bord de la voie, découpées par chunk. */
function placeFences(
  root: Rng,
  x0: number,
  z0: number,
  field: TerrainField,
  index: TrackIndex,
  items: DecorItem[],
): void {
  const p = newPose();
  const w = newBiomeWeights();
  for (const seg of index.segmentsIn(x0, z0, x0 + CHUNK_SIZE, z0 + CHUNK_SIZE)) {
    if (seg.kind !== 'line' || seg.feature) continue;
    biomeWeightsAt(seg, seg.length / 2, w);
    let chance = 0;
    for (const id of BIOMES) chance += w[id] * BIOME_DEFS[id].fences;
    const rng = root.fork(`fence:${seg.index}:${Math.round(seg.startS)}`);
    if (!rng.chance(chance)) continue;
    const side = rng.chance(0.5) ? 1 : -1;
    for (let s = FENCE_PIECE / 2; s <= seg.length - FENCE_PIECE / 2; s += FENCE_PIECE) {
      seg.sample(s, p);
      const x = p.x - Math.sin(p.heading) * side * FENCE_OFFSET;
      const z = p.z - Math.cos(p.heading) * side * FENCE_OFFSET;
      if (x < x0 || x >= x0 + CHUNK_SIZE || z < z0 || z >= z0 + CHUNK_SIZE) continue;
      if (index.nearest(x, z, FENCE_CLEARANCE)) continue;
      if (!field.clearOfCourses(x, z, DECOR_INFO.fence.radius)) continue;
      if (!habitatAllows(field, 'land', x, z)) continue;
      items.push({
        kind: 'fence',
        x,
        y: field.surfaceHeightAt(x, z),
        z,
        rotation: p.heading,
        scale: 1,
        tint: 0,
      });
    }
  }
}
