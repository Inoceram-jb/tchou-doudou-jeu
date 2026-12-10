import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { EduStations, type StationViewPort } from '../../../src/edu/EduStations';
import type { EduOutputs } from '../../../src/edu/eduPorts';
import { LetterAlbum } from '../../../src/edu/LetterAlbum';
import { lineSegment, type Segment } from '../../../src/track/segments';
import { TrackPath } from '../../../src/track/TrackPath';
import { Consist } from '../../../src/train/Consist';
import { Train } from '../../../src/train/Train';
import type { StationNews } from '../../../src/wagons/toys';

const STEP = 1 / 60;
/** Début du quai sur la voie (m). */
const S0 = 200;

function scene(seed = 3, player = { name: 'Basile' }) {
  const path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 2000, { piece: 'S', index: 0 }));
  const consist = new Consist(
    [
      { length: 4.4, bogieInset: 0.8 },
      { length: 3.8, bogieInset: 0.7 },
    ],
    0.6,
  );
  const train = new Train(path, consist, 40);
  const sounds: string[] = [];
  const said: string[] = [];
  const cheered: Segment[] = [];
  const plans: { named: boolean }[] = [];
  const out: EduOutputs = {
    say: (keys) => said.push(...(Array.isArray(keys) ? keys : [keys])),
    sound: (name) => sounds.push(name),
    letterCollected: () => undefined,
    stationVisited: () => undefined,
    brakeHint: () => undefined,
  };
  const view: StationViewPort = {
    add: (_seg, plan) => plans.push(plan),
    remove: () => undefined,
    board: () => undefined,
    wave: () => undefined,
    allAboard: () => undefined,
    viewPose: () => false,
    cheer: (seg) => cheered.push(seg),
  };
  const album = new LetterAlbum(player.name, [], []);
  const stations = new EduStations(
    { train: () => train },
    out,
    createRng(seed),
    () => album,
    () => player.name,
    view,
  );
  const seg = lineSegment({ x: S0, z: 0, heading: 0 }, 40, {
    piece: 'STATION',
    index: 7,
    feature: 'station',
  });
  stations.add(seg, S0);
  /** Tout ce que les wagons ont appris, pas après pas. */
  const news: StationNews[] = [];
  const step = (front: number, speed: number, notch: number): void => {
    stations.update(STEP, front, speed, notch);
    news.push(...stations.news);
  };
  return { stations, seg, sounds, said, cheered, plans, news, step };
}

describe('EduStations — sans prénom (addendum 0.9 §3.3)', () => {
  it('jamais de Gare de {prénom} ; avec un prénom, les mêmes graines en posent', () => {
    const named = (name: string) =>
      Array.from({ length: 50 }, (_, seed) => scene(seed, { name }).plans[0]?.named === true);
    expect(named('').some(Boolean)).toBe(false);
    expect(named('Léa').filter(Boolean).length).toBeGreaterThan(10);
  });

  it('prénom effacé en cours de partie : la Gare de {prénom} déjà là s’annonce par sa lettre', () => {
    let named: ReturnType<typeof scene> | undefined;
    const player = { name: 'Léa' };
    for (let seed = 0; !named && seed < 50; seed++) {
      const s = scene(seed, player);
      if (s.plans[0]?.named) named = s;
    }
    if (!named) throw new Error('aucune Gare de {prénom} sur 50 graines');
    player.name = '';
    for (let front = 0; front < S0; front += 8 * STEP) named.step(front, 8, 2);
    expect(named.said).not.toContain('stationName');
    expect(named.said.some((k) => k.startsWith('letter_'))).toBe(true);
    expect(named.sounds).not.toContain('fanfare');
  });
});

describe('EduStations — ce que les wagons apprennent des gares (addendum 0.3 §9)', () => {
  it('gare passée sans s’arrêter : une nouvelle « passage », avec le côté du quai', () => {
    const s = scene();
    for (let front = 0; front < S0 + 120; front += 8 * STEP) s.step(front, 8, 2);
    expect(s.news).toHaveLength(1);
    expect(s.news[0]).toMatchObject({ type: 'pass', seg: s.seg });
    expect([1, -1]).toContain(s.news[0]!.side);
  });

  it('arrêt au quai : une nouvelle « arrêt » à la montée du premier passager, une seule', () => {
    const s = scene();
    for (let t = 0; t < 30; t += STEP) s.step(S0 + 20, 0, 0);
    expect(s.news.map((n) => n.type)).toEqual(['stop']);
    expect(s.news[0]!.seg).toBe(s.seg);
  });

  it('les nouvelles ne valent que pour le pas qui les apporte', () => {
    const s = scene();
    for (let front = 0; front < S0 + 120; front += 8 * STEP) s.step(front, 8, 2);
    expect(s.stations.news).toEqual([]);
  });

  it('les voyageurs du quai sautent de joie, avec des acclamations', () => {
    const s = scene();
    s.stations.cheer(s.seg);
    expect(s.cheered).toEqual([s.seg]);
    expect(s.sounds).toContain('cheer');
  });
});
