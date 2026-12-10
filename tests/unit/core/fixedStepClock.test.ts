import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../../../src/core/FixedStepClock';

const STEP = 1 / 60;

describe('FixedStepClock (logique à pas fixe 60 Hz)', () => {
  it('ne fait aucun pas tant que le temps accumulé est inférieur à un pas', () => {
    const clock = new FixedStepClock(STEP, 5);
    expect(clock.advance(STEP / 2)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.5);
  });

  it('accumule les restes entre les frames', () => {
    const clock = new FixedStepClock(STEP, 5);
    expect(clock.advance(STEP * 0.6)).toBe(0);
    expect(clock.advance(STEP * 0.6)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.2);
  });

  it('fait plusieurs pas pour une frame longue', () => {
    const clock = new FixedStepClock(STEP, 5);
    expect(clock.advance(STEP * 3.25)).toBe(3);
    expect(clock.alpha).toBeCloseTo(0.25);
  });

  it('plafonne le nombre de pas et jette le retard (pas de spirale)', () => {
    const clock = new FixedStepClock(STEP, 5);
    expect(clock.advance(10)).toBe(5);
    expect(clock.advance(0)).toBe(0);
    expect(clock.alpha).toBeGreaterThanOrEqual(0);
    expect(clock.alpha).toBeLessThan(1);
  });

  it('ignore les durées négatives ou invalides', () => {
    const clock = new FixedStepClock(STEP, 5);
    expect(clock.advance(-1)).toBe(0);
    expect(clock.advance(Number.NaN)).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  it('le plafond de pas est réglable (accélération du temps en debug)', () => {
    const clock = new FixedStepClock(STEP, 5);
    clock.maxSteps = 40;
    expect(clock.advance(STEP * 30)).toBe(30);
  });

  it('compte le temps simulé total', () => {
    const clock = new FixedStepClock(STEP, 5);
    clock.advance(STEP * 2.5);
    expect(clock.simulatedSeconds).toBeCloseTo(STEP * 2);
  });
});
