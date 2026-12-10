import { Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createRng } from '../../../src/core/Rng';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import type { Phase } from '../../../src/sky/DayNightCycle';
import { lineSegment, newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import type { TrainConfig } from '../../../src/train/catalog';
import { Consist } from '../../../src/train/Consist';
import { Train } from '../../../src/train/Train';
import { RollingStock } from '../../../src/models/RollingStock';
import { TOY_WAGON_BALLOONS } from '../../../src/models/vehicles';
import { TRACK_TOP_Y } from '../../../src/track/trackMesh';
import { TrainBalloons } from '../../../src/train/TrainBalloons';
import { FLOWER_STEP } from '../../../src/wagons/tank';
import type { StationNews } from '../../../src/wagons/toys';
import {
  FIRST_WATERING,
  SPRAY_SECONDS,
  TOY_BALLOONS,
  type Quiet,
} from '../../../src/wagons/WagonEvents';
import type { BiomeId } from '../../../src/world/biomeIds';
import { CrossingCarsView } from '../../../src/world/CrossingCarsView';
import { FlowerView } from '../../../src/world/FlowerView';
import { SprayView } from '../../../src/world/SprayView';
import { ToyBalloonsView } from '../../../src/world/ToyBalloonsView';
import { vehicleCenterS } from '../../../src/world/wagonPose';
import { WorldWagons } from '../../../src/world/WorldWagons';
import { crossingTrack } from '../world/crossingTrack';

const STEP = 1 / 60;
const LOCO = { length: 4.4, bogieInset: 0.8 };
const WAGON = { length: 3.8, bogieInset: 0.7 };

/** Une voie générée (virages, pièces spéciales), le train à 80 m. */
function generated(): { path: TrackPath; frontS: number } {
  const gen = new TrackGenerator(createRng(5));
  const path = new TrackPath();
  for (let i = 0; i < 200; i++) path.append(gen.next());
  return { path, frontS: 80 };
}

/** Voie droite vers +X (toute en pont si demandé), le train à 40 m. */
function straight(feature?: 'bridge'): { path: TrackPath; frontS: number } {
  const path = new TrackPath();
  const meta = { piece: 'S', index: 0, ...(feature ? { feature } : {}) } as const;
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 3000, meta));
  return { path, frontS: 40 };
}

function scene(config: TrainConfig, quiet: Quiet = false, track = generated()) {
  const { path } = track;
  const consist = new Consist([LOCO, ...config.wagons.map(() => WAGON)], 0.6);
  const train = new Train(path, consist, track.frontS);
  const crowd = new AgentCrowd(() => 0);
  // Ce que le monde dit aux wagons : on le change en cours de test.
  const world = { quiet, pouring: false, phase: 'day' as Phase, biome: 'countryside' as BiomeId };
  // Cris de la bête du pré, et ceux du wagon (« wagon: », jamais refusés par le chœur).
  const cries: string[] = [];
  const hops: number[] = [];
  const horns: string[] = [];
  const sprays: number[] = [];
  const origin = new FloatingOrigin();
  const material = new MeshStandardMaterial();
  const crossingCars = new CrossingCarsView(createRng(2), origin, material);
  const flowers = new FlowerView(origin, material);
  const lollipops = new FlowerView(origin, material);
  const spray = new SprayView(origin, material);
  const toyBalloons = new ToyBalloonsView(origin, material);
  // Les ballons lâchés : point de départ et couleur.
  const released: { x: number; y: number; z: number; tint: string }[] = [];
  const release = toyBalloons.release.bind(toyBalloons);
  toyBalloons.release = (x, y, z, heading, side, speed, tint) => {
    released.push({ x, y, z, tint });
    release(x, y, z, heading, side, speed, tint);
  };
  // Les ballons posés sur les wagons de jouets.
  const onWagons = new TrainBalloons(new RollingStock().models(config), material);
  // Les gares : les nouvelles du pas, et les quais qui ont sauté de joie.
  const cheered: Segment[] = [];
  const stations = { news: [] as StationNews[], cheer: (seg: Segment) => cheered.push(seg) };
  const wagons = new WorldWagons(createRng(1), {
    path,
    crowd,
    scenery: { crossingCars, flowers, lollipops, spray, toyBalloons, flowerGround: () => 0 },
    stations: () => stations,
    cycle: {
      get phase() {
        return world.phase;
      },
    },
    train: () => train,
    trainView: () => ({
      hop: (v) => hops.push(v),
      popBalloons: (v, count) => onWagons.pop(v, count),
    }),
    config: () => config,
    quiet: () => world.quiet,
    pouring: () => world.pouring,
    biome: () => world.biome,
    animal: (s, wagon) => cries.push(wagon ? `wagon:${s}` : s),
    horn: (voice) => horns.push(voice),
    spray: (seconds) => sprays.push(seconds),
  });
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      train.update(STEP);
      crowd.update(STEP, false);
      wagons.fixedUpdate(STEP);
      crossingCars.update(STEP);
      flowers.update(STEP);
      spray.update(STEP);
      toyBalloons.update(STEP);
      stations.news.length = 0;
    }
  };
  return {
    path,
    train,
    crowd,
    world,
    cries,
    hops,
    horns,
    sprays,
    crossingCars,
    flowers,
    lollipops,
    spray,
    toyBalloons,
    released,
    onWagons,
    stations,
    cheered,
    wagons,
    run,
  };
}

