import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { WagonKind } from '../../../src/train/catalog';
import {
  ANSWER_DELAY,
  FIRST_WATERING,
  SPRAY_SECONDS,
  TOY_BALLOONS,
  WAGON_COOLDOWN,
  WAGON_WAVE,
  WagonEvents,
  type Quiet,
  type WagonBeat,
  type WagonCue,
} from '../../../src/wagons/WagonEvents';

const STEP = 1 / 60;

function events(kinds: readonly WagonKind[], seed = 1): WagonEvents {
  const e = new WagonEvents(createRng(seed));
  e.setTrain(kinds);
  return e;
}

/** Fait avancer de `seconds` et rend les temps joués, avec leur instant. */
function run(
  e: WagonEvents,
  seconds: number,
  quiet: Quiet = false,
): { t: number; beat: WagonBeat }[] {
  const out: { t: number; beat: WagonBeat }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    for (const beat of e.update(STEP, quiet)) out.push({ t, beat: { ...beat } });
  }
  return out;
}

const cueName = (cue: WagonCue): string => {
  switch (cue.type) {
    case 'cry':
      return cue.sound;
    case 'horn':
      return `horn:${cue.voice}`;
    case 'spray':
      return `spray:${cue.seconds}`;
    case 'balloons':
      return `balloons:${cue.count}`;
    default:
      return cue.type;
  }
};

const cues = (beats: { beat: WagonBeat }[]): string[] => beats.map(({ beat }) => cueName(beat.cue));

