import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  challengeColor,
  challengeHouseSpot,
  HOUSE_AHEAD,
  HOUSE_KIND,
  HOUSE_RADIUS,
  HOUSE_SIDE,
  type DecorSpot,
  type HouseQuery,
} from '../../../src/edu/challengeTarget';
import { spawnChunkAgents } from '../../../src/life/population';
import { newPose } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { BIOMES, type BiomeId } from '../../../src/world/biomeIds';
import { decorAllowed, placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { houseColor, vocalName } from '../../../src/world/houseColors';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/** Un monde comme en jeu : voie, pièces spéciales, relief, décor et animaux des chunks voisins. */
function world(seed: number, biome: BiomeId) {
  const rng = createRng(seed);
  const gen = new TrackGenerator(rng.fork('track'), { biome });
  const path = new TrackPath();
  const index = new TrackIndex();
  const field = new TerrainField(rng, index);
  while (path.endS < 1500) {
    const seg = gen.next({ feature: true });
    path.append(seg);
    index.add(seg);
  }
  for (const seg of path.segments) field.addCourses(seg);
  const decorRng = rng.fork('decor');
  const agentRng = rng.fork('agents');
  const decor: DecorSpot[] = [];
  const agents: { x: number; z: number }[] = [];
  const seen = new Set<string>();
  for (const seg of path.segments) {
    for (const p of [seg.start, seg.end]) {
      const cx = Math.floor(p.x / CHUNK_SIZE);
      const cz = Math.floor(p.z / CHUNK_SIZE);
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (let j = cz - 1; j <= cz + 1; j++) {
          if (seen.has(`${i},${j}`)) continue;
          seen.add(`${i},${j}`);
          const items = placeChunkDecor(decorRng, i, j, field, index);
          for (const item of items) decor.push({ ...item, id: decor.length });
          agents.push(...spawnChunkAgents(agentRng, i, j, field, index, items));
        }
      }
    }
  }
  return {
    path,
    index,
    field,
    decor,
    agents,
    ground: (x: number, z: number) => field.surfaceHeightAt(x, z),
    buildable: (x: number, z: number, r: number) => decorAllowed(field, index, x, z, r),
  };
}

/** Coins du socle de la maison (4,6 × 3,6 m, débord compris), en coordonnées du monde. */
function footprint(x: number, z: number, rotation: number): [number, number][] {
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  return [
    [2.44, 1.94],
    [2.44, -1.94],
    [-2.44, 1.94],
    [-2.44, -1.94],
  ].map(([lx, lz]) => [x + lx! * c + lz! * s, z - lx! * s + lz! * c]);
}

