import { describe, expect, it } from 'vitest';
import { rowFades, scrollToShow } from '../../../src/ui/letterRowScroll';

describe('Rangée des lettres au doigt (0.9 D1) : fondus et défilement', () => {
  it('fondu seulement du côté où des lettres sont cachées', () => {
    expect(rowFades(0, 300, 300)).toEqual({ left: false, right: false });
    expect(rowFades(0, 800, 300)).toEqual({ left: false, right: true });
    expect(rowFades(250, 800, 300)).toEqual({ left: true, right: true });
    expect(rowFades(500, 800, 300)).toEqual({ left: true, right: false });
    // Arrondis du navigateur : un demi-pixel du bord compte comme le bord.
    expect(rowFades(499.5, 800, 300)).toEqual({ left: true, right: false });
  });

  it('une lettre déjà visible ne fait pas bouger la rangée', () => {
    expect(scrollToShow(100, 150, 40, 300, 800)).toBe(100);
  });

  it('une lettre cachée vient au milieu, sans dépasser les bords', () => {
    expect(scrollToShow(0, 600, 40, 300, 800)).toBe(470);
    expect(scrollToShow(0, 740, 40, 300, 800)).toBe(500);
    expect(scrollToShow(400, 20, 40, 300, 800)).toBe(0);
    expect(scrollToShow(0, 20, 40, 300, 200)).toBe(0);
  });
});
