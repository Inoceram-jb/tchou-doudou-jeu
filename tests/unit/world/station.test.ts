import { Group, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { LetterAlbum } from '../../../src/edu/LetterAlbum';
import { FLAG_OUTLINE, MASTER_ARM, STATION_LAYOUT } from '../../../src/models/station';
import {
  berthFront,
  CHEER,
  cheerJump,
  FLAG_SECONDS,
  flagPose,
  passengerX,
  planStation,
  STATION_PEOPLE,
  STATION_VIEW,
  StationVisit,
  STOP_ZONE,
  type VisitEvent,
} from '../../../src/world/Station';
import { STATION_FLAT } from '../../../src/world/terrain';

const NAME = 'Basile';
const album = new LetterAlbum(NAME, [], []);

describe('Plan d’une gare (GDD §5.8)', () => {
  it('lettre : moitié celles du prénom, moitié le reste de l’alphabet', () => {
    let inName = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const plan = planStation(createRng(i), 10, album, NAME);
      expect(plan.letter).toMatch(/^[A-Z]$/);
      if (NAME.toUpperCase().includes(plan.letter)) inName++;
    }
    expect(inName / N).toBeGreaterThan(0.45);
    expect(inName / N).toBeLessThan(0.55);
  });

  it('la Gare de {prénom} est rare (≈ 1 sur 6), plus fréquente au début', () => {
    const rate = (ordinal: number): number => {
      let named = 0;
      for (let i = 0; i < 3000; i++) {
        if (planStation(createRng(i), ordinal, album, NAME).named) named++;
      }
      return named / 3000;
    };
    expect(rate(0)).toBeGreaterThan(0.4);
    expect(rate(1)).toBeGreaterThan(rate(10));
    expect(rate(10)).toBeGreaterThan(0.13);
    expect(rate(10)).toBeLessThan(0.2);
  });

  it('1 à 6 passagers, un côté de quai, déterministe', () => {
    const counts = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const p = planStation(createRng(i), 3, album, NAME);
      counts.add(p.passengers);
      expect([1, -1]).toContain(p.side);
    }
    expect([...counts].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(planStation(createRng(8), 3, album, NAME)).toEqual(
      planStation(createRng(8), 3, album, NAME),
    );
  });

  it('prénom sans lettre latine : des lettres de l’alphabet, jamais d’erreur', () => {
    const plan = planStation(createRng(1), 5, new LetterAlbum('李', [], []), '李');
    expect(plan.letter).toMatch(/^[A-Z]$/);
  });

  it('sans prénom, jamais de Gare de {prénom} ; les autres tirages ne bougent pas (0.9)', () => {
    const none = new LetterAlbum('', [], []);
    let wouldBe = 0;
    for (let i = 0; i < 300; i++) {
      const plan = planStation(createRng(i), 0, none, '  ');
      const named = planStation(createRng(i), 0, none, 'Léa');
      expect(plan.named).toBe(false);
      expect({ ...plan, named: named.named }).toEqual(named);
      if (named.named) wouldBe++;
    }
    expect(wouldBe).toBeGreaterThan(100);
  });
});

const S0 = 1000;
const LENGTH = 40;
const STEP = 1 / 60;

/** Un train assez long pour longer tous les passagers là où on l'arrête (m). */
const LONG_TRAIN = 60;

/** Fait avancer la visite ; renvoie les événements avec leur instant. */
function run(
  visit: StationVisit,
  seconds: number,
  front: () => number,
  speed: () => number,
  notch: () => number,
  t0 = 0,
  trainLength = LONG_TRAIN,
): { t: number; e: VisitEvent }[] {
  const out: { t: number; e: VisitEvent }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    for (const e of visit.update(STEP, front(), speed(), notch(), trainLength)) {
      out.push({ t: t0 + t, e });
    }
  }
  return out;
}

/**
 * Le train obéit au rangement : il roule vers la cible à `v` m/s, s'arrête dessus. Renvoie les
 * événements, et où il a fini.
 */
