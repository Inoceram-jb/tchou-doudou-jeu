import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { COW_STOP_GAP, CowOnTrack } from '../../../src/life/CowOnTrack';
import {
  EVENT_INTERVAL,
  SpontaneousEvents,
  type EventContext,
  type SpontaneousEvent,
} from '../../../src/life/SpontaneousEvents';

const ctx = (over: Partial<EventContext> = {}): EventContext => ({
  biome: 'countryside',
  night: false,
  crossingAhead: null,
  seaBridgeAhead: null,
  speed: 8,
  ...over,
});

function collect(events: SpontaneousEvents, seconds: number, c: EventContext, step = 0.5) {
  const out: { t: number; e: SpontaneousEvent }[] = [];
  for (let t = 0; t < seconds; t += step) {
    const e = events.update(step, c);
    if (e) out.push({ t, e });
  }
  return out;
}

describe('Événements spontanés (GDD §6.3) : un toutes les 30 à 60 s', () => {
  it('rythme : ni trop souvent, ni trop rarement', () => {
    const out = collect(new SpontaneousEvents(createRng(1)), 1200, ctx());
    expect(out.length).toBeGreaterThanOrEqual(1200 / EVENT_INTERVAL[1] - 1);
    expect(out.length).toBeLessThanOrEqual(1200 / EVENT_INTERVAL[0] + 1);
    for (let i = 1; i < out.length; i++) {
      expect(out[i]!.t - out[i - 1]!.t).toBeGreaterThanOrEqual(EVENT_INTERVAL[0] - 0.5);
    }
  });

  it('pondérés par le biome : la vache sur la voie à la campagne, pas en ville', () => {
    const country = collect(new SpontaneousEvents(createRng(2)), 3000, ctx()).map((x) => x.e.type);
    expect(country).toContain('cowOnTrack');
    expect(country).toContain('balloon');
    expect(country).toContain('plane');
    const city = collect(new SpontaneousEvents(createRng(2)), 3000, ctx({ biome: 'city' })).map(
      (x) => x.e.type,
    );
    expect(city).not.toContain('cowOnTrack');
  });

  it('cortège seulement s’il y a un passage à niveau devant ; étoiles filantes la nuit', () => {
    const noCrossing = collect(new SpontaneousEvents(createRng(3)), 3000, ctx({ biome: 'city' }));
    expect(noCrossing.map((x) => x.e.type)).not.toContain('convoy');
    const withCrossing = collect(
      new SpontaneousEvents(createRng(3)),
      3000,
      ctx({ biome: 'city', crossingAhead: 120 }),
    );
    expect(withCrossing.map((x) => x.e.type)).toContain('convoy');
    const night = collect(new SpontaneousEvents(createRng(4)), 2000, ctx({ night: true }));
    expect(night.length).toBeGreaterThan(10);
    expect(night.map((x) => x.e.type)).toContain('shootingStar');
    expect(night.map((x) => x.e.type)).not.toContain('cowOnTrack');
  });

  it('l’avion porte un chiffre de 1 à 10', () => {
    const planes = collect(new SpontaneousEvents(createRng(5)), 6000, ctx())
      .map((x) => x.e)
      .filter((e) => e.type === 'plane');
    expect(planes.length).toBeGreaterThan(3);
    for (const p of planes) {
      if (p.type !== 'plane') continue;
      expect(p.number).toBeGreaterThanOrEqual(1);
      expect(p.number).toBeLessThanOrEqual(10);
    }
  });

  it('pas de vache sur la voie quand le train est arrêté ou recule', () => {
    const out = collect(new SpontaneousEvents(createRng(2)), 3000, ctx({ speed: 0 }));
    expect(out.map((x) => x.e.type)).not.toContain('cowOnTrack');
  });

  it('déterministe', () => {
    const a = collect(new SpontaneousEvents(createRng(9)), 600, ctx()).map(
      (x) => `${x.t}:${x.e.type}`,
    );
    const b = collect(new SpontaneousEvents(createRng(9)), 600, ctx()).map(
      (x) => `${x.t}:${x.e.type}`,
    );
    expect(a).toEqual(b);
  });
});

describe('Vache sur la voie (GDD §6.3) : jamais un blocage', () => {
  /** Simule le train qui roule vers la vache en respectant le plafond de vitesse. */
  function drive(cow: CowOnTrack, front: number, seconds: number, whistleAt?: number) {
    let t = 0;
    for (; t < seconds; t += 1 / 30) {
      const speed = Math.min(8, cow.speedLimit(front));
      front += speed / 30;
      cow.update(1 / 30, front, speed);
      if (whistleAt !== undefined && Math.abs(t - whistleAt) < 1 / 60) cow.whistle();
      if (cow.done) break;
    }
    return { front, t };
  }

  it('le train s’arrête doucement devant elle, sans la toucher', () => {
    const cow = new CowOnTrack(200);
    let front = 100;
    let minGap = Infinity;
    for (let t = 0; t < 20; t += 1 / 30) {
      const speed = Math.min(8, cow.speedLimit(front));
      front += speed / 30;
      cow.update(1 / 30, front, speed);
      if (cow.onTrack) minGap = Math.min(minGap, 200 - front);
      if (cow.state === 'waiting') break;
    }
    expect(cow.state).toBe('waiting');
    expect(minGap).toBeGreaterThanOrEqual(COW_STOP_GAP - 0.5);
    expect(cow.calledOut).toBe(true);
  });

  it('un coup de sifflet la fait partir en trottinant, la voie se libère', () => {
    const cow = new CowOnTrack(200);
    drive(cow, 100, 30, 16);
    expect(cow.whistled).toBe(true);
    expect(cow.done).toBe(true);
    expect(cow.speedLimit(190)).toBe(Infinity);
  });

  it('sans sifflet, elle part toute seule au bout de 5 s', () => {
    const cow = new CowOnTrack(200);
    const { t } = drive(cow, 100, 60);
    expect(cow.done).toBe(true);
    expect(cow.whistled).toBe(false);
    expect(t).toBeLessThan(40);
  });

  it('si le train recule, elle s’en va', () => {
    const cow = new CowOnTrack(200);
    cow.update(1 / 30, 150, -3);
    for (let i = 0; i < 90; i++) cow.update(1 / 30, 150, -3);
    expect(cow.done).toBe(true);
  });
});
