import { describe, expect, it } from 'vitest';
import { BASE_COLORS } from '../../../src/models/palette';
import {
  CHALLENGE_OBJECTS,
  COUNT_ANIMALS,
  countLine,
  foundItLine,
  houseLine,
  howManyLine,
  letterNameLine,
  lineText,
  NO_NAME_LINE,
  passengersLine,
  usesName,
  VOICE_LINES,
  whereIsLine,
  type LineKey,
} from '../../../src/voice/voiceLines';

describe('Catalogue complet des répliques (GDD §17.3, M5)', () => {
  it('gares : « En voiture ! », passagers de 1 à 6, gare au prénom', () => {
    expect(lineText('allAboard', {})).toBe('En voiture !');
    expect(lineText(passengersLine(1)!, {})).toBe('Un passager !');
    expect(lineText(passengersLine(3)!, {})).toBe('Trois passagers !');
    expect(lineText(passengersLine(6)!, {})).toBe('Six passagers !');
    expect(passengersLine(7)).toBeNull();
    expect(lineText('stationName', { name: 'Léon' })).toBe('La gare de Léon !');
  });

  it('lettres du prénom : « L comme Léon ! », pour toute lettre', () => {
    expect(lineText(letterNameLine('L')!, { name: 'Léon' })).toBe('L comme Léon !');
    expect(lineText(letterNameLine('Z')!, { name: 'Zoé' })).toBe('Z comme Zoé !');
    expect(letterNameLine('é')).toBeNull();
    expect(lineText('albumComplete', { name: 'Léa' })).toContain('Léa');
  });

  it('défi « Où est… ? » : une question et une fête par couleur', () => {
    expect(lineText(whereIsLine('house', 'tomato'), {})).toBe(
      'Où est la maison rouge ? Siffle quand tu la vois !',
    );
    expect(lineText(foundItLine('house', 'violet'), {})).toBe('La voilà, la maison violette !');
    for (const c of BASE_COLORS) {
      expect(VOICE_LINES[whereIsLine('house', c)]).toBeDefined();
      expect(VOICE_LINES[foundItLine('house', c)]).toBeDefined();
    }
  });

  it('chaque bâtiment a son nom, accordé avec sa couleur (addendum 0.1.1, V1)', () => {
    expect(lineText(whereIsLine('building', 'tomato'), {})).toBe(
      "Où est l'immeuble rouge ? Siffle quand tu le vois !",
    );
    expect(lineText(whereIsLine('building', 'apple'), {})).toBe(
      "Où est l'immeuble vert ? Siffle quand tu le vois !",
    );
    expect(lineText(foundItLine('building', 'violet'), {})).toBe("Le voilà, l'immeuble violet !");
    expect(lineText(foundItLine('chalet', 'sky'), {})).toBe('Le voilà, le chalet bleu !');
    expect(lineText(whereIsLine('farm', 'apple'), {})).toBe(
      'Où est la ferme verte ? Siffle quand tu la vois !',
    );
    expect(lineText(foundItLine('cabin', 'violet'), {})).toBe('La voilà, la cabane violette !');
    for (const o of CHALLENGE_OBJECTS) {
      for (const c of BASE_COLORS) {
        expect(VOICE_LINES[whereIsLine(o, c)]).toBeDefined();
        expect(VOICE_LINES[foundItLine(o, c)]).toBeDefined();
        expect(VOICE_LINES[houseLine(o, c)]).toBeDefined();
      }
    }
  });

  it('défi « Combien ? » : la question puis « Trois moutons ! », de 2 à 5', () => {
    expect(lineText(howManyLine(), {})).toBe('On compte ?');
    expect(lineText(countLine('sheep', 3)!, {})).toBe('Trois moutons !');
    expect(lineText(countLine('cow', 2)!, {})).toBe('Deux vaches !');
    expect(countLine('sheep', 6)).toBeNull();
    for (const a of COUNT_ANIMALS) {
      for (let n = 2; n <= 5; n++) expect(countLine(a, n)).not.toBeNull();
    }
  });

  it('bornes : « Dix ! Bravo ! »', () => {
    expect(lineText('milestone10', {})).toBe('Dix ! Bravo !');
  });

  it('on sait quelles répliques contiennent le prénom (clips enregistrés avec lui)', () => {
    expect(usesName('bravoName')).toBe(true);
    expect(usesName('letter_name_D')).toBe(true);
    expect(usesName('bravo')).toBe(false);
    const all = Object.keys(VOICE_LINES) as LineKey[];
    expect(all.filter(usesName).length).toBeGreaterThan(26);
  });
});

describe('Copilote : « toucher le monde » (GDD §11, M6)', () => {
  it('une maison touchée : « La maison jaune ! », pour chaque couleur de base', () => {
    expect(lineText(houseLine('house', 'sun'), {})).toBe('La maison jaune !');
    expect(lineText(houseLine('house', 'tomato'), {})).toBe('La maison rouge !');
    expect(lineText(houseLine('house', 'violet'), {})).toBe('La maison violette !');
  });

  it('un immeuble touché n’est pas « la maison » : « L’immeuble bleu ! » (addendum 0.1.1, V1)', () => {
    expect(lineText(houseLine('building', 'sky'), {})).toBe("L'immeuble bleu !");
    expect(lineText(houseLine('farm', 'tomato'), {})).toBe('La ferme rouge !');
    expect(lineText(houseLine('chalet', 'apple'), {})).toBe('Le chalet vert !');
  });
});

describe('Sans prénom ou avec un autre (addendum 0.9 §3.3)', () => {
  it('« Bonne nuit le train ! À demain ! » a son clip sans prénom', () => {
    expect(NO_NAME_LINE.goodnight).toBe('goodnightNoName');
    expect(lineText('goodnightNoName', {})).toBe('Bonne nuit le train ! À demain !');
    expect(lineText('goodnight', { name: '' })).toBe(lineText('goodnightNoName', {}));
  });

  it('27 répliques à prénom restent en synthèse : les 26 « X comme … » et la gare', () => {
    const keys = Object.keys(VOICE_LINES) as LineKey[];
    const tts = keys.filter((k) => usesName(k) && NO_NAME_LINE[k] === undefined);
    expect(tts).toHaveLength(27);
    expect(tts.filter((k) => k.startsWith('letter_name_'))).toHaveLength(26);
    expect(tts).toContain('stationName');
    // Aucun clip sans prénom ne contient lui-même le prénom.
    for (const k of Object.values(NO_NAME_LINE)) expect(usesName(k)).toBe(false);
  });
});