function driveBerth(visit: StationVisit, start: number, trainLength: number, v = 4) {
  let front = start;
  const events: VisitEvent[] = [];
  for (let t = 0; t < 40 && !visit.done; t += STEP) {
    const target = visit.berthTarget;
    const speed = target === null ? 0 : Math.sign(target - front) * v;
    if (target !== null) front += speed * STEP;
    events.push(...visit.update(STEP, front, target === null ? 0 : speed, 0, trainLength));
  }
  return { events, front };
}

describe('Visite d’une gare : s’arrêter au quai fait monter les passagers', () => {
  it('à l’approche, le B du HUD pulse (indice) ; il s’arrête avec le train', () => {
    const v = new StationVisit(S0, LENGTH, 3);
    run(
      v,
      0.1,
      () => S0 - 300,
      () => 8,
      () => 2,
    );
    expect(v.brakeHint).toBe(false);
    const events = run(
      v,
      0.1,
      () => S0 - 100,
      () => 8,
      () => 2,
    );
    expect(events.map((x) => x.e.type)).toEqual(['approach']);
    expect(v.brakeHint).toBe(true);
    run(
      v,
      0.1,
      () => S0 + 20,
      () => 0,
      () => 0,
    );
    expect(v.brakeHint).toBe(false);
  });

  it('arrêt au cran ARRÊT dans la zone de quai : un passager après l’autre, puis le compte', () => {
    const v = new StationVisit(S0, LENGTH, 3);
    run(
      v,
      0.1,
      () => S0 - 100,
      () => 4,
      () => 1,
    );
    const events = run(
      v,
      12,
      () => S0 + 25,
      () => 0,
      () => 0,
    );
    const types = events.map((x) => x.e);
    expect(types).toEqual([
      { type: 'board', n: 1 },
      { type: 'board', n: 2 },
      { type: 'board', n: 3 },
      { type: 'counted', n: 3 },
      { type: 'allAboard' },
      { type: 'depart' },
    ]);
    // Un par un, sans se presser ni traîner.
    const boards = events.filter((x) => x.e.type === 'board').map((x) => x.t);
    expect((boards[1] as number) - (boards[0] as number)).toBeGreaterThan(0.6);
    expect((boards[1] as number) - (boards[0] as number)).toBeLessThan(1.3);
    // Tout est fini en moins de 9 s, même avec 6 passagers.
    const six = new StationVisit(S0, LENGTH, 6);
    const all = run(
      six,
      12,
      () => S0 + 25,
      () => 0,
      () => 0,
    );
    const depart = all.find((x) => x.e.type === 'depart');
    expect(depart?.t).toBeLessThan(9);
  });

  it('pendant la montée, le train attend ; ensuite il est libre', () => {
    const v = new StationVisit(S0, LENGTH, 2);
    run(
      v,
      0.5,
      () => S0 + 25,
      () => 0,
      () => 0,
    );
    expect(v.holding).toBe(true);
    expect(v.boarded).toBe(0);
    run(
      v,
      8,
      () => S0 + 25,
      () => 0,
      () => 0,
    );
    expect(v.holding).toBe(false);
    expect(v.done).toBe(true);
    // Une seule fois par gare.
    expect(
      run(
        v,
        5,
        () => S0 + 25,
        () => 0,
        () => 0,
      ),
    ).toEqual([]);
  });

  it('zone généreuse : un peu avant ou bien après le quai, ça compte aussi', () => {
    for (const front of [S0 + STOP_ZONE[0] + 1, S0 + LENGTH + STOP_ZONE[1] - 1]) {
      const v = new StationVisit(S0, LENGTH, 1);
      const { events } = driveBerth(v, front, 12);
      expect(events.find((e) => e.type === 'board')).toEqual({ type: 'board', n: 1 });
    }
    // Loin du quai : rien.
    const far = new StationVisit(S0, LENGTH, 1);
    expect(
      run(
        far,
        2,
        () => S0 - 60,
        () => 0,
        () => 0,
      ).map((x) => x.e.type),
    ).toEqual(['approach']);
  });

  it('arrêt sans être au cran ARRÊT (en train de freiner) : on attend l’arrêt', () => {
    const v = new StationVisit(S0, LENGTH, 1);
    expect(
      run(
        v,
        1,
        () => S0 + 10,
        () => 0.5,
        () => 1,
      ).some((x) => x.e.type === 'board'),
    ).toBe(false);
  });

  it('sans s’arrêter : les passagers font coucou, aucune pénalité', () => {
    const v = new StationVisit(S0, LENGTH, 4);
    let front = S0 - 130;
    const events = run(
      v,
      25,
      () => (front += 13 * STEP),
      () => 13,
      () => 3,
    );
    expect(events.map((x) => x.e.type)).toEqual(['approach', 'wave']);
    expect(v.brakeHint).toBe(false);
    expect(v.holding).toBe(false);
  });

  it('on peut revenir en arrière jusqu’au quai et s’arrêter : les passagers montent', () => {
    const v = new StationVisit(S0, LENGTH, 2);
    run(
      v,
      0.1,
      () => S0 - 100,
      () => 8,
      () => 2,
    );
    run(
      v,
      0.1,
      () => S0 + LENGTH + 80,
      () => 8,
      () => 2,
    );
    const events = run(
      v,
      2.5,
      () => S0 + 25,
      () => 0,
      () => 0,
    );
    expect(events[0]?.e).toEqual({ type: 'board', n: 1 });
    expect(v.boarded).toBe(2);
  });
});

