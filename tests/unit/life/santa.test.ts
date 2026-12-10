import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { isSantaSeason, SANTA, santaAt, SantaNights, santaRoute } from '../../../src/life/santa';

const STEP = 1 / 60;
const inSeason = (): boolean => true;
const offSeason = (): boolean => false;

/** Une nuit du jeu de `seconds` : le nombre de pas où le Père Noël doit venir. */
function night(nights: SantaNights, season: () => boolean, seconds = 120): number {
  let due = 0;
  for (let t = 0; t < seconds; t += STEP) {
    if (nights.update(STEP, true, season)) {
      due++;
      nights.came();
    }
  }
  for (let t = 0; t < 10; t += STEP) nights.update(STEP, false, season);
  return due;
}

/**
 * Nuit après nuit, jusqu'à celle où il doit venir : le moment (s depuis le début de cette
 * nuit) ; il reste attendu (pas de `came`).
 */
function untilDue(nights: SantaNights): number {
  for (let n = 0; n < 20; n++) {
    for (let t = 0; t < 120; t += STEP) if (nights.update(STEP, true, inSeason)) return t;
    nights.update(STEP, false, inSeason);
  }
  throw new Error('jamais venu en 20 nuits');
}

describe('Père Noël : la période de Noël (addendum 0.8.1, B)', () => {
  it('du 7 décembre au 7 janvier inclus, à l’heure de l’appareil', () => {
    expect(isSantaSeason(new Date(2026, 11, 6, 23, 59))).toBe(false);
    expect(isSantaSeason(new Date(2026, 11, 7, 0, 0))).toBe(true);
    expect(isSantaSeason(new Date(2026, 11, 25, 12, 0))).toBe(true);
    expect(isSantaSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
    expect(isSantaSeason(new Date(2027, 0, 1, 0, 0))).toBe(true);
    expect(isSantaSeason(new Date(2027, 0, 7, 23, 59))).toBe(true);
    expect(isSantaSeason(new Date(2027, 0, 8, 0, 0))).toBe(false);
    expect(isSantaSeason(new Date(2027, 6, 14, 12, 0))).toBe(false);
  });
});

describe('Père Noël : une nuit du jeu sur deux au plus', () => {
  it('hors de la période, jamais', () => {
    const nights = new SantaNights(createRng(1).fork('santa'));
    for (let i = 0; i < 50; i++) expect(night(nights, offSeason)).toBe(0);
  });

  it('pendant la période, une fois au plus par nuit, une nuit sur deux environ', () => {
    const nights = new SantaNights(createRng(7).fork('santa'));
    let visited = 0;
    for (let i = 0; i < 200; i++) {
      const due = night(nights, inSeason);
      expect(due).toBeLessThanOrEqual(1);
      visited += due;
    }
    expect(visited).toBeGreaterThan(200 * SANTA.chance - 30);
    expect(visited).toBeLessThan(200 * SANTA.chance + 30);
  });

  it('il vient un peu après le début de la nuit, pas tout de suite', () => {
    const nights = new SantaNights(createRng(7).fork('santa'));
    const first = untilDue(nights);
    expect(first).toBeGreaterThanOrEqual(SANTA.delay[0] - STEP);
    expect(first).toBeLessThanOrEqual(SANTA.delay[1]);
  });

  it('tant qu’il n’a pas eu sa place, il reste attendu ; la nuit finie, il ne vient plus', () => {
    const nights = new SantaNights(createRng(7).fork('santa'));
    untilDue(nights);
    const flight = nights.update(STEP, true, inSeason);
    expect(flight?.type).toBe('santa');
    // Le même passage, tiré au début de la nuit, tant qu'il attend sa place.
    expect(nights.update(STEP, true, inSeason)).toBe(flight);
    expect(nights.update(STEP, false, inSeason)).toBeNull();
    expect(nights.update(STEP, true, offSeason)).toBeNull();
  });

  it('la date est lue une fois, au début de la nuit (une partie lancée la nuit compte)', () => {
    const nights = new SantaNights(createRng(7).fork('santa'));
    let reads = 0;
    const season = (): boolean => {
      reads++;
      return true;
    };
    night(nights, season);
    night(nights, season);
    expect(reads).toBe(2);
  });

  it('même graine, mêmes nuits', () => {
    const a = new SantaNights(createRng(3).fork('santa'));
    const b = new SantaNights(createRng(3).fork('santa'));
    const nightsOf = (n: SantaNights): number[] =>
      Array.from({ length: 20 }, () => night(n, inSeason));
    expect(nightsOf(a)).toEqual(nightsOf(b));
  });
});

/** Demi-ouverture horizontale de la vue de poursuite en 16/9 (rad). */
const CHASE_HALF_FOV = Math.atan(Math.tan((55 / 2) * (Math.PI / 180)) * (16 / 9));
/** Où l'on voit cet écart d'azimut à la Lune (rad, + à gauche), la Lune étant à `moonX`. */
const screenX = (yaw: number, moonX: number): number => {
  const t = Math.tan(CHASE_HALF_FOV);
  return Math.tan(Math.atan(moonX * t) - yaw) / t;
};

/** L'attelage vu de la caméra (rad) : les rennes loin devant le Père Noël, la hotte derrière. */
const REACH = { ahead: 13 * (Math.PI / 180), behind: 2.6 * (Math.PI / 180) };
const MOONS = [-0.8, -0.2, 0.3, 0.85];

describe('Père Noël : il traverse le ciel en passant devant la Lune', () => {
  it('il part du bord opposé à la Lune, tout entier hors de l’image, et va vers elle', () => {
    for (const moonX of MOONS) {
      const route = santaRoute(moonX, CHASE_HALF_FOV, REACH);
      expect(route.side).toBe(moonX < 0 ? -1 : 1);
      // Le renne de tête, devant lui dans le sens de la traversée.
      const lead = screenX(santaAt(route, 0).yaw - route.side * REACH.ahead, moonX);
      expect(Math.sign(lead)).toBe(-route.side);
      expect(Math.abs(lead)).toBeGreaterThan(1);
    }
  });

  it('il passe juste devant la Lune, puis sort tout entier de l’autre côté', () => {
    for (const moonX of MOONS) {
      const route = santaRoute(moonX, CHASE_HALF_FOV, REACH);
      const atMoon = santaAt(route, route.enter / route.speed);
      expect(atMoon.yaw).toBeCloseTo(0, 6);
      expect(atMoon.pitch).toBeCloseTo(0, 6);
      // La hotte, derrière lui.
      const tail = screenX(santaAt(route, route.seconds).yaw + route.side * REACH.behind, moonX);
      expect(Math.sign(tail)).toBe(route.side);
      expect(Math.abs(tail)).toBeGreaterThan(1);
    }
  });

  it('il reste 12 s à l’écran, de son entrée à sa sortie (0.8.1 B)', () => {
    for (const moonX of MOONS) {
      const route = santaRoute(moonX, CHASE_HALF_FOV, REACH);
      const onScreen = (2 * CHASE_HALF_FOV + REACH.ahead + REACH.behind) / route.speed;
      expect(onScreen).toBeCloseTo(12, 6);
      expect(route.seconds).toBeLessThan(13);
    }
  });

  it('« Joyeux Noël ! » quand le Père Noël lui-même est entré dans l’image', () => {
    for (const moonX of MOONS) {
      const route = santaRoute(moonX, CHASE_HALF_FOV, REACH);
      expect(Math.abs(screenX(santaAt(route, SANTA.helloAt).yaw, moonX))).toBeLessThan(0.95);
    }
  });

  it('il monte vers la Lune, le nez dans le sens de sa montée, sans trop se balancer', () => {
    const route = santaRoute(-0.5, CHASE_HALF_FOV, REACH);
    const start = santaAt(route, 0);
    // Plus bas que la Lune de `rise`, à une petite vague près.
    expect(Math.abs(start.pitch + SANTA.rise)).toBeLessThanOrEqual(SANTA.bob + 1e-9);
    expect(santaAt(route, route.seconds).pitch).toBeGreaterThan(0);
    // Il bascule de ±3,5° au plus (±6° avant : « balancier un peu fort »), en montant.
    let low = Infinity;
    let high = -Infinity;
    for (let t = 0; t <= route.seconds; t += 0.05) {
      const { slope } = santaAt(route, t);
      low = Math.min(low, slope);
      high = Math.max(high, slope);
    }
    expect(high - low).toBeLessThan(7 * (Math.PI / 180));
    expect((high + low) / 2).toBeGreaterThan(0);
  });
});
