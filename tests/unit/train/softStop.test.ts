import { describe, expect, it } from 'vitest';
import { SOFT_STOP_DECEL, SoftStop } from '../../../src/train/SoftStop';

describe('SoftStop — manette perdue : le train ralentit doucement (GDD §3.4)', () => {
  it('sans arrêt demandé, aucune limite', () => {
    const stop = new SoftStop();
    stop.update(1 / 60);
    expect(stop.limits.forward).toBe(Infinity);
    expect(stop.limits.backward).toBe(Infinity);
  });

  it('le plafond part de la vitesse courante et décroît jusqu’à 0', () => {
    const stop = new SoftStop();
    stop.engage(13);
    expect(stop.limits.forward).toBe(13);
    for (let i = 0; i < 60; i++) stop.update(1 / 60);
    expect(stop.limits.forward).toBeCloseTo(13 - SOFT_STOP_DECEL, 6);
    for (let i = 0; i < 60 * 20; i++) stop.update(1 / 60);
    expect(stop.limits.forward).toBe(0);
    expect(stop.limits.backward).toBe(0);
  });

  it('release() lève la limite', () => {
    const stop = new SoftStop();
    stop.engage(8);
    stop.release();
    expect(stop.limits.forward).toBe(Infinity);
    expect(stop.engaged).toBe(false);
  });
});