describe('Le train se range le long des passagers (retour de recette : on doit les voir monter)', () => {
  const center = S0 + LENGTH / 2;

  it('passagers au milieu du quai, tous du même côté du centre selon le côté de la gare', () => {
    for (const count of [1, 3, 6]) {
      const xs = Array.from({ length: count }, (_, i) => passengerX(i, count));
      expect(Math.min(...xs)).toBeGreaterThan(-LENGTH / 2);
      expect(Math.max(...xs)).toBeLessThan(LENGTH / 2);
      for (let i = 1; i < count; i++) expect((xs[i] as number) > (xs[i - 1] as number)).toBe(true);
    }
    const low = new StationVisit(S0, LENGTH, 3, 1).passengerRange;
    const high = new StationVisit(S0, LENGTH, 3, -1).passengerRange;
    expect(low[0]).toBeLessThan(center);
    expect(high[1]).toBeGreaterThan(center);
    expect(low[1] - low[0]).toBeCloseTo(high[1] - high[0], 5);
  });

  it('cible : le train couvre les passagers ; déjà bien placé, il ne bouge pas', () => {
    const [low, high] = new StationVisit(S0, LENGTH, 4, 1).passengerRange;
    // Assez long et déjà le long d'eux : il reste où il est.
    expect(berthFront(high + 5, 30, low, high)).toBe(high + 5);
    // Trop tôt : le nez passe le dernier passager.
    expect(berthFront(S0 - 10, 30, low, high)).toBeCloseTo(high + 1, 5);
    // Trop tard : la queue repasse avant le premier.
    expect(berthFront(S0 + 70, 30, low, high)).toBeCloseTo(low - 1 + 30, 5);
    // Plus court que la file : centré sur elle.
    const short = berthFront(S0 + 60, 2, low, high);
    expect(short - 1).toBeCloseTo((low + high) / 2, 5);
    // Avec des wagons : ce sont eux qui longent les passagers, pas la loco de 8 m.
    const withLoco = berthFront(S0 - 10, 30, low, high, 8);
    expect(withLoco - 8).toBeCloseTo(high + 1, 5);
    // Wagons plus courts que la file : centrés (la loco dépasse devant).
    const fewWagons = berthFront(S0 - 10, 11, low, high, 8);
    expect(fewWagons - 8 - 1.5).toBeCloseTo((low + high) / 2, 5);
  });

  it('arrêté trop tôt : il avance tout seul, le B ne pulse plus, puis les passagers montent', () => {
    const v = new StationVisit(S0, LENGTH, 3, 1);
    const trainLength = 25;
    run(
      v,
      0.1,
      () => S0 - 100,
      () => 8,
      () => 2,
    );
    const start = S0 + STOP_ZONE[0] + 1;
    expect(
      run(
        v,
        0.1,
        () => start,
        () => 0,
        () => 0,
        0,
        trainLength,
      ),
    ).toEqual([]);
    expect(v.brakeHint).toBe(false);
    expect(v.berthTarget).toBeGreaterThan(start);
    expect(v.busy).toBe(true);
    expect(v.holding).toBe(false);
    expect(v.boarded).toBe(0);
    const { events, front } = driveBerth(v, start, trainLength);
    const [low, high] = v.passengerRange;
    expect(front).toBeGreaterThanOrEqual(high);
    expect(front - trainLength).toBeLessThanOrEqual(low);
    expect(events.map((e) => e.type)).toEqual([
      'board',
      'board',
      'board',
      'counted',
      'allAboard',
      'depart',
    ]);
    expect(v.done).toBe(true);
    expect(v.berthTarget).toBeNull();
  });

  it('arrêté trop tard : il recule tout seul le long des passagers', () => {
    const v = new StationVisit(S0, LENGTH, 2, -1);
    const start = S0 + LENGTH + STOP_ZONE[1] - 1;
    const trainLength = 12;
    run(
      v,
      0.1,
      () => start,
      () => 0,
      () => 0,
      0,
      trainLength,
    );
    expect(v.berthTarget).toBeLessThan(start);
    const { events, front } = driveBerth(v, start, trainLength, 3);
    expect(front).toBeLessThan(start);
    expect(events.filter((e) => e.type === 'board')).toHaveLength(2);
  });

  it('jamais bloqué : si le train ne peut pas se ranger, les passagers montent quand même', () => {
    const v = new StationVisit(S0, LENGTH, 1, 1);
    const events = run(
      v,
      20,
      () => S0 - 10,
      () => 0,
      () => 0,
      0,
      10,
    );
    expect(events.map((x) => x.e.type)).toContain('depart');
    // Le rangement a abandonné avant 13 s.
    expect(events[0]?.t).toBeLessThan(13);
  });
});

