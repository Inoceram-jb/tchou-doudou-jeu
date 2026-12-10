import { describe, expect, it } from 'vitest';
import { SHOOTING_STAR, shootingStarAt } from '../../../src/life/shootingStar';

/** Retour de recette : l'étoile filante doit filer tête en avant, sa traînée derrière elle. */
describe('Étoile filante (GDD §6.3)', () => {
  for (const side of [1, -1] as const) {
    it(`sa tête (+X de la traînée) va dans le sens du mouvement, côté ${side}`, () => {
      for (const u of [0, 0.3, 0.7]) {
        const a = shootingStarAt(side, u);
        const b = shootingStarAt(side, u + 0.01);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length = Math.hypot(dx, dy);
        const aligned = (dx * Math.cos(a.angle) + dy * Math.sin(a.angle)) / length;
        expect(aligned).toBeCloseTo(1, 5);
      }
    });

    it(`elle descend en traversant le ciel, côté ${side}`, () => {
      const start = shootingStarAt(side, 0);
      const end = shootingStarAt(side, 1);
      expect(end.y).toBeLessThan(start.y);
      expect(Math.sign(end.x - start.x)).toBe(side);
      // Assez haut pour rester dans le ciel de la poursuite (cf. image à 55° de champ).
      const ndc = (y: number): number =>
        y / SHOOTING_STAR.depth / Math.tan((55 / 2) * (Math.PI / 180));
      expect(ndc(end.y)).toBeGreaterThan(0.55);
      expect(ndc(start.y)).toBeLessThan(0.95);
    });
  }
});
