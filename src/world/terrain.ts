import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import { Color } from 'three';
import type { Rng } from '../core/Rng';
import { biomeWeightsAt, newBiomeWeights, type BiomeWeights } from './biomeBlend';
import { BIOMES, type BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import {
  courseDepth,
  courseDistance,
  coursesFor,
  lastAlong,
  lastWidth,
  nearCourse,
  type Course,
} from './featureCourses';
import { CHUNK_SIZE } from './chunks';
import { harbourGround } from './harbour';
import {
  LAND_FLOOR,
  SEA_Y,
  seaFloor,
  SHORE_MARGIN,
  shoreGround,
  trackDryFactor,
  WATER_FROM,
} from './sea';
import type { TrackHit, TrackIndex } from './TrackIndex';
import type { Segment } from '../track/segments';

/** Cellules par côté de chunk : un sommet tous les 2 m. */
export const TERRAIN_RES = 32;
const STEP = CHUNK_SIZE / TERRAIN_RES;
/** GDD §5.7 : terrain aplati sur ±6 m autour de la voie, puis talus doux. */
export const CORRIDOR_FLAT = 6;
const TALUS_MIN = 10;
const TALUS_MAX = 40;
const TRACK_SEARCH = CORRIDOR_FLAT + TALUS_MAX;
/**
 * Esplanade d'une gare (M5) : sol à hauteur de voie jusqu'à ±16 m le long du quai, pour le quai
 * et le bâtiment ; elle s'élargit puis se rétrécit sur 48 m de part et d'autre (pas de marche).
 */
export const STATION_FLAT = 16;
export const STATION_RAMP = 48;
/** Ni décor ni animaux à moins de 15 m de la voie le long d'un quai. */
export const STATION_CLEAR = 15;
/** Le sol passe juste sous la planche de la voie. */
export const GROUND_UNDER_TRACK = 0.02;
/** Le creusement d'un tracé s'efface entre ces distances d'une autre portion de voie. */
const PROTECT_FROM = 2;
const PROTECT_TO = 6;
/** Écart minimal entre un objet de décor et le bord d'une route ou d'une rivière (m). */
const COURSE_CLEARANCE = 1;
/** Raccord entre le bord d'un tracé creusé et le relief (m). */
const CARVE_FADE_MIN = 8;
const CARVE_FADE_MAX = 40;
/** En mer, l'île sous la voie : à plat sur ±14 m (place d'une maison, de palmiers), puis la plage. */
export const ISLAND_FLAT = 14;
/** Sous un pont de mer, le sol plonge vers le fond sur 16 m depuis chaque culée (moins sur les côtés). */
const BRIDGE_RAMP = 16;
/** Sous un pont, le fond reste 1,5 m sous l'eau près de la voie : aucun îlot ne crève le tablier. */
const UNDER_BRIDGE = SEA_Y - 1.5;

const linear = (hex: string): Color => new Color(hex);
/** La 3e case du damier des Bonbons, et sa taille (m, un multiple de la grille de 2 m). */
const CANDY_BLUE = linear('#8ED0F2');
const CANDY_CELL = 10;
const GRASS = linear('#8FD16A');
const WHEAT = linear('#EBC867');
const MEADOW = linear('#79B94F');
const FURROW = linear('#B98A5C');
const PARK = linear('#8FD16A');
const SNOW = linear('#F4F7FB');
const SAND_RIPPLE = linear('#D28D3E');
/** La mer : turquoise sur les hauts-fonds, bleu franc au large ; le sable pâle de la plage. */
const SHALLOW = linear('#62CBE4');
const DEEP = linear('#2A93D2');
const BEACH = linear('#F3DC92');
/** Au ras de l'eau, le sable mouillé : le rivage passe en douceur du sable au turquoise. */
const WET_SAND = linear('#BFE2C6');
const ISLAND_SHADE = linear('#6FBF4E');

interface GroundColors {
  readonly low: Color;
  readonly high: Color;
}
const GROUND: Readonly<Record<BiomeId, GroundColors>> = Object.fromEntries(
  BIOMES.map((id) => [
    id,
    { low: linear(BIOME_DEFS[id].ground.low), high: linear(BIOME_DEFS[id].ground.high) },
  ]),
) as Record<BiomeId, GroundColors>;

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

/** Hachage entier → [0, 1) (motifs de champs et de pâtés de maisons). */
function hash2(a: number, b: number, salt: number): number {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ salt;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Champ de terrain (GDD §5.7) : relief de bruit simplex seedé, propre à chaque biome, aplati à
 * hauteur de voie sur ±6 m avec un talus doux, couleurs par sommet selon biome et hauteur.
 * Logique pure : même seed + même voie connue ⇒ même terrain.
 */
export class TerrainField {
  private readonly noise: NoiseFunction2D;
  private readonly salt: number;
  private readonly corners = new Map<string, BiomeWeights>();
  private readonly w = newBiomeWeights();
  private readonly color = new Color();
  private readonly courses = new Map<Segment, Course[]>();
  private carving: Course[] = [];
  /** Gares de la voie connue : début et fin (abscisses de lignée). */
  private readonly stations = new Map<Segment, { s0: number; s1: number }>();
  /** Ponts de mer de la voie connue, par abscisse de début et de fin (pour les rabouter). */
  private readonly bridgeByStart = new Map<number, Segment>();
  private readonly bridgeByEnd = new Map<number, Segment>();
  /** Poids de la mer au dernier point calculé par `heightAt` (0 hors de la mer), brut et repoussé. */
  private lastSea = 0;
  private lastWet = 0;

  constructor(
    rng: Rng,
    private readonly index: TrackIndex,
  ) {
    const noiseRng = rng.fork('terrain');
    this.noise = createNoise2D(() => noiseRng.next());
    this.salt = Math.floor(rng.fork('terrain:salt').next() * 0x7fffffff);
  }

  /** Poids des biomes, interpolés entre les coins des chunks (mêmes valeurs aux jointures). */
  biomeWeights(x: number, z: number, out: BiomeWeights): BiomeWeights {
    const fx = x / CHUNK_SIZE;
    const fz = z / CHUNK_SIZE;
    const cx = Math.floor(fx);
    const cz = Math.floor(fz);
    const tx = fx - cx;
    const tz = fz - cz;
    const a = this.corner(cx, cz);
    const b = this.corner(cx + 1, cz);
    const c = this.corner(cx, cz + 1);
    const d = this.corner(cx + 1, cz + 1);
    for (const id of BIOMES) {
      const top = a[id] + (b[id] - a[id]) * tx;
      const bottom = c[id] + (d[id] - c[id]) * tx;
      out[id] = top + (bottom - top) * tz;
    }
    return out;
  }

  /** Hauteur de la voie la plus proche (0 si aucune voie à proximité). */
  trackHeightAt(x: number, z: number): number {
    const hit = this.index.nearest(x, z, TRACK_SEARCH);
    return hit ? hit.segment.heightAt(hit.u) : 0;
  }

  /**
   * Hauteur exacte du terrain en (x, z) : le fond, sous l'eau, en mer (la surface maillée de
   * l'eau est à `SEA_Y`, voir `fillChunk`).
   */
  heightAt(x: number, z: number): number {
    // Le relief d'abord : ses coins interrogent l'index, qui réutilise l'objet `hit`.
    const relief = this.relief(x, z);
    const hit = this.index.nearest(x, z, TRACK_SEARCH);
    const base = this.floored(relief, x, z);
    if (!hit) return shoreGround(this.carve(x, z, base), this.lastWet);
    const ground = hit.segment.heightAt(hit.u) - GROUND_UNDER_TRACK;
    const wet = this.lastWet;
    const station = CORRIDOR_FLAT + (STATION_FLAT - CORRIDOR_FLAT) * this.stationWeight(hit);
    // En mer, le couloir aplati de la voie forme une île assez large pour une maison.
    const flat =
      wet > 0 ? Math.max(station, CORRIDOR_FLAT + (ISLAND_FLAT - CORRIDOR_FLAT) * wet) : station;
    let h = ground;
    if (hit.distance > flat) {
      // Le talus finit avant le rayon de recherche : pas de marche à sa limite.
      const talus = Math.min(
        TALUS_MAX,
        TALUS_MIN + 1.2 * Math.abs(base - ground),
        TRACK_SEARCH - flat,
      );
      h = ground + (base - ground) * smooth((hit.distance - flat) / talus);
    }
    const bridge = this.seaBridgeWeight(hit);
    if (bridge > 0) h += (Math.min(base, this.underBridge(hit.distance)) - h) * bridge;
    return shoreGround(this.carve(x, z, harbourGround(hit, x, z, h)), wet);
  }

  /** Poids de la mer en (x, z), repoussée par une voie trop basse (0 hors de la mer). */
  wetness(x: number, z: number): number {
    const w = this.biomeWeights(x, z, this.w);
    return w.sea === 0 ? 0 : w.sea * this.dryFactor(x, z);
  }

  /**
   * Ce qui reste de la mer en (x, z), repoussée par chaque voie proche trop basse, et pas
   * seulement la plus proche : entre deux branches, l'une basse, l'autre de mer, le poids de la mer
   * ne saute pas d'un sommet à l'autre (0.7 D2, le mur d'eau à l'aiguillage).
   */
  private dryFactor(x: number, z: number): number {
    return this.index.minOver(x, z, TRACK_SEARCH, this.dryAt, 1);
  }

  private readonly dryAt = (seg: Segment, u: number, distance: number): number =>
    trackDryFactor(seg.heightAt(u), distance);

  /** L'eau, ou son bord mouillé : rien de terrestre ne s'y pose (habitat, addendum 0.4). */
  isWater(x: number, z: number): boolean {
    return this.wetness(x, z) >= WATER_FROM && this.heightAt(x, z) < SEA_Y + SHORE_MARGIN;
  }

  /** Enregistre les tracés (rivière, vallée, route) d'une pièce spéciale de la voie connue. */
  addCourses(seg: Segment): void {
    if (!seg.feature || this.courses.has(seg)) return;
    if (seg.feature === 'station') {
      this.stations.set(seg, { s0: seg.startS, s1: seg.startS + seg.length });
    }
    if (seg.feature === 'seaBridge') {
      this.bridgeByStart.set(seg.startS, seg);
      this.bridgeByEnd.set(seg.startS + seg.length, seg);
    }
    const list = coursesFor(seg, this.index);
    this.courses.set(seg, list);
    this.carving = [...this.courses.values()].flat().filter((c) => c.depth > 0);
  }

  removeCourses(seg: Segment): void {
    this.stations.delete(seg);
    if (this.bridgeByStart.get(seg.startS) === seg) this.bridgeByStart.delete(seg.startS);
    const end = seg.startS + seg.length;
    if (this.bridgeByEnd.get(end) === seg) this.bridgeByEnd.delete(end);
    if (!this.courses.delete(seg)) return;
    this.carving = [...this.courses.values()].flat().filter((c) => c.depth > 0);
  }

  coursesOf(seg: Segment): readonly Course[] {
    return this.courses.get(seg) ?? [];
  }

  /**
   * Proximité d'une gare au point de voie `hit` : 1 le long du quai, 0 loin de toute gare, en
   * douceur entre les deux.
   */
  stationWeight(hit: TrackHit): number {
    if (this.stations.size === 0) return 0;
    const s = hit.segment.startS + hit.u;
    let w = 0;
    for (const st of this.stations.values()) {
      const d = s < st.s0 ? st.s0 - s : s > st.s1 ? s - st.s1 : 0;
      if (d < STATION_RAMP) w = Math.max(w, 1 - smooth(d / STATION_RAMP));
    }
    return w;
  }

  /**
   * Sous un pont de mer (raboutés compris) : 0 aux culées, 1 à 16 m d'elles (moins loin sur les
   * côtés : le bout de l'île s'arrondit). 0 ailleurs.
   */
  private seaBridgeWeight(hit: TrackHit): number {
    const seg = hit.segment;
    if (seg.feature !== 'seaBridge') return 0;
    let s0 = seg.startS;
    let s1 = seg.startS + seg.length;
    for (let p = this.bridgeByEnd.get(s0); p; p = this.bridgeByEnd.get(s0)) s0 = p.startS;
    for (let n = this.bridgeByStart.get(s1); n; n = this.bridgeByStart.get(s1)) {
      s1 = n.startS + n.length;
    }
    const s = seg.startS + hit.u;
    const ramp = BRIDGE_RAMP * (1 - 0.6 * smooth(hit.distance / ISLAND_FLAT));
    return smooth(Math.min(s - s0, s1 - s) / ramp);
  }

  /** Plus haut fond permis près d'un pont de mer (sans limite au-delà de 38 m de la voie). */
  private underBridge(distance: number): number {
    return UNDER_BRIDGE + 30 * smooth((distance - 8) / 30);
  }

  /** Un objet de rayon `radius` posé en (x, z) reste-t-il hors de l'esplanade d'une gare ? */
  clearOfStations(x: number, z: number, radius: number): boolean {
    if (this.stations.size === 0) return true;
    const hit = this.index.nearest(x, z, STATION_CLEAR + radius);
    return !hit || hit.distance > STATION_CLEAR * this.stationWeight(hit) + radius;
  }

  /** Un objet de rayon `radius` posé en (x, z) reste-t-il hors des routes et des rivières ? */
  clearOfCourses(x: number, z: number, radius: number): boolean {
    for (const list of this.courses.values()) {
      for (const c of list) {
        if (c.kind === 'valley') continue;
        // La boîte englobante compte déjà le plus large (lac) ; puis la largeur à cet endroit.
        const clear = radius + COURSE_CLEARANCE;
        if (!nearCourse(c, x, z, clear)) continue;
        if (courseDistance(c, x, z) < lastWidth + clear) return false;
      }
    }
    return true;
  }

  /**
   * Creuse la rivière ou la vallée : fond plat, berges douces jusqu'au niveau de la voie, puis
   * raccord progressif avec le relief (d'autant plus long que le relief est haut). Le sol ne
   * fait que descendre, et le creusement s'efface contre toute autre portion de voie.
   */
  private carve(x: number, z: number, h: number): number {
    for (const c of this.carving) {
      if (!nearCourse(c, x, z, CARVE_FADE_MAX)) continue;
      const d = courseDistance(c, x, z);
      const depth = courseDepth(c, lastAlong);
      // Demi-largeur du fond à cet endroit (plus large dans le lac où finit une rivière).
      const half = lastWidth;
      const target = c.y - GROUND_UNDER_TRACK - depth + depth * smooth((d - half) / c.bank);
      const cut = h - target;
      if (cut <= 0) continue;
      const fade = Math.min(CARVE_FADE_MAX, Math.max(CARVE_FADE_MIN, 1.3 * cut));
      const weight = 1 - smooth((d - half - c.bank) / fade);
      if (weight <= 0) continue;
      const other = this.index.nearest(x, z, PROTECT_TO, c.segment);
      const keep = other
        ? smooth((other.distance - PROTECT_FROM) / (PROTECT_TO - PROTECT_FROM))
        : 1;
      h -= cut * weight * keep;
    }
    return h;
  }

  /** Hauteur de la surface maillée (interpolée entre les sommets de la grille de 2 m). */
  surfaceHeightAt(x: number, z: number): number {
    const gx = Math.floor(x / STEP) * STEP;
    const gz = Math.floor(z / STEP) * STEP;
    const tx = (x - gx) / STEP;
    const tz = (z - gz) / STEP;
    const h00 = this.heightAt(gx, gz);
    const h10 = this.heightAt(gx + STEP, gz);
    const h01 = this.heightAt(gx, gz + STEP);
    const h11 = this.heightAt(gx + STEP, gz + STEP);
    const top = h00 + (h10 - h00) * tx;
    const bottom = h01 + (h11 - h01) * tx;
    return top + (bottom - top) * tz;
  }

  /**
   * Remplit les hauteurs et couleurs (linéaires) des (RES + 1)² sommets d'un chunk. En mer, le
   * sommet dont le fond passe sous l'eau est posé à `SEA_Y` et peint en bleu : l'eau.
   */
  fillChunk(cx: number, cz: number, heights: Float32Array, colors: Float32Array): void {
    let k = 0;
    for (let j = 0; j <= TERRAIN_RES; j++) {
      for (let i = 0; i <= TERRAIN_RES; i++) {
        const x = cx * CHUNK_SIZE + i * STEP;
        const z = cz * CHUNK_SIZE + j * STEP;
        const h = this.heightAt(x, z);
        const wet = this.lastWet;
        if (wet >= WATER_FROM && h < SEA_Y) {
          heights[k] = SEA_Y;
          this.waterColor(SEA_Y - h, this.color);
        } else {
          heights[k] = h;
          this.groundColor(x, z, h, this.color);
          // La plage : du sable du bord de l'eau jusqu'à 1,3 m au-dessus.
          if (wet > 0) this.color.lerp(BEACH, Math.min(1, wet / WATER_FROM) * this.beach(h));
        }
        colors[k * 3] = this.color.r;
        colors[k * 3 + 1] = this.color.g;
        colors[k * 3 + 2] = this.color.b;
        k++;
      }
    }
  }

  /** Libère le cache des coins (appelé quand il grossit trop). */
  trimCache(max = 20_000): void {
    if (this.corners.size > max) this.corners.clear();
  }

  /** L'eau selon sa profondeur : sable mouillé au bord, turquoise, puis bleu franc au large. */
  private waterColor(depth: number, out: Color): Color {
    out.copy(WET_SAND).lerp(SHALLOW, smooth(depth / 0.7));
    return out.lerp(DEEP, smooth((depth - 0.7) / 2.5));
  }

  /** Part de sable sur la plage, selon la hauteur au-dessus de l'eau. */
  private beach(h: number): number {
    return smooth((SEA_Y + 1.3 - h) / 0.9);
  }

  /** Relief de bruit des biomes en (x, z), sans plancher ; retient le poids de la mer (`lastSea`). */
  private relief(x: number, z: number): number {
    const w = this.biomeWeights(x, z, this.w);
    let h = 0;
    for (const id of BIOMES) {
      const weight = w[id];
      if (weight === 0) continue;
      const t = BIOME_DEFS[id].terrain;
      if (t.amplitude === 0) continue;
      const sx = x / t.scale;
      const sz = z / t.scale;
      const n =
        0.62 * this.noise(sx, sz) +
        0.26 * this.noise(sx * 2.1 + 17.3, sz * 2.1 - 4.1) +
        0.12 * this.noise(sx * 4.3 - 9.7, sz * 4.3 + 31.2);
      // Collines plutôt que creux : relief décalé vers le haut.
      h += weight * t.amplitude * (0.35 + 0.65 * n);
      // La mer : un fond, d'où émergent des îlots.
      if (t.base !== undefined) h += weight * t.base;
    }
    this.lastSea = w.sea;
    return h;
  }

  /**
   * Relief loin de la voie : fonds de vallée aplatis à −1 m (le sol de repli est plus bas, voir
   * Environment) ; en mer, le fond descend vers −6 m. Retient le poids de la mer (`lastWet`),
   * repoussée par les voies trop basses (`dryFactor`).
   */
  private floored(relief: number, x: number, z: number): number {
    const sea = this.lastSea;
    this.lastWet = sea === 0 ? 0 : sea * this.dryFactor(x, z);
    return Math.max(this.lastWet > 0 ? seaFloor(this.lastWet) : LAND_FLOOR, relief);
  }

  private corner(cx: number, cz: number): BiomeWeights {
    const key = `${cx},${cz}`;
    let w = this.corners.get(key);
    if (!w) {
      w = newBiomeWeights();
      const hit = this.index.nearestAny(cx * CHUNK_SIZE, cz * CHUNK_SIZE);
      if (hit) biomeWeightsAt(hit.segment, hit.u, w);
      else w.countryside = 1;
      this.corners.set(key, w);
    }
    return w;
  }

  private groundColor(x: number, z: number, h: number, out: Color): Color {
    const w = this.biomeWeights(x, z, this.w);
    const nearTrack = this.index.nearest(x, z, 9) !== null;
    out.setRGB(0, 0, 0);
    for (const id of BIOMES) {
      const weight = w[id];
      if (weight === 0) continue;
      const c = this.patternColor(id, x, z, h, nearTrack);
      out.r += c.r * weight;
      out.g += c.g * weight;
      out.b += c.b * weight;
    }
    return out;
  }

  private readonly tmp = new Color();

  private patternColor(id: BiomeId, x: number, z: number, h: number, nearTrack: boolean): Color {
    const g = GROUND[id];
    const c = this.tmp;
    switch (BIOME_DEFS[id].ground.pattern) {
      case 'fields': {
        if (nearTrack) return c.copy(GRASS);
        const r = hash2(Math.floor(x / 24), Math.floor(z / 24), this.salt);
        return c.copy(r < 0.42 ? GRASS : r < 0.66 ? WHEAT : r < 0.86 ? MEADOW : FURROW);
      }
      case 'forest':
        return c.copy(g.low).lerp(g.high, smooth(0.5 + 0.5 * this.noise(x / 14, z / 14)));
      case 'mountain': {
        c.copy(g.low).lerp(g.high, smooth((h - 2) / 6));
        const snow = BIOME_DEFS[id].terrain.snowLine ?? Infinity;
        return c.lerp(SNOW, smooth((h - snow + 1) / 2));
      }
      case 'city': {
        if (nearTrack) return c.copy(g.low);
        const r = hash2(Math.floor(x / 20), Math.floor(z / 20), this.salt ^ 0x5bd1e995);
        return c
          .copy(r < 0.3 ? PARK : g.low)
          .lerp(g.high, 0.3 * hash2(Math.floor(x / 4), Math.floor(z / 4), this.salt));
      }
      case 'dunes': {
        // Crêtes claires, creux plus orangés, et des rides de sable (≈ 9 m : la grille en a 2).
        c.copy(g.low).lerp(g.high, smooth(0.25 + h / 5));
        const ripple = Math.sin((x * 0.83 + z * 0.56) / 1.4 + 4 * this.noise(x / 45, z / 45));
        return ripple > 0 ? c.lerp(SAND_RIPPLE, 0.32 * ripple * ripple) : c;
      }
      case 'sea':
        // L'herbe des îles, en taches douces ; le sable du rivage vient par-dessus (`beach`).
        return c
          .copy(g.high)
          .lerp(ISLAND_SHADE, 0.45 * smooth(0.5 + 0.5 * this.noise(x / 16, z / 16)));
      case 'candy': {
        // Damier pastel (image de référence) : rose, jaune et bleu ciel, en cycle de trois, si bien
        // que deux cases voisines n'ont jamais la même couleur. Cases alignées sur la grille du
        // terrain : des bords droits (en losanges, ils feraient des escaliers).
        const u = Math.floor(x / CANDY_CELL);
        const v = Math.floor(z / CANDY_CELL);
        const k = (((u + 2 * v) % 3) + 3) % 3;
        return c.copy(k === 0 ? g.low : k === 1 ? g.high : CANDY_BLUE);
      }
    }
  }
}