describe('WagonEvents — le socle des événements de wagons (addendum 0.3 §8)', () => {
  it('bétail : tous les wagons du type répondent à tour de rôle, vache puis mouton, un saut à chaque cri (18 nov.)', () => {
    const e = events(['passenger', 'cattle', 'logs', 'cattle']);
    expect(e.trigger('cattle')).toBe(true);
    const beats = run(e, 5);
    const of = (vehicle: number) => beats.filter(({ beat }) => beat.vehicle === vehicle);
    // Les wagons 1 et 3 de la composition sont les véhicules 2 et 4 (0 = la loco).
    expect(cues(of(2))).toEqual(['moo', 'hop', 'baa', 'hop']);
    expect(cues(of(4))).toEqual(['moo', 'hop', 'baa', 'hop']);
    expect(beats.every(({ beat }) => beat.kind === 'cattle')).toBe(true);
    expect(beats).toHaveLength(8);
    // De l'avant vers l'arrière.
    expect(of(4)[0]!.t - of(2)[0]!.t).toBeCloseTo(WAGON_WAVE.cattle, 1);
    // On cherche les bêtes près du premier.
    expect(e.vehicle('cattle')).toBe(2);
    expect(e.vehicle('cars')).toBeUndefined();
  });

  it('bétail : la réponse laisse d’abord entendre l’appel de la bête du pré', () => {
    expect(ANSWER_DELAY[0]).toBeGreaterThan(1);
    const e = events(['cattle']);
    e.trigger('cattle');
    const [first] = run(e, 4);
    expect(first?.t).toBeGreaterThanOrEqual(ANSWER_DELAY[0] - STEP);
    expect(first?.t).toBeLessThanOrEqual(ANSWER_DELAY[1] + STEP);
  });

  it('porte-voitures : les voitures klaxonnent, le wagon répond en sautant', () => {
    const e = events(['cars']);
    expect(e.trigger('cars', 42)).toBe(true);
    const beats = run(e, 3);
    expect(cues(beats)).toEqual(['horn:crossing', 'horn:wagon', 'hop']);
    expect(beats.every(({ beat }) => beat.target === 42 && beat.vehicle === 1)).toBe(true);
    expect(beats[0]?.t).toBeLessThan(0.1);
    expect((beats[1]?.t ?? 0) - (beats[0]?.t ?? 0)).toBeGreaterThan(0.5);
  });

  it('porte-voitures : les voitures klaxonnent une fois, chaque porte-voitures répond à son tour (18 nov.)', () => {
    const e = events(['cars', 'logs', 'cars']);
    e.trigger('cars', 42);
    const beats = run(e, 4);
    expect(cues(beats)).toEqual(['horn:crossing', 'horn:wagon', 'hop', 'horn:wagon', 'hop']);
    const hops = beats.filter(({ beat }) => beat.cue.type === 'hop');
    expect(hops.map(({ beat }) => beat.vehicle)).toEqual([1, 3]);
    expect(hops[1]!.t - hops[0]!.t).toBeCloseTo(WAGON_WAVE.cars, 1);
    // La recharge court après la réponse du dernier.
    run(e, WAGON_COOLDOWN.cars[0] + hops[1]!.t - 4 - 0.1);
    expect(e.ready('cars')).toBe(false);
    run(e, 0.2);
    expect(e.ready('cars')).toBe(true);
  });

  it('rien sans le wagon du type', () => {
    const e = events(['passenger', 'cars']);
    expect(e.has('cattle')).toBe(false);
    expect(e.trigger('cattle')).toBe(false);
    expect(run(e, 4)).toEqual([]);
    expect(events([]).trigger('cars')).toBe(false);
  });

  it('une recharge par type : refusé tant qu’elle court, accepté après', () => {
    const e = events(['cattle', 'cars']);
    expect(e.trigger('cattle')).toBe(true);
    expect(e.trigger('cattle')).toBe(false);
    // L'autre type a sa propre recharge.
    expect(e.trigger('cars')).toBe(true);
    run(e, WAGON_COOLDOWN.cattle[0] - 1);
    expect(e.ready('cattle')).toBe(false);
    // Après la réponse (moins de 3 s) et la plus longue recharge.
    run(e, WAGON_COOLDOWN.cattle[1] - WAGON_COOLDOWN.cattle[0] + 4);
    expect(e.ready('cattle')).toBe(true);
    expect(e.trigger('cattle')).toBe(true);
  });

  it('bétail : la recharge court après la réponse, quelques secondes seulement (18 nov.)', () => {
    expect(WAGON_COOLDOWN.cattle[1]).toBeLessThanOrEqual(6);
    const e = events(['cattle']);
    e.trigger('cattle');
    const beats = run(e, 4);
    const end = beats.at(-1)!.t;
    run(e, WAGON_COOLDOWN.cattle[0] + end - 4 - 0.1);
    expect(e.ready('cattle')).toBe(false);
    run(e, WAGON_COOLDOWN.cattle[1] - WAGON_COOLDOWN.cattle[0] + 0.2);
    expect(e.ready('cattle')).toBe(true);
  });

  it('au calme (cinématique, fin de session) : rien ne part, et ce qui attendait est annulé', () => {
    const e = events(['cattle']);
    e.trigger('cattle');
    expect(run(e, 4, true)).toEqual([]);
    expect(e.trigger('cattle')).toBe(false);
    expect(e.ready('cattle')).toBe(false);
    run(e, WAGON_COOLDOWN.cattle[1] + 1);
    expect(e.trigger('cattle')).toBe(true);
    // Au calme sans recharge en cours : refusé quand même.
    const calm = events(['cars']);
    calm.update(STEP, true);
    expect(calm.trigger('cars')).toBe(false);
  });

  it('recomposé au dépôt : le nouveau premier wagon, et plus rien en attente', () => {
    const e = events(['cattle']);
    e.trigger('cattle');
    e.setTrain(['logs', 'cattle']);
    expect(run(e, 4)).toEqual([]);
    run(e, WAGON_COOLDOWN.cattle[1] + 1);
    e.trigger('cattle');
    expect(run(e, 4)[0]?.beat.vehicle).toBe(2);
  });

  it('même graine, mêmes instants', () => {
    const times = (seed: number): number[] => {
      const e = events(['cattle'], seed);
      const out: number[] = [];
      for (let i = 0; i < 3; i++) {
        e.trigger('cattle');
        out.push(...run(e, 20).map(({ t }) => Math.round(t * 1000)));
      }
      return out;
    };
    expect(times(7)).toEqual(times(7));
    expect(times(7)).not.toEqual(times(8));
  });

  it('compteurs (e2e) : événements joués par scène et sauts', () => {
    const e = events(['cattle', 'cars', 'toys']);
    e.trigger('cattle');
    e.trigger('cars', 3);
    e.trigger('toysPass', 5);
    run(e, 4);
    expect(e.stats()).toEqual({
      wagonCattle: 1,
      wagonCars: 1,
      wagonTank: 0,
      wagonToys: 0,
      wagonToysPass: 1,
      wagonHops: 3,
    });
  });
});

