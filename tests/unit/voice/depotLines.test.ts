import { describe, expect, it } from 'vitest';
import { BASE_COLORS } from '../../../src/models/palette';
import { MAX_WAGONS } from '../../../src/train/catalog';
import { COLOR_LINE, letterLine, lineText, wagonCountLine } from '../../../src/voice/voiceLines';

describe('Répliques du dépôt (voice-script : couleurs, comptage, lettres)', () => {
  it('chaque couleur de base a sa réplique courte', () => {
    expect(BASE_COLORS.map((c) => lineText(COLOR_LINE[c], {}))).toEqual([
      'Rouge !',
      'Bleu !',
      'Jaune !',
      'Vert !',
      'Orange !',
      'Violet !',
    ]);
  });

  it('comptage des wagons de 1 à 8, au singulier puis au pluriel', () => {
    const texts = Array.from({ length: MAX_WAGONS }, (_, i) =>
      lineText(wagonCountLine(i + 1)!, {}),
    );
    expect(texts[0]).toBe('Un wagon !');
    expect(texts[2]).toBe('Trois wagons !');
    expect(texts[7]).toBe('Huit wagons !');
    expect(wagonCountLine(0)).toBeNull();
    expect(wagonCountLine(9)).toBeNull();
    expect(lineText('trainFull', {})).toBe('Huit wagons, le train est plein !');
  });

  it('chaque lettre a sa réplique', () => {
    expect(lineText(letterLine('D')!, {})).toBe('D !');
    expect(letterLine('é')).toBeNull();
  });
});

describe('Répliques des événements (GDD §17.3)', () => {
  it('« Oh ! Une vache ! Siffle ! » et les nombres de 1 à 10', async () => {
    const { numberLine } = await import('../../../src/voice/voiceLines');
    expect(lineText('cowOnTrack', {})).toBe('Oh ! Une vache ! Siffle !');
    expect(lineText(numberLine(3)!, {})).toBe('Trois !');
    expect(lineText(numberLine(10)!, {})).toBe('Dix !');
    expect(numberLine(11)).toBeNull();
  });
});