describe('Défi « Où est… ? » : une maison neuve, tout près de la voie (retour de test sur B1)', () => {
  it('1 000 défis : la maison se pose à 10 m de la voie, sur un sol libre, plat et dégagé', () => {
    let challenges = 0;
    let found = 0;
    const perBiome: Record<string, number> = {};
    const tries: Record<string, number> = {};
    const drops: number[] = [];
    const pose = newPose();
    for (let seed = 1; challenges < 1000; seed++) {
      const biome = BIOMES[seed % BIOMES.length] as BiomeId;
      const w = world(seed, biome);
      for (
        let front = 40;
        front + HOUSE_AHEAD[1] < w.path.endS && challenges < 1000;
        front += 110
      ) {
        challenges++;
        tries[biome] = (tries[biome] ?? 0) + 1;
        const spot = challengeHouseSpot({ ...w, front, rng: createRng(seed * 1000 + front) });
        if (!spot) continue;
        found++;
        perBiome[biome] = (perBiome[biome] ?? 0) + 1;
        const where = `seed ${seed}, front ${front}`;
        // Devant le train, à 10 m de l'axe de la voie : immanquable.
        expect(spot.s - front, where).toBeGreaterThanOrEqual(HOUSE_AHEAD[0]);
        expect(spot.s - front, where).toBeLessThanOrEqual(HOUSE_AHEAD[1]);
        w.path.sample(spot.s, pose);
        expect(Math.hypot(spot.x - pose.x, spot.z - pose.z), where).toBeCloseTo(HOUSE_SIDE, 3);
        // Sa porte (+X du modèle) regarde la voie.
        const facing =
          (Math.cos(spot.rotation) * (pose.x - spot.x) -
            Math.sin(spot.rotation) * (pose.z - spot.z)) /
          HOUSE_SIDE;
        expect(facing, where).toBeGreaterThan(0.99);
        // Ni sur une autre voie, une route, une rivière, un lac ou une gare ; ni sur un animal.
        expect(decorAllowed(w.field, w.index, spot.x, spot.z, HOUSE_RADIUS), where).toBe(true);
        for (const a of w.agents) {
          expect(Math.hypot(a.x - spot.x, a.z - spot.z), where).toBeGreaterThan(HOUSE_RADIUS);
        }
        // Ni enterrée ni perchée : le sol de son emprise reste entre le haut et le bas du socle.
        let drop = 0;
        for (const [x, z] of footprint(spot.x, spot.z, spot.rotation)) {
          const h = w.ground(x, z);
          expect(h - spot.y, where).toBeLessThanOrEqual(0.35);
          expect(spot.y - h, where).toBeLessThanOrEqual(2);
          drop = Math.max(drop, spot.y - h);
        }
        drops.push(drop);
      }
    }
    expect(challenges).toBe(1000);
    // La plus plate d'abord : 9 maisons sur 10 montrent moins de 1 m de socle (0,87 m à
    // l'écriture du test, médiane 0,10 m).
    drops.sort((a, b) => a - b);
    expect(drops[Math.floor(0.9 * drops.length)]).toBeLessThanOrEqual(1);
    // Toujours une place, ou presque (1 000 sur 1 000 à l'écriture du test) : sans place, le
    // moment devient un ballon-lettre et le bouton du copilote semble ne rien faire.
    expect(found / challenges).toBeGreaterThanOrEqual(0.99);
    for (const biome of BIOMES) {
      expect((perBiome[biome] ?? 0) / (tries[biome] ?? 1), biome).toBeGreaterThanOrEqual(0.98);
    }
  }, 120_000);

  it('ni derrière une butte, ni sur une pente raide, ni sur un animal, ni hors du terrain libre', () => {
    const gen = new TrackGenerator(createRng(1));
    const path = new TrackPath();
    for (let i = 0; i < 40; i++) {
      path.append(gen.next({ force: { piece: 'STRAIGHT_16', kind: 'line', length: 16 } }));
    }
    // Voie droite le long de +X, à plat.
    const flat: HouseQuery = {
      path,
      front: 10,
      rng: createRng(3),
      ground: () => 0,
      buildable: () => true,
      agents: [],
    };
    const spot = challengeHouseSpot(flat);
    expect(spot).not.toBeNull();
    expect(spot!.s).toBeGreaterThanOrEqual(10 + HOUSE_AHEAD[0]);
    expect(Math.abs(spot!.z)).toBeCloseTo(HOUSE_SIDE, 3);
    expect(spot!.y).toBeCloseTo(0, 3);
    // Une butte entre la voie et la maison, des deux côtés : on ne la verrait pas.
    const ridge = (_x: number, z: number): number => (Math.abs(z) > 4 && Math.abs(z) < 7 ? 10 : 0);
    expect(challengeHouseSpot({ ...flat, ground: ridge })).toBeNull();
    // Une pente raide sous la maison.
    expect(challengeHouseSpot({ ...flat, ground: (_x, z) => Math.abs(z) })).toBeNull();
    // Le monde refuse partout (autre voie, route, rivière, gare).
    expect(challengeHouseSpot({ ...flat, buildable: () => false })).toBeNull();
    // Un animal à chaque place possible.
    const herd = [];
    for (let x = 0; x < 640; x += 3) herd.push({ x, z: HOUSE_SIDE }, { x, z: -HOUSE_SIDE });
    expect(challengeHouseSpot({ ...flat, agents: herd })).toBeNull();
    // Une pente douce tout près, du plat plus loin : elle va sur le plat (moins de socle visible).
    const slope = (x: number, z: number): number => (x < 200 ? 0.3 * Math.abs(z) : 0);
    expect(challengeHouseSpot({ ...flat, ground: slope })!.x).toBeGreaterThan(200);
    // Un animal seulement là où elle se posait : elle se pose ailleurs.
    const moved = challengeHouseSpot({ ...flat, agents: [{ x: spot!.x, z: spot!.z }] });
    expect(moved).not.toBeNull();
    expect(Math.hypot(moved!.x - spot!.x, moved!.z - spot!.z)).toBeGreaterThan(HOUSE_RADIUS);
  });

  it('la couleur demandée n’est celle d’aucun bâtiment voisin (une seule bonne réponse)', () => {
    const house = { id: 99, x: 0, z: 10 };
    const near = (id: number, tint: number): DecorSpot => ({
      id,
      kind: 'building',
      x: 30,
      y: 0,
      z: 30,
      tint,
    });
    // Immeubles pastel bleu, jaune, vert, violet, orange autour : reste le rouge.
    const decor = [0.2, 0.35, 0.5, 0.7, 0.85].map((t, i) => near(i, t));
    expect(new Set(decor.map((d) => houseColor(d.kind, d.tint))).size).toBe(5);
    for (let k = 0; k < 20; k++) {
      expect(challengeColor(house, decor, createRng(k))).toBe('tomato');
    }
    // La maison du défi s'appelle « la maison ».
    expect(vocalName(HOUSE_KIND)).toBe('house');
  });
});
