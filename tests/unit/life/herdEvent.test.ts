import { Group, MeshStandardMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createRng } from '../../../src/core/Rng';
import { AgentCrowd, MAX_AGENTS } from '../../../src/life/AgentCrowd';
import type { AgentKind } from '../../../src/life/agentKinds';
import { HerdEvent } from '../../../src/life/events/HerdEvent';
import { StageKit } from '../../../src/life/events/StageKit';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { newPose } from '../../../src/track/segments';
import { newVehiclePose } from '../../../src/train/Consist';
import { BIOMES, type BiomeId } from '../../../src/world/biomeIds';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

const STEP = 1 / 60;

/** L'espèce qui passe quand le copilote appuie sur 🐄 (0.4.1 B4 : cerfs en forêt, chiens en ville). */
const EXPECTED: Record<BiomeId, AgentKind> = {
  countryside: 'cow',
  forest: 'deer',
  mountain: 'goat',
  city: 'dog',
  desert: 'camel',
  sea: 'sheep',
  candy: 'gummyBear',
};

/** Une vraie voie du biome, son terrain, et la mise en scène du troupeau. */
function world(biome: BiomeId, seed: number) {
  const gen = new TrackGenerator(createRng(seed), { biome });
  const index = new TrackIndex();
  const path = new TrackPath();
  for (let i = 0; i < 40; i++) {
    const seg = gen.next(i % 11 === 5 ? { feature: true } : {});
    index.add(seg);
    path.append(seg);
  }
  const field = new TerrainField(createRng(seed + 100), index);
  for (const seg of path.segments) field.addCourses(seg);
  const ground = (x: number, z: number): number => field.surfaceHeightAt(x, z);
  const crowd = new AgentCrowd(ground);
  const loco = newVehiclePose();
  const kit = new StageKit(
    new Group(),
    new MeshStandardMaterial(),
    {
      origin: new FloatingOrigin(),
      path,
      camera: new PerspectiveCamera(),
      loco: () => loco,
      ground,
      isWater: (x, z) => field.isWater(x, z),
      crowd,
      crossingAhead: () => null,
      seaBridgeAhead: () => null,
      featureAt: () => false,
      biome: () => biome,
    },
    { say: () => undefined, animal: () => undefined, seen: () => undefined, bells: () => undefined },
  );
  const herd = new HerdEvent(kit);
  const pose = newPose();
  /** La loco à l'abscisse `s`. */
  const at = (s: number): void => {
    path.sample(s, pose);
    loco.x = pose.x;
    loco.z = pose.z;
    loco.heading = pose.heading;
    loco.centerS = s;
  };
  return { path, crowd, herd, at, field };
}

describe('Action « vache » du copilote : le troupeau du biome (0.4.1 B4)', () => {
  it.each(BIOMES)('%s : six bêtes de l’espèce du biome, hors de l’eau', (biome) => {
    let samples = 0;
    let wet = 0;
    let tries = 0;
    let refused = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { path, crowd, herd, at, field } = world(biome, seed);
      for (let s = path.startS + 60; s < path.endS - 250; s += 90) {
        for (const side of [1, -1] as const) {
          at(s);
          tries++;
          if (!herd.start(side)) {
            refused++;
            continue;
          }
          const herdAgents = [...crowd.agents()];
          expect(herdAgents).toHaveLength(6);
          for (const live of herdAgents) expect(live.agent.kind).toBe(EXPECTED[biome]);
          // Visibles pendant leur traversée : jamais dans l'eau (mer, lac, rivière).
          for (let t = 0; t < 20; t += STEP * 30) {
            for (const live of crowd.agents()) {
              samples++;
              if (field.isWater(live.agent.pose.x, live.agent.pose.z)) wet++;
            }
            crowd.update(STEP * 30, false);
          }
          herd.update(60);
          expect(crowd.count).toBe(0);
        }
      }
    }
    expect(wet, `${wet} relevés dans l'eau sur ${samples}`).toBe(0);
    // En mer, au milieu d'un long pont, aucun pré au sec : pas de troupeau (moins d'une fois
    // sur trois). Ailleurs, toujours.
    if (biome === 'sea') expect(refused / tries).toBeLessThan(1 / 3);
    else expect(refused).toBe(0);
  });

  // Risque du cadrage (§2), non avéré : 85 à 113 agents en jeu (seed 7, qualité 4), plafond 260.
  it('foule pleine : le troupeau ne passe pas', () => {
    const { crowd, herd, at, path } = world('countryside', 1);
    crowd.add(
      'pleine',
      Array.from({ length: MAX_AGENTS }, (_, i) => ({ kind: 'rabbit', x: i, z: 500, seed: i })),
    );
    at(path.startS + 60);
    herd.start(1);
    expect(crowd.count).toBe(MAX_AGENTS);
  });
});
