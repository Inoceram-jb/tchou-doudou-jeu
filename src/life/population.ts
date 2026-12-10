import type { Rng, WeightedEntry } from '../core/Rng';
import type { DecorKind } from '../models/decor';
import { BIOMES } from '../world/biomeIds';
import { newBiomeWeights } from '../world/biomeBlend';
import { BIOME_DEFS } from '../world/biomes';
import type { DecorItem } from '../world/chunkDecor';
import { CHUNK_SIZE } from '../world/chunks';
import { decorKept, MIN_DECOR_DENSITY } from '../world/decorThinning';
import { habitatAllows, type Habitat } from '../world/habitat';
import { clearOfHarbour, harbourGullSpot, harbourMoorings } from '../world/harbour';
import type { TerrainField } from '../world/terrain';
import type { TrackIndex } from '../world/TrackIndex';
import { newPose, type Segment } from '../track/segments';
import { AGENT_INFO, AGENT_KINDS, type AgentKind } from './agentKinds';

/** Les agents restent à distance de la voie (ils ne s'y aventurent qu'en événement, M4.4). */
export const AGENT_TRACK_CLEARANCE = 10;
/** Groupes par chunk : un premier assez souvent, un second plus rarement. */
const FIRST_GROUP_CHANCE = 0.85;
const SECOND_GROUP_CHANCE = 0.4;
const GROUP_SPREAD = 2.5;
const PLACE_TRIES = 12;
/** La plupart des groupes vivent près de la voie : visibles, et à portée de sifflet (40 m). */
const NEAR_TRACK = [AGENT_TRACK_CLEARANCE + 2, 30] as const;
/** Loin de toute voie (bord du couloir de ±150 m), presque personne : on ne le verrait pas. */
const FAR_GROUP_CHANCE = 0.15;

/**
 * Hauteur des pieds d'un agent perché (hibou) sur ce décor, dans le repère du modèle (à
 * multiplier par l'échelle de l'objet) : sur le houppier de l'arbre-sucette, à la pointe d'un
 * sapin (enfoncée dans le corps), sur le chapeau d'un champignon. Retour de recette M4 : plus
 * de branche posée par terre. Hibou 0.7 : pattes posées sur le houppier et le chapeau (testé).
 */
export const PERCH_HEIGHT: Readonly<Partial<Record<DecorKind, number>>> = {
  roundTree: 4.775,
  pineTree: 4.2,
  snowPine: 4.2,
  mushroom: 2.215,
};

export interface AgentSpawn {
  readonly kind: AgentKind;
  readonly x: number;
  readonly z: number;
  /** Graine propre à l'agent (sa flânerie est déterministe). */
  readonly seed: number;
  /** Hauteur absolue du perchoir (absent : au sol). */
  readonly y?: number;
  /** Direction du regard imposée (perché : vers la voie). */
  readonly heading?: number;
  /** Groupe (troupeau, nuée…) dans son lot, de 0 à n − 1 ; absent : le lot est un seul groupe. */
  readonly herd?: number;
}

/**
 * Agents d'un chunk (GDD §6.1) : 0 à 2 groupes (troupeau, nuée, famille…) d'espèces du biome
 * local, loin de la voie, des routes et des rivières. Les espèces perchées (hibou) se posent
 * sur un arbre ou un champignon du décor du chunk (`decor`), jamais au sol : sans perchoir,
 * pas de hibou. Déterministe pour une seed, un chunk, son décor et une voie connue donnés.
 */
export function spawnChunkAgents(
  root: Rng,
  cx: number,
  cz: number,
  field: TerrainField,
  index: TrackIndex,
  decor: readonly DecorItem[] = [],
): AgentSpawn[] {
  const rng = root.fork(`agents:${cx},${cz}`);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const w = field.biomeWeights(x0 + CHUNK_SIZE / 2, z0 + CHUNK_SIZE / 2, newBiomeWeights());
  const nearby = [
    ...index.segmentsIn(x0 - 30, z0 - 30, x0 + CHUNK_SIZE + 30, z0 + CHUNK_SIZE + 30),
  ];
  const perches = findPerches(decor, index, nearby.length > 0);
  const table: WeightedEntry<AgentKind>[] = AGENT_KINDS.map((kind) => ({
    item: kind,
    weight: BIOMES.reduce((sum, b) => sum + w[b] * (BIOME_DEFS[b].agents[kind] ?? 0), 0),
  })).filter((e) => e.weight > 0 && (!AGENT_INFO[e.item].perched || perches.length > 0));
  const out: AgentSpawn[] = [];
  if (table.length === 0) return out;
  let groups = 0;
  if (nearby.length === 0) groups = rng.chance(FAR_GROUP_CHANCE) ? 1 : 0;
  else if (rng.chance(FIRST_GROUP_CHANCE)) groups = rng.chance(SECOND_GROUP_CHANCE) ? 2 : 1;
  for (let g = 0; g < groups; g++) {
    const kind = rng.weighted(table);
    const [min, max] = AGENT_INFO[kind].group;
    if (AGENT_INFO[kind].perched) {
      perch(rng, kind, rng.int(min, max), perches, index, out, g);
      continue;
    }
    const habitat = AGENT_INFO[kind].habitat ?? 'land';
    const center = findSpot(rng, x0, z0, field, index, nearby, habitat);
    if (!center) continue;
    const count = rng.int(min, max);
    for (let i = 0; i < count; i++) {
      const angle = rng.range(0, Math.PI * 2);
      const r = i === 0 ? 0 : rng.range(0.8, GROUP_SPREAD);
      const x = center.x + Math.cos(angle) * r;
      const z = center.z + Math.sin(angle) * r;
      const seed = Math.floor(rng.next() * 0x7fffffff);
      // Au bord de l'île, celui qui tomberait à l'eau reste chez lui (mêmes tirages).
      if (habitatAllows(field, habitat, x, z)) out.push({ kind, x, z, seed, herd: g });
    }
  }
  harbourLife(root, x0, z0, nearby, groups, out);
  return out;
}

