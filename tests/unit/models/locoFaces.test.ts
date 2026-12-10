import { describe, expect, it } from 'vitest';
import { LOCO_IDS } from '../../../src/train/catalog';
import { createLocomotive } from '../../../src/models/vehicles';
import { EXPRESS_MOUTH_AHEAD, EXPRESS_NOSE } from '../../../src/models/vehicles/express';
import { EYE_ABOVE, MOUTH } from '../../../src/models/vehicles/parts';
import { HEADLIGHT_MOUNT } from '../../../src/sky/HeadlightView';

/**
 * Visage des locos, vu de face (addendum 0.1.1, B2) : rien ne cache la bouche. En V0.1,
 * l'ampoule du phare en couvrait une partie (retour de test : retirée quand le train dort) ; elle
 * était aussi devant le sourire le jour, et la bouche du train rapide était noyée dans son nez.
 */
describe('Visage des locomotives : la bouche se voit', () => {
  for (const id of LOCO_IDS) {
    it(`${id} : l’ampoule du phare est sous le sourire`, () => {
      const eyes = createLocomotive(id).eyes;
      expect(eyes, id).toBeDefined();
      // `eyes.y` est le centre des yeux ; le sourire pend sous le centre du visage.
      const faceY = eyes!.y - EYE_ABOVE;
      const mouthBottom = faceY - MOUTH.below - MOUTH.radius - MOUTH.tube;
      const bulbTop = HEADLIGHT_MOUNT.height + HEADLIGHT_MOUNT.bulbRadius;
      expect(bulbTop).toBeLessThanOrEqual(mouthBottom);
    });
  }

  it('train rapide : tout le sourire dépasse du nez bombé', () => {
    const eyes = createLocomotive('express').eyes!;
    const x = eyes.x + EXPRESS_MOUTH_AHEAD;
    const y0 = eyes.y - EYE_ABOVE - MOUTH.below;
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI;
      // Demi-cercle du sourire, dans le plan de face ; le bord avant du boudin doit être dehors.
      const p = [x + MOUTH.tube, y0 - MOUTH.radius * Math.sin(a), MOUTH.radius * Math.cos(a)];
      const inside = p.reduce(
        (sum, v, k) => sum + ((v - EXPRESS_NOSE.center[k]!) / EXPRESS_NOSE.radii[k]!) ** 2,
        0,
      );
      expect(inside, `angle ${i}`).toBeGreaterThan(1);
    }
  });
});