describe('Vue de la gare : tout le monde dans l’image, au-dessus du train', () => {
  /** Haut des wagons, côté caméra (m au-dessus de la voie, puis son flanc en z). */
  const TRAIN_TOP = 2.6;
  const TRAIN_SIDE = 1.1;

  function cameraFor(aspect: number): PerspectiveCamera {
    const camera = new PerspectiveCamera(STATION_VIEW.fov, aspect, 0.1, 350);
    camera.position.set(...STATION_VIEW.eye);
    camera.lookAt(...STATION_VIEW.look);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    return camera;
  }

  it.each([4 / 3, 16 / 10, 16 / 9, 21 / 9])(
    'format %d : passagers et chef de gare à l’écran',
    (aspect) => {
      const camera = cameraFor(aspect);
      const top = STATION_LAYOUT.platformTop;
      const z = STATION_PEOPLE.waitZ;
      const spots: [number, number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const x = passengerX(i, 6);
        spots.push([x, top, z], [x, top + 2, z]);
      }
      spots.push([STATION_PEOPLE.masterX, top, z], [STATION_PEOPLE.masterX, top + 2.8, z]);
      for (const [x, y, zz] of spots) {
        const p = new Vector3(x, y, zz).project(camera);
        expect(Math.abs(p.x), `x de (${x}, ${y})`).toBeLessThan(0.97);
        expect(Math.abs(p.y), `y de (${x}, ${y})`).toBeLessThan(0.97);
      }
      // La grande lettre du fronton aussi.
      const letter = new Vector3(0, top + STATION_LAYOUT.pedimentY, STATION_LAYOUT.buildingFront);
      expect(Math.abs(letter.project(camera).y)).toBeLessThan(0.97);
    },
  );

  it('le regard passe au-dessus du train : on voit les passagers de la taille à la tête', () => {
    const [ex, ey, ez] = STATION_VIEW.eye;
    expect(ez).toBeGreaterThan(TRAIN_SIDE);
    const z = STATION_PEOPLE.waitZ;
    const waist = STATION_LAYOUT.platformTop + 0.8;
    // Hauteur du rayon œil → taille du passager, quand il passe au flanc du train.
    const k = (ez - TRAIN_SIDE) / (ez - z);
    expect(ey + (waist - ey) * k).toBeGreaterThan(TRAIN_TOP);
    expect(ex).toBeGreaterThan(-STATION_LAYOUT.platformLength / 2);
  });

  it('la caméra reste dans l’esplanade (ni arbre ni colline entre elle et le quai)', () => {
    const [, , ez] = STATION_VIEW.eye;
    expect(ez).toBeLessThan(STATION_FLAT);
  });
});