/** Voie droite avec un passage à niveau de 16 à 24 m (rang 1), ses voitures posées. */
function crossingScene(config: TrainConfig) {
  const { seg, courses, segments } = crossingTrack(0, 1);
  const path = new TrackPath();
  for (const s of segments) path.append(s);
  const last = segments.at(-1)!;
  path.append(lineSegment(last.end, 300, { piece: 'S', index: 3, startS: 40 }));
  const s = scene(config, false, { path, frontS: 10 });
  s.crossingCars.add(seg, courses, () => 0);
  s.train.speedController.drive(6);
  return s;
}

const cars: TrainConfig = {
  loco: 'diesel',
  wagons: [
    { kind: 'logs', color: 'sun' },
    { kind: 'cars', color: 'sky' },
  ],
};

const cattle: TrainConfig = { loco: 'steam', wagons: [{ kind: 'cattle', color: 'sky' }] };

describe('WorldWagons — le wagon bétail dans le monde (addendum 0.3 §8)', () => {
  it('au sifflet, une vache a crié : le wagon répond « Meuh ! Bêê ! » et saute', () => {
    const s = scene(cattle);
    s.run(STEP);
    s.wagons.heard([{ kind: 'chicken', x: 0, z: 0 }]);
    s.run(3);
    expect(s.cries).toEqual([]);
    s.wagons.heard([{ kind: 'cow', x: 0, z: 0 }]);
    s.run(3);
    expect(s.cries).toEqual(['wagon:moo', 'wagon:baa']);
    expect(s.hops).toEqual([1, 1]);
  });

  it('deux wagons bétail : tous deux répondent et sautent, l’un après l’autre (18 nov.)', () => {
    const s = scene({
      loco: 'steam',
      wagons: [
        { kind: 'cattle', color: 'sky' },
        { kind: 'cattle', color: 'sun' },
      ],
    });
    s.run(STEP);
    s.wagons.heard([{ kind: 'cow', x: 0, z: 0 }]);
    s.run(4);
    expect(s.hops).toEqual([1, 1, 2, 2]);
    expect(s.cries).toEqual(['wagon:moo', 'wagon:baa', 'wagon:moo', 'wagon:baa']);
  });

  it('au passage, la bête du pré appelle, se tourne vers le wagon, puis il lui répond', () => {
    const s = scene(cattle);
    s.train.speedController.drive(6);
    s.run(1);
    // Une chèvre au bord du pré, 12 m à gauche du wagon (qui avance de 6 m/s).
    const at = s.path.sample(s.train.frontS - 4.4 - 0.6 - 1.9 + 3, newPose());
    const x = at.x - 12 * Math.sin(at.heading);
    const z = at.z - 12 * Math.cos(at.heading);
    s.crowd.add('pré', [{ kind: 'goat', x, z, seed: 2 }]);
    s.run(1);
    expect(s.cries).toEqual(['bleat']);
    const goat = [...s.crowd.agents()][0]!.agent;
    expect(goat.state).toBe('react');
    s.run(2.5);
    expect(s.cries).toEqual(['bleat', 'wagon:moo', 'wagon:baa']);
    expect(s.hops).toEqual([1, 1]);
  });

  it('à l’arrêt, sans wagon bétail ou au calme : personne ne salue', () => {
    const still = scene(cattle);
    const spot = still.path.sample(still.train.frontS - 7, newPose());
    still.crowd.add('pré', [{ kind: 'cow', x: spot.x, z: spot.z + 12, seed: 2 }]);
    still.run(3);
    expect(still.cries).toEqual([]);

    const none = scene({ loco: 'steam', wagons: [{ kind: 'logs', color: 'sky' }] });
    none.wagons.heard([{ kind: 'cow', x: 0, z: 0 }]);
    none.run(3);
    expect(none.cries).toEqual([]);

    const calm = scene(cattle, true);
    calm.run(STEP);
    calm.wagons.heard([{ kind: 'cow', x: 0, z: 0 }]);
    calm.run(3);
    expect(calm.cries).toEqual([]);
  });
});

