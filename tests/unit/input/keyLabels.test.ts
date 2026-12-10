import { describe, expect, it } from 'vitest';
import { keyLabelsVersion, learnKeyLabel } from '../../../src/input/keyLabels';
import { keyGlyph } from '../../../src/ui/buttonGlyphs';

describe('touches : ce qui est écrit dessus (AZERTY)', () => {
  it('KeyQ porte un A sur un clavier AZERTY : on montre A une fois appris', () => {
    expect(keyGlyph('KeyQ').symbol).toBe('Q');
    const before = keyLabelsVersion();
    learnKeyLabel('KeyQ', 'a');
    expect(keyGlyph('KeyQ').symbol).toBe('A');
    expect(keyLabelsVersion()).toBe(before + 1);
    learnKeyLabel('KeyQ', 'A');
    expect(keyLabelsVersion()).toBe(before + 1); // Rien de nouveau : pas de nouveau dessin.
  });

  it('seulement les lettres : chiffres, flèches et touches mortes gardent leur dessin', () => {
    learnKeyLabel('Digit1', '&');
    learnKeyLabel('KeyZ', 'Dead');
    expect(keyGlyph('Digit1').symbol).toBe('1');
    expect(keyGlyph('KeyZ').symbol).toBe('Z');
  });
});