describe('Drapeau du chef de gare (retour de recette : il traversait la tête)', () => {
  /** Tête et casquette du chef, dans son repère (m). */
  const HEAD = new Vector3(0, 1.36, 0);
  const HEAD_RADIUS = 0.32;

  /** Les points du drapeau (hampe et toile) pour ces rotations du bras et du drapeau. */
  function flagPoints(pose: { arm: number; flag: number }): Vector3[] {
    const arm = new Group();
    arm.position.set(...MASTER_ARM.shoulder);
    arm.rotation.x = pose.arm;
    const flag = new Group();
    flag.position.set(0, -MASTER_ARM.length, 0);
    flag.rotation.x = pose.flag;
    arm.add(flag);
    arm.updateMatrixWorld(true);
    const points: Vector3[] = [];
    for (const [y, z] of FLAG_OUTLINE) {
      for (let u = 0; u <= 1; u += 0.1) {
        points.push(flag.localToWorld(new Vector3(0, y * u, z * u)));
      }
    }
    return points;
  }

  it('au repos comme quand il l’agite, le drapeau reste loin de la tête', () => {
    const poses = [flagPose(0), flagPose(FLAG_SECONDS)];
    for (let f = 0; f < FLAG_SECONDS; f += 0.02) poses.push(flagPose(f));
    for (const pose of poses) {
      for (const p of flagPoints(pose)) {
        expect(p.distanceTo(HEAD), `bras ${pose.arm}, drapeau ${pose.flag}`).toBeGreaterThan(
          HEAD_RADIUS,
        );
      }
    }
  });

  it('il lève le bras et agite le drapeau au-dessus de lui, puis le rabaisse', () => {
    expect(flagPose(0).arm).toBeCloseTo(0, 5);
    expect(flagPose(FLAG_SECONDS).arm).toBeCloseTo(0, 5);
    const up = flagPose(FLAG_SECONDS / 2);
    // Bras levé (rotation négative : la main monte, du côté du drapeau).
    expect(up.arm).toBeLessThan(-1.5);
    const tips = new Set<string>();
    for (let f = 0.5; f < FLAG_SECONDS - 0.5; f += 0.05) {
      tips.add(flagPoints(flagPose(f)).at(-1)?.z.toFixed(1) ?? '');
    }
    expect(tips.size).toBeGreaterThan(2);
  });
});

describe('Joie des passagers : des ballons s’envolent du wagon de jouets (addendum 0.3 §9)', () => {
  it('ils sautent plusieurs fois, pas tous ensemble, puis retombent au repos', () => {
    expect(cheerJump(0, 0)).toBe(0);
    expect(cheerJump(CHEER.seconds, 0)).toBe(0);
    let jumps = 0;
    let up = false;
    let highest = 0;
    for (let left = CHEER.seconds; left > 0; left -= 0.01) {
      const h = cheerJump(left, 0);
      highest = Math.max(highest, h);
      if (h > CHEER.height / 2 && !up) jumps++;
      up = h > CHEER.height / 2;
    }
    expect(jumps).toBeGreaterThanOrEqual(4);
    expect(highest).toBeLessThanOrEqual(CHEER.height);
    expect(cheerJump(0.01, 0)).toBeLessThan(0.05);
    expect(cheerJump(1.5, 0)).not.toBeCloseTo(cheerJump(1.5, 1), 2);
  });
});