describe('WorldWagons — le porte-voitures au passage à niveau (addendum 0.3 §8)', () => {
  it('sur le passage, les voitures klaxonnent en sautillant, le wagon répond et saute', () => {
    const s = crossingScene(cars);
    const rest = s.crossingCars.mesh.instanceMatrix.array[13]!;
    let lifted = 0;
    for (let t = 0; t < 6; t += 0.1) {
      s.run(0.1);
      lifted = Math.max(lifted, s.crossingCars.mesh.instanceMatrix.array[13]! - rest);
    }
    expect(s.horns).toEqual(['crossing', 'wagon']);
    expect(lifted).toBeGreaterThan(0.3);
    // Le porte-voitures est le 2e wagon : le véhicule 2.
    expect(s.hops).toEqual([2]);
    // Une seule fois par passage, même en repassant dessus en arrière.
    s.train.speedController.drive(-6);
    s.run(8);
    expect(s.horns).toEqual(['crossing', 'wagon']);
  });

  it('après un recul au-delà du passage, un nouveau passage en avant : ils se répondent encore (0.8.1)', () => {
    const s = crossingScene(cars);
    s.run(6);
    expect(s.horns).toEqual(['crossing', 'wagon']);
    s.train.speedController.drive(-6);
    s.run(8);
    expect(s.horns).toEqual(['crossing', 'wagon']);
    s.train.speedController.drive(6);
    s.run(8);
    expect(s.horns).toEqual(['crossing', 'wagon', 'crossing', 'wagon']);
    expect(s.hops).toEqual([2, 2]);
  });

  it('rien sans porte-voitures, ni quand le cortège occupe le passage', () => {
    const none = crossingScene({ loco: 'diesel', wagons: [{ kind: 'logs', color: 'sun' }] });
    none.run(6);
    expect(none.horns).toEqual([]);

    const convoy = crossingScene(cars);
    convoy.crossingCars.hide(1);
    convoy.run(6);
    expect(convoy.horns).toEqual([]);
    expect(convoy.hops).toEqual([]);
  });
});

const tank: TrainConfig = { loco: 'diesel', wagons: [{ kind: 'tank', color: 'sun' }] };

/** Position de rendu de la i-ème fleur. */
const flowerAt = (view: FlowerView, i: number): Vector3 => {
  const m = new Matrix4();
  view.mesh.getMatrixAt(i, m);
  return new Vector3().setFromMatrixPosition(m);
};

/** La citerne roule à 8 m/s sur une voie droite. */
function tankScene(config = tank, track = straight()) {
  const s = scene(config, false, track);
  s.train.speedController.drive(8);
  return s;
}

