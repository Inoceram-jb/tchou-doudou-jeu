import { describe, expect, it } from 'vitest';
import { FloatingOrigin, REBASE_DISTANCE } from '../../../src/core/FloatingOrigin';

describe('FloatingOrigin (GDD §5.1)', () => {
  it('commence à l’origine du monde', () => {
    const origin = new FloatingOrigin();
    expect(origin.x).toBe(0);
    expect(origin.z).toBe(0);
  });

  it('ne bouge pas tant que le train reste à moins de ~1000 m', () => {
    const origin = new FloatingOrigin();
    expect(origin.update(REBASE_DISTANCE - 1, 0)).toBe(false);
    expect(origin.x).toBe(0);
  });

  it('se recentre sur le train au-delà, en mètres entiers', () => {
    const origin = new FloatingOrigin();
    expect(origin.update(1000.7, -12.2)).toBe(true);
    expect(origin.x).toBe(1001);
    expect(origin.z).toBe(-12);
    expect(origin.lastShiftX).toBe(1001);
    expect(origin.lastShiftZ).toBe(-12);
  });

  it('convertit une position absolue en position de rendu', () => {
    const origin = new FloatingOrigin();
    origin.update(5000, 300);
    expect(origin.toRenderX(5010)).toBe(10);
    expect(origin.toRenderZ(295)).toBe(-5);
  });
});
