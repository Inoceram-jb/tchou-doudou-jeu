import { describe, expect, it } from 'vitest';
import { Headlights } from '../../../src/sky/Headlights';

describe('Phares du train (GDD §3.1, §6.4)', () => {
  it('s’allument tout seuls la nuit et s’éteignent au jour', () => {
    const h = new Headlights();
    h.update(false);
    expect(h.on).toBe(false);
    h.update(true);
    expect(h.on).toBe(true);
    h.update(false);
    expect(h.on).toBe(false);
  });

  it('croix ↑ allume, croix ↓ éteint, H bascule — jusqu’au prochain changement jour/nuit', () => {
    const h = new Headlights();
    h.update(false);
    h.press('LIGHTS_ON');
    h.update(false);
    expect(h.on).toBe(true);
    h.press('LIGHTS_TOGGLE');
    expect(h.on).toBe(false);
    h.press('LIGHTS_TOGGLE');
    expect(h.on).toBe(true);
    // La nuit tombe : le mode automatique reprend (allumés).
    h.update(true);
    expect(h.on).toBe(true);
    h.press('LIGHTS_OFF');
    h.update(true);
    expect(h.on).toBe(false);
    // Le jour revient : automatique (éteints), le choix de l'enfant est oublié.
    h.update(false);
    expect(h.on).toBe(false);
    h.update(true);
    expect(h.on).toBe(true);
  });

  it('le train endormi a les phares éteints, même la nuit ou forcés ; au réveil, ils reprennent', () => {
    const h = new Headlights();
    h.update(true);
    h.press('LIGHTS_ON');
    expect(h.on).toBe(true);
    h.sleep(true);
    expect(h.on).toBe(false);
    h.update(true);
    expect(h.press('LIGHTS_ON')).toBe(false);
    expect(h.on).toBe(false);
    h.sleep(false);
    expect(h.on).toBe(true);
  });

  it('le train endormi n’a plus d’ampoule : elle cachait sa bouche (recette M7) ; elle revient au réveil', () => {
    const h = new Headlights();
    expect(h.bulbShown).toBe(true);
    h.update(true);
    expect(h.bulbShown).toBe(true);
    h.sleep(true);
    expect(h.bulbShown).toBe(false);
    h.sleep(false);
    expect(h.bulbShown).toBe(true);
  });

  it('dit si l’appui a changé quelque chose (petit son)', () => {
    const h = new Headlights();
    h.update(false);
    expect(h.press('LIGHTS_OFF')).toBe(false);
    expect(h.press('LIGHTS_ON')).toBe(true);
  });
});
