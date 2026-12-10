import { describe, expect, it } from 'vitest';
import { JOINT_SPACING, RailRhythm } from '../../../src/audio/RailRhythm';
import { WhistleVariation } from '../../../src/audio/WhistleVariation';

const STEP = 1 / 60;

function drive(rhythm: RailRhythm, from: number, speed: number, seconds: number) {
  const events: { strength: number; gap: number }[] = [];
  let s = from;
  for (let t = 0; t < seconds; t += STEP) {
    s += speed * STEP;
    rhythm.update(s, speed, (strength, gap) => events.push({ strength, gap }));
  }
  return events;
}

describe('RailRhythm — « ta-dam ta-dam » cadencé par la vitesse (GDD §17.2)', () => {
  it('un ta-dam à chaque joint de rail franchi', () => {
    const events = drive(new RailRhythm(), 0.5, 8, (JOINT_SPACING * 10) / 8);
    expect(events).toHaveLength(10);
  });

  it('plus on va vite, plus les deux coups sont rapprochés et forts', () => {
    const slow = drive(new RailRhythm(), 0.5, 4, 5)[0]!;
    const fast = drive(new RailRhythm(), 0.5, 13, 5)[0]!;
    expect(fast.gap).toBeLessThan(slow.gap);
    expect(fast.strength).toBeGreaterThan(slow.strength);
  });

  it('se tait à l’arrêt, cliquette aussi en marche arrière', () => {
    expect(drive(new RailRhythm(), 30.5, 0, 5)).toHaveLength(0);
    expect(drive(new RailRhythm(), 30.5, -3, 4).length).toBeGreaterThan(0);
  });
});

describe('WhistleVariation — spammer change un peu la hauteur', () => {
  it('le premier sifflet est à la hauteur normale', () => {
    expect(new WhistleVariation().next(0)).toBe(1);
  });

  it('des sifflets rapprochés varient, sans jamais s’écarter de plus de 15 %', () => {
    const w = new WhistleVariation();
    const pitches = [0, 800, 1600, 2400, 3200, 4000].map((t) => w.next(t));
    expect(new Set(pitches).size).toBeGreaterThan(3);
    for (const p of pitches) expect(Math.abs(p - 1)).toBeLessThanOrEqual(0.15);
  });

  it('après une pause, revient à la hauteur normale', () => {
    const w = new WhistleVariation();
    w.next(0);
    w.next(800);
    expect(w.next(10_000)).toBe(1);
  });
});
