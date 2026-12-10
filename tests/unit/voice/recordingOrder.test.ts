import { describe, expect, it } from 'vitest';
import { nameLetters, recordingOrder, takePlan } from '../../../scripts/lib/voiceOrder';
import { RECORDED_NAME } from '../../../src/save/constants';
import { VOICE_LINES } from '../../../src/voice/voiceLines';

// La feuille réelle : le prénom des clips, ses lettres (les numéros en dépendent).
const NAME = RECORDED_NAME;
const LETTERS = nameLetters(NAME);

describe('Feuille d’enregistrement (VX1) : l’ordre de la prise', () => {
  it('chaque réplique du catalogue une seule fois, numérotée sans trou', () => {
    const lines = recordingOrder(NAME);
    expect(lines.map((l) => l.n)).toEqual(lines.map((_, i) => i + 1));
    const keys = lines.map((l) => l.key);
    expect(new Set(keys).size).toBe(keys.length);
    // Toutes, sauf « X comme {prénom} ! » pour les lettres absentes du prénom.
    const absent = new RegExp(`^letter_name_[^${LETTERS.join('')}]$`);
    const expected = Object.keys(VOICE_LINES).filter((k) => !absent.test(k));
    expect([...keys].sort()).toEqual(expected.sort());
  });

  it('les répliques de chaque partie d’abord, puis les lettres du prénom', () => {
    const lines = recordingOrder(NAME);
    expect(lines[0]?.block).toBe('À chaque partie');
    const firstLetter = lines.findIndex((l) => l.key.startsWith('letter_'));
    expect(lines[firstLetter]?.key).toBe(`letter_${LETTERS[0]}`);
    const second = LETTERS[1]!;
    expect(lines.find((l) => l.key === `letter_name_${second}`)?.text).toBe(
      `${second} comme ${NAME} !`,
    );
    expect(lines.at(-1)?.block).toBe('Sans prénom (0.9)');
  });

  it('les nouveautés de la 0.3 viennent après les 198 répliques de la 0.2, qui gardent leurs prises', () => {
    const lines = recordingOrder(NAME);
    expect(lines.findIndex((l) => l.block === 'Les nouveautés de la 0.3')).toBe(198);
    // Les fichiers des prises portent le numéro de leur première réplique : ceux de la 0.2 ne
    // bougent pas, les nouveautés ont leur propre prise (`prise-199.wav`).
    const starts = takePlan(lines, 35).map((t) => t[0]?.n);
    expect(starts).toEqual([1, 34, 55, 82, 109, 136, 168, 199]);
  });

  it('le Père Noël (0.8.1) après toutes les autres : les numéros déjà enregistrés ne bougent pas', () => {
    const lines = recordingOrder(NAME);
    const santa = lines.filter((l) => l.block === 'Le Père Noël (0.8.1)');
    expect(santa.map((l) => [l.n, l.text])).toEqual([
      [216, 'Ho ! Ho ! Ho ! Joyeux Noël !'],
      [217, 'Ho ! Ho ! Ho !'],
    ]);
    expect(lines.find((l) => l.key === 'alphabetCompleteNoName')?.n).toBe(215);
    expect(santa[0]?.tone).toMatch(/écho/);
  });

  it('sans prénom (0.9) : « Bonne nuit le train ! À demain ! » après le Père Noël', () => {
    const lines = recordingOrder(NAME);
    const last = lines.at(-1);
    expect([last?.n, last?.key, last?.text]).toEqual([
      218,
      'goodnightNoName',
      'Bonne nuit le train ! À demain !',
    ]);
    expect(last?.block).toBe('Sans prénom (0.9)');
    expect(last?.tone).toBe(lines.find((l) => l.key === 'goodnight')?.tone);
  });

  it('le prénom écrit en toutes lettres, sans accent ni doublon pour ses lettres', () => {
    expect(nameLetters('Zoé-Anaïs')).toEqual(['Z', 'O', 'E', 'A', 'N', 'I', 'S']);
    const zoe = recordingOrder('Zoé');
    expect(zoe.find((l) => l.key === 'stationName')?.text).toBe('La gare de Zoé !');
    expect(zoe.some((l) => l.key === 'letter_name_D')).toBe(false);
  });

  it('les prises : des blocs entiers tant qu’ils tiennent, un bloc trop long en parts égales', () => {
    const lines = (block: string, n: number) => Array.from({ length: n }, () => ({ block }));
    const plan = takePlan(
      [...lines('a', 6), ...lines('b', 3), ...lines('c', 23), ...lines('d', 2)],
      10,
    );
    expect(plan.map((t) => t.length)).toEqual([9, 8, 8, 7, 2]);
    expect(plan[0]!.map((l) => l.block).join('')).toBe('aaaaaabbb');
    expect(plan.slice(1, 4).every((t) => t.every((l) => l.block === 'c'))).toBe(true);
  });

  it('chaque prise de la feuille tient à l’écran (35 répliques au plus)', () => {
    const lines = recordingOrder(NAME);
    const plan = takePlan(lines, 35);
    expect(plan.flat()).toEqual(lines);
    expect(Math.max(...plan.map((t) => t.length))).toBeLessThanOrEqual(35);
  });

  it('chaque réplique a sa consigne de ton', () => {
    for (const l of recordingOrder(NAME)) expect(l.tone.length).toBeGreaterThan(5);
    expect(recordingOrder(NAME).find((l) => l.key === 'moonGoodnight')?.tone).toMatch(/chuchot/);
  });
});