describe('WorldWagons — la citerne arrose (addendum 0.3 §9)', () => {
  it('en roulant, le jour, au sec : pschhh, gouttes, puis des fleurs au bord de la voie, derrière elle', () => {
    const s = tankScene();
    s.run(FIRST_WATERING - 1);
    expect(s.sprays).toEqual([]);
    s.run(2);
    expect(s.sprays).toEqual([SPRAY_SECONDS]);
    expect(s.spray.count).toBeGreaterThan(0);
    s.run(SPRAY_SECONDS + 2);
    expect(s.spray.count).toBe(0);
    const rows = Math.floor((8 * (SPRAY_SECONDS - 0.5)) / FLOWER_STEP);
    expect(s.flowers.count).toBeGreaterThanOrEqual(2 * rows);
    // La citerne : le milieu du 1er wagon.
    const tankX = s.train.frontS - 4.4 - 0.6 - 1.9;
    let left = 0;
    for (let i = 0; i < s.flowers.count; i++) {
      const p = flowerAt(s.flowers, i);
      expect(Math.abs(p.z)).toBeGreaterThan(2);
      expect(Math.abs(p.z)).toBeLessThan(4);
      expect(p.x).toBeLessThan(tankX);
      if (p.z < 0) left++;
    }
    // Des deux côtés.
    expect(left).toBe(s.flowers.count / 2);
    expect(s.lollipops.count).toBe(0);
  });

  it('en Bonbons, ce sont de petites sucettes qui poussent (addendum 0.4, jalon E)', () => {
    const s = tankScene();
    s.world.biome = 'candy';
    s.run(FIRST_WATERING + SPRAY_SECONDS + 3);
    expect(s.lollipops.count).toBeGreaterThan(0);
    expect(s.flowers.count).toBe(0);
  });

  it('deux citernes : chacune son jet, à tour de rôle', () => {
    const s = tankScene({
      loco: 'diesel',
      wagons: [
        { kind: 'tank', color: 'sun' },
        { kind: 'logs', color: 'sky' },
        { kind: 'tank', color: 'apple' },
      ],
    });
    s.run(FIRST_WATERING + 2);
    expect(s.sprays).toEqual([SPRAY_SECONDS, SPRAY_SECONDS]);
  });

  it('jamais sous la pluie, hors du plein jour, en ville, à l’arrêt, sur un pont, au calme', () => {
    const variants: ((s: ReturnType<typeof tankScene>) => void)[] = [
      (s) => (s.world.pouring = true),
      (s) => (s.world.phase = 'dusk'),
      (s) => (s.world.biome = 'city'),
      (s) => s.train.speedController.drive(0),
      (s) => (s.world.quiet = true),
      (s) => (s.world.quiet = 'edu'),
    ];
    for (const change of variants) {
      const s = tankScene();
      change(s);
      s.run(FIRST_WATERING + 5);
      expect(s.sprays).toEqual([]);
      expect(s.flowers.count).toBe(0);
    }
    const bridge = tankScene(tank, straight('bridge'));
    bridge.run(FIRST_WATERING + 5);
    expect(bridge.sprays).toEqual([]);
    // Sans citerne, rien non plus.
    const none = tankScene({ loco: 'diesel', wagons: [{ kind: 'logs', color: 'sky' }] });
    none.run(FIRST_WATERING + 5);
    expect(none.sprays).toEqual([]);
  });

  it('pas de jet juste avant un pont : il commencerait pour s’arrêter aussitôt', () => {
    // Même scène, même pas : la citerne est au même endroit quand le jet partirait.
    const probe = tankScene();
    probe.run(FIRST_WATERING + 0.3);
    expect(probe.sprays).toHaveLength(1);
    const tankS = probe.train.frontS - 4.4 - 0.6 - 1.9;
    const path = new TrackPath();
    const before = lineSegment({ x: 0, z: 0, heading: 0 }, tankS + 10, { piece: 'S', index: 0 });
    const bridge = lineSegment(before.end, 50, { piece: 'BRIDGE', index: 1, feature: 'bridge' });
    for (const seg of [before, bridge, lineSegment(bridge.end, 500, { piece: 'S', index: 2 })]) {
      path.append(seg);
    }
    const s = tankScene(tank, { path, frontS: 40 });
    s.run(FIRST_WATERING + 0.3);
    expect(s.sprays).toEqual([]);
  });

  it('une cinématique commence pendant le jet : il s’arrête', () => {
    const s = tankScene();
    s.run(FIRST_WATERING + 1.5);
    s.world.quiet = true;
    s.run(0.1);
    const planted = s.flowers.planted;
    s.run(3);
    expect(s.flowers.planted).toBe(planted);
    expect(s.spray.count).toBe(0);
  });

  it('la pluie commence : le jet s’arrête, les fleurs restent', () => {
    const s = tankScene();
    s.run(FIRST_WATERING + 1.5);
    expect(s.sprays).toHaveLength(1);
    s.world.pouring = true;
    s.run(0.1);
    const planted = s.flowers.planted;
    expect(planted).toBeGreaterThan(0);
    s.run(3);
    expect(s.flowers.planted).toBe(planted);
    expect(s.spray.count).toBe(0);
    expect(s.flowers.count).toBe(planted);
  });
});

