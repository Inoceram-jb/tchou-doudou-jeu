import { describe, expect, it } from 'vitest';
import { SPRAY_SOUND, sprayEnvelope } from '../../../src/audio/spraySound';
import { CAR_HORNS } from '../../../src/audio/carHorns';

describe('« Pschhh » du jet de la citerne (18 novembre 2026)', () => {
  it('monte doucement, tient le temps du jet, s’éteint à la fin', () => {
    const env = sprayEnvelope(3.5);
    expect(env[0]).toEqual([0, 0]);
    expect(env.at(-1)).toEqual([3.5, 0]);
    const [attackEnd, peak] = env[1]!;
    expect(attackEnd).toBeGreaterThanOrEqual(0.2);
    expect(peak).toBe(SPRAY_SOUND.level);
    expect(env.every(([, level]) => level <= SPRAY_SOUND.level)).toBe(true);
    for (let i = 1; i < env.length; i++) expect(env[i]![0]).toBeGreaterThanOrEqual(env[i - 1]![0]);
  });

  it('un jet très court garde une forme douce', () => {
    const env = sprayEnvelope(0.1);
    expect(env.at(-1)![0]).toBeGreaterThanOrEqual(SPRAY_SOUND.attack + SPRAY_SOUND.release);
  });

  it('doux : plus bas que les klaxons des petites voitures', () => {
    expect(SPRAY_SOUND.level).toBeLessThan(CAR_HORNS.wagon.level);
  });
});