describe('WagonEvents — la citerne et les jouets (addendum 0.3 §9)', () => {
  it('citerne : chaque citerne arrose à son tour, quelques secondes', () => {
    const e = events(['tank', 'logs', 'tank']);
    run(e, FIRST_WATERING);
    expect(e.trigger('tank')).toBe(true);
    const beats = run(e, 3);
    expect(cues(beats)).toEqual([`spray:${SPRAY_SECONDS}`, `spray:${SPRAY_SECONDS}`]);
    expect(beats.map(({ beat }) => beat.vehicle)).toEqual([1, 3]);
    expect(beats[1]!.t - beats[0]!.t).toBeCloseTo(WAGON_WAVE.tank, 1);
    expect(SPRAY_SECONDS).toBeGreaterThanOrEqual(2);
    expect(SPRAY_SECONDS).toBeLessThanOrEqual(5);
  });

  it('citerne : pas tout de suite au départ, puis toutes les 30 à 45 s', () => {
    expect(WAGON_COOLDOWN.tank).toEqual([30, 45]);
    const e = events(['tank']);
    run(e, FIRST_WATERING - 0.1);
    expect(e.ready('tank')).toBe(false);
    run(e, 0.2);
    expect(e.trigger('tank')).toBe(true);
    run(e, WAGON_COOLDOWN.tank[0] - 0.1);
    expect(e.ready('tank')).toBe(false);
    run(e, WAGON_COOLDOWN.tank[1] - WAGON_COOLDOWN.tank[0] + 0.2);
    expect(e.ready('tank')).toBe(true);
  });

  it('jouets à l’arrêt en gare : les voyageurs sautent de joie, chaque wagon lâche ses ballons et saute', () => {
    const e = events(['toys', 'passenger', 'toys']);
    expect(e.trigger('toys', 9)).toBe(true);
    const beats = run(e, 3);
    const balloons = `balloons:${TOY_BALLOONS}`;
    expect(cues(beats).filter((c) => c === 'cheer')).toHaveLength(1);
    const of = (vehicle: number) =>
      cues(beats.filter(({ beat }) => beat.vehicle === vehicle && beat.cue.type !== 'cheer'));
    expect(of(1)).toEqual([balloons, 'hop']);
    expect(of(3)).toEqual([balloons, 'hop']);
    expect(beats.every(({ beat }) => beat.kind === 'toys' && beat.target === 9)).toBe(true);
    expect(TOY_BALLOONS).toBeGreaterThanOrEqual(3);
  });

  it('jouets, gare passée sans s’arrêter : un seul ballon s’échappe, du premier wagon', () => {
    const e = events(['logs', 'toys', 'toys']);
    expect(e.trigger('toysPass', 4)).toBe(true);
    // Le passage compte dans la recharge des jouets.
    expect(e.ready('toys')).toBe(false);
    const beats = run(e, 3);
    expect(cues(beats)).toEqual(['balloons:1']);
    expect(beats[0]?.beat.vehicle).toBe(2);
  });

  it('pendant un moment d’éveil (la gare) : seuls les ballons partent ; les autres attendent', () => {
    const e = events(['cattle', 'toys', 'tank']);
    run(e, FIRST_WATERING + 0.1, 'edu');
    expect(e.ready('cattle')).toBe(false);
    expect(e.trigger('tank')).toBe(false);
    expect(e.trigger('toys', 1)).toBe(true);
    expect(cues(run(e, 3, 'edu'))).toContain(`balloons:${TOY_BALLOONS}`);
    // Ce qui attendait d'un autre type est annulé par le moment d'éveil.
    const cattle = events(['cattle']);
    cattle.trigger('cattle');
    expect(run(cattle, 4, 'edu')).toEqual([]);
    // Au calme complet (cinématique, fin de session), même les ballons sont annulés.
    const calm = events(['toys']);
    calm.trigger('toys', 1);
    expect(run(calm, 3, true)).toEqual([]);
  });
});
