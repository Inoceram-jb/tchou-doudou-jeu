import { describe, expect, it } from 'vitest';
import { lineSegment } from '../../../src/track/segments';
import { TOY_WAGON_BALLOONS } from '../../../src/models/vehicles/freightWagons';
import {
  BALLOON_FLIGHT,
  BALLOON_REFILL,
  BALLOON_REFILLED,
  BalloonRack,
  balloonFlight,
  refillScale,
  StationOnce,
  type StationNews,
} from '../../../src/wagons/toys';
import { TOY_BALLOONS } from '../../../src/wagons/WagonEvents';

const station = (index: number) =>
  lineSegment({ x: index * 100, z: 0, heading: 0 }, 40, { piece: 'STATION', index });

describe('jouets — une fois par gare (addendum 0.3 §9)', () => {
  it('arrêt et passage comptent chacun une fois par gare', () => {
    const once = new StationOnce();
    const a = station(1);
    const b = station(2);
    const news = (type: StationNews['type'], seg = a): StationNews => ({ type, seg, side: 1 });
    expect(once.first(news('pass'))).toBe(true);
    expect(once.first(news('pass'))).toBe(false);
    // Revenu en arrière, il s'arrête : les ballons de l'arrêt partent quand même.
    expect(once.first(news('stop'))).toBe(true);
    expect(once.first(news('stop'))).toBe(false);
    expect(once.first(news('stop', b))).toBe(true);
  });
});

describe('jouets — le vol d’un ballon', () => {
  const at = (t: number, speed = 0) =>
    balloonFlight(t, speed, 0, { along: 0, side: 0, up: 0, scale: 0 });

  it('il monte, en se balançant, et dérive vers le quai', () => {
    expect(at(0)).toEqual({ along: 0, side: 0, up: 0, scale: 1 });
    expect(at(4).up).toBeCloseTo(4 * BALLOON_FLIGHT.rise, 5);
    expect(at(4).side).toBeGreaterThan(1.5);
    expect(at(8).side).toBeGreaterThan(at(4).side);
  });

  it('lâché d’un train qui roule, il garde sa vitesse puis la perd : il reste en arrière', () => {
    const early = at(0.5, 10).along;
    const late = at(9, 10).along;
    expect(early).toBeGreaterThan(3);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(10 * BALLOON_FLIGHT.drag);
  });

  it('en fin de vie, il rapetisse puis disparaît', () => {
    expect(at(BALLOON_FLIGHT.life / 2).scale).toBe(1);
    const fading = at(BALLOON_FLIGHT.life - BALLOON_FLIGHT.shrink / 2).scale;
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    expect(at(BALLOON_FLIGHT.life).scale).toBe(0);
  });
});

describe('jouets — les ballons du wagon s’envolent, puis regonflent (19 novembre 2026)', () => {
  const scale = (t: number) => refillScale(t, { xz: 0, y: 0 });

  it('à l’arrêt, ce sont les ballons du wagon qui partent : tous', () => {
    expect(TOY_BALLOONS).toBe(TOY_WAGON_BALLOONS.length);
  });

  it('parti, le ballon n’est plus sur le wagon, puis il regonfle, fait boing, et reste', () => {
    expect(scale(0)).toEqual({ xz: 0, y: 0 });
    expect(scale(BALLOON_REFILL.wait - 0.01)).toEqual({ xz: 0, y: 0 });
    const half = scale(BALLOON_REFILL.wait + BALLOON_REFILL.grow / 2);
    expect(half.y).toBeGreaterThan(0.3);
    expect(half.y).toBeLessThan(1);
    expect(half.xz).toBe(half.y);
    // Boing : il s'étire, l'horizontale compense à moitié.
    const boing = scale(BALLOON_REFILL.wait + BALLOON_REFILL.grow + 0.05);
    expect(boing.y).toBeGreaterThan(1);
    expect(boing.xz).toBeCloseTo(1 - (boing.y - 1) / 2, 9);
    expect(scale(BALLOON_REFILLED)).toEqual({ xz: 1, y: 1 });
    expect(scale(BALLOON_REFILLED + 60)).toEqual({ xz: 1, y: 1 });
  });

  it('un wagon ne lâche que ses ballons présents, autant qu’on en demande', () => {
    // Véhicules 1 et 3 : trois ballons chacun.
    const rack = new BalloonRack([1, 1, 1, 3, 3, 3]);
    expect(rack.take(1, 1)).toEqual([0]);
    expect(rack.take(1, 5)).toEqual([1, 2]);
    expect(rack.take(1, 5)).toEqual([]);
    expect(rack.take(2, 5)).toEqual([]);
    const out = { xz: 0, y: 0 };
    expect(rack.scale(0, out)).toEqual({ xz: 0, y: 0 });
    expect(rack.scale(3, out)).toEqual({ xz: 1, y: 1 });
  });

  it('regonflé, un ballon peut repartir ; pas avant', () => {
    const rack = new BalloonRack([1, 1]);
    rack.take(1, 2);
    rack.tick(BALLOON_REFILL.wait + BALLOON_REFILL.grow);
    expect(rack.take(1, 2)).toEqual([]);
    rack.tick(BALLOON_REFILLED);
    expect(rack.scale(1, { xz: 0, y: 0 })).toEqual({ xz: 1, y: 1 });
    expect(rack.take(1, 2)).toEqual([0, 1]);
  });
});