const toys: TrainConfig = {
  loco: 'steam',
  wagons: [
    { kind: 'toys', color: 'violet' },
    { kind: 'passenger', color: 'sky' },
    { kind: 'toys', color: 'sun' },
  ],
};

/** Une gare (quai à gauche), et la nouvelle qu'en reçoivent les wagons à ce pas. */
const platform = lineSegment({ x: 60, z: 0, heading: 0 }, 40, {
  piece: 'STATION',
  index: 4,
  feature: 'station',
});
const news = (type: StationNews['type'], seg = platform): StationNews => ({ type, seg, side: 1 });

describe('WorldWagons — le wagon de jouets en gare (addendum 0.3 §9)', () => {
  it('à l’arrêt (moment de la gare) : le quai saute de joie, chaque wagon lâche ses ballons et saute', () => {
    const s = scene(toys, 'edu', straight());
    s.run(STEP);
    s.stations.news.push(news('stop'));
    s.run(2);
    expect(s.cheered).toEqual([platform]);
    expect(s.toyBalloons.count).toBe(2 * TOY_BALLOONS);
    // Les wagons de jouets sont les véhicules 1 et 3.
    expect(s.hops).toEqual([1, 3]);
    // Ce sont les ballons des wagons qui partent, de leur place (voie droite vers +X) : ils n'y
    // sont plus.
    for (const [k, vehicle] of [1, 3].entries()) {
      const center = vehicleCenterS(s.train, vehicle)!;
      TOY_WAGON_BALLOONS.forEach((slot, i) => {
        const b = s.released[k * TOY_BALLOONS + i]!;
        expect(b.tint).toBe(slot.color);
        expect(b.x).toBeCloseTo(center + slot.x, 9);
        expect(b.y).toBeCloseTo(TRACK_TOP_Y + slot.y, 9);
        expect(b.z).toBeCloseTo(slot.z, 9);
      });
      expect(s.onWagons.pop(vehicle, TOY_BALLOONS)).toEqual([]);
    }
    s.run(1);
    // Ils montent, et vers le quai (à gauche : −Z).
    const m = new Matrix4();
    s.toyBalloons.mesh.getMatrixAt(0, m);
    const p = new Vector3().setFromMatrixPosition(m);
    expect(p.y).toBeGreaterThan(4);
    expect(p.z).toBeLessThan(0);
  });

  it('gare passée sans s’arrêter : un seul ballon s’échappe, sans saut ni joie', () => {
    const s = scene(toys, false, straight());
    s.train.speedController.drive(8);
    s.run(1);
    s.stations.news.push(news('pass'));
    s.run(2);
    expect(s.toyBalloons.count).toBe(1);
    expect(s.cheered).toEqual([]);
    expect(s.hops).toEqual([]);
    // Le premier ballon du premier wagon de jouets : il n'y est plus, les deux autres restent.
    expect(s.released.map((b) => b.tint)).toEqual([TOY_WAGON_BALLOONS[0]!.color]);
    expect(s.onWagons.pop(1, TOY_BALLOONS)).toHaveLength(TOY_BALLOONS - 1);
  });

  it('une fois par gare : la même nouvelle ne relâche rien ; une autre gare, si', () => {
    const s = scene(toys, 'edu', straight());
    s.run(STEP);
    s.stations.news.push(news('stop'));
    s.run(3);
    s.stations.news.push(news('stop'));
    s.run(3);
    expect(s.cheered).toHaveLength(1);
    const other = lineSegment({ x: 300, z: 0, heading: 0 }, 40, { piece: 'STATION', index: 9 });
    s.stations.news.push(news('stop', other));
    s.run(1);
    expect(s.cheered).toEqual([platform, other]);
  });

  it('rien sans wagon de jouets, ni au calme (cinématique, fin de session)', () => {
    const none = scene(
      { loco: 'steam', wagons: [{ kind: 'logs', color: 'sky' }] },
      'edu',
      straight(),
    );
    none.run(STEP);
    none.stations.news.push(news('stop'));
    none.run(2);
    expect(none.toyBalloons.count).toBe(0);
    expect(none.cheered).toEqual([]);

    const calm = scene(toys, true, straight());
    calm.run(STEP);
    calm.stations.news.push(news('stop'));
    calm.run(2);
    expect(calm.toyBalloons.count).toBe(0);
    expect(calm.cheered).toEqual([]);
  });
});
