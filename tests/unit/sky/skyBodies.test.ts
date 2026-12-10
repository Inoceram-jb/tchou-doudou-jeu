import { describe, expect, it } from 'vitest';
import { SKY_BODY_DISTANCE } from '../../../src/sky/SkyView';
import { HORIZON_RADII } from '../../../src/world/Horizon';

describe('Soleil et Lune devant l’horizon (retour de test, 17 novembre 2026)', () => {
  it('ils sont nettement plus près que les collines : jamais coupés par une montagne', () => {
    // Posés au rayon des collines (285 m), ils les traversaient : le Soleil « passait derrière ».
    expect(SKY_BODY_DISTANCE).toBeLessThanOrEqual(HORIZON_RADII.hills - 10);
    expect(SKY_BODY_DISTANCE).toBeLessThan(HORIZON_RADII.peaks);
  });
});