/** Mouettes de la volée du port, également réparties sur leur cercle. */
const HARBOUR_GULLS = 3;

/**
 * Les habitants des ports (addendum 0.4, jalon D) qui tombent dans ce chunk : les bateaux
 * amarrés, chacun son groupe, et la volée de mouettes qui tourne au-dessus. Leurs graines
 * viennent d'un sous-flux par port : les autres tirages du chunk ne bougent pas.
 */
function harbourLife(
  root: Rng,
  x0: number,
  z0: number,
  nearby: readonly Segment[],
  groups: number,
  out: AgentSpawn[],
): void {
  const inChunk = (x: number, z: number): boolean =>
    x >= x0 && x < x0 + CHUNK_SIZE && z >= z0 && z < z0 + CHUNK_SIZE;
  let herd = groups;
  for (const seg of nearby) {
    if (seg.feature !== 'harbour') continue;
    const rng = root.fork(`moorings:${seg.index}`);
    for (const m of harbourMoorings(seg)) {
      const seed = Math.floor(rng.next() * 0x7fffffff);
      if (!inChunk(m.x, m.z)) continue;
      out.push({ kind: 'boat', x: m.x, z: m.z, seed, heading: m.heading, herd: herd++ });
    }
    const spot = harbourGullSpot(seg);
    if (!inChunk(spot.x, spot.z)) continue;
    const gulls = root.fork(`gulls:${seg.index}`);
    for (let i = 0; i < HARBOUR_GULLS; i++) {
      const seed = Math.floor(gulls.next() * 0x7fffffff);
      const heading = (i * 2 * Math.PI) / HARBOUR_GULLS;
      out.push({ kind: 'gull', x: spot.x, z: spot.z, seed, heading, herd });
    }
    herd++;
  }
}

/**
 * Perchoirs possibles : arbres et champignons à distance de la voie (près d'elle si le chunk
 * en a une, pour qu'on les voie), et jamais retirés par la qualité adaptative.
 */
function findPerches(
  decor: readonly DecorItem[],
  index: TrackIndex,
  trackNearby: boolean,
): DecorItem[] {
  return decor.filter(
    (d) =>
      PERCH_HEIGHT[d.kind] !== undefined &&
      decorKept(d.x, d.z, MIN_DECOR_DENSITY) &&
      !index.nearest(d.x, d.z, AGENT_TRACK_CLEARANCE) &&
      (!trackNearby || index.nearest(d.x, d.z, NEAR_TRACK[1]) !== null),
  );
}

/** Pose `count` agents perchés, un par perchoir (retiré de la liste), tournés vers la voie. */
function perch(
  rng: Rng,
  kind: AgentKind,
  count: number,
  perches: DecorItem[],
  index: TrackIndex,
  out: AgentSpawn[],
  herd: number,
): void {
  const pose = newPose();
  for (let i = 0; i < count && perches.length > 0; i++) {
    const item = perches.splice(rng.int(0, perches.length - 1), 1)[0] as DecorItem;
    const hit = index.nearestAny(item.x, item.z);
    let heading: number | undefined;
    if (hit) {
      hit.segment.sample(hit.u, pose);
      heading = Math.atan2(-(pose.z - item.z), pose.x - item.x);
    }
    out.push({
      kind,
      x: item.x,
      z: item.z,
      y: item.y + (PERCH_HEIGHT[item.kind] as number) * item.scale,
      seed: Math.floor(rng.next() * 0x7fffffff),
      herd,
      ...(heading === undefined ? {} : { heading }),
    });
  }
}

function findSpot(
  rng: Rng,
  x0: number,
  z0: number,
  field: TerrainField,
  index: TrackIndex,
  nearby: readonly Segment[],
  habitat: Habitat,
): { x: number; z: number } | null {
  const pose = { x: 0, z: 0, heading: 0 };
  for (let i = 0; i < PLACE_TRIES; i++) {
    let x: number;
    let z: number;
    if (nearby.length > 0) {
      // À côté d'un point de voie, d'un côté ou de l'autre.
      const seg = rng.pick(nearby);
      seg.sample(rng.range(0, seg.length), pose);
      const side = (rng.chance(0.5) ? 1 : -1) * rng.range(...NEAR_TRACK);
      x = pose.x - Math.sin(pose.heading) * side;
      z = pose.z - Math.cos(pose.heading) * side;
    } else {
      x = x0 + rng.range(4, CHUNK_SIZE - 4);
      z = z0 + rng.range(4, CHUNK_SIZE - 4);
    }
    // Chaque agent appartient au chunk où il naît (il disparaît avec lui).
    if (x < x0 + 3 || x > x0 + CHUNK_SIZE - 3 || z < z0 + 3 || z > z0 + CHUNK_SIZE - 3) continue;
    if (index.nearest(x, z, AGENT_TRACK_CLEARANCE)) continue;
    if (!field.clearOfCourses(x, z, GROUP_SPREAD + 1)) continue;
    if (!field.clearOfStations(x, z, GROUP_SPREAD + 1)) continue;
    if (!clearOfHarbour(index, x, z, GROUP_SPREAD + 1)) continue;
    if (!habitatAllows(field, habitat, x, z)) continue;
    return { x, z };
  }
  return null;
}
