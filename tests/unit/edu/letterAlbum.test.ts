import { describe, expect, it } from 'vitest';
import { LetterAlbum, nameLetters } from '../../../src/edu/LetterAlbum';

describe('Normalisation du prénom (album 1)', () => {
  it('majuscules, accents retirés, tirets et espaces ignorés', () => {
    expect(nameLetters('Basile')).toEqual(['B', 'A', 'S', 'I', 'L', 'E']);
    expect(nameLetters('léa-rose')).toEqual(['L', 'E', 'A', 'R', 'O', 'S', 'E']);
    expect(nameLetters(' Zoë  Çà ')).toEqual(['Z', 'O', 'E', 'C', 'A']);
    expect(nameLetters('Chloé')).toEqual(['C', 'H', 'L', 'O', 'E']);
  });

  it('ligatures dépliées, le reste ignoré', () => {
    expect(nameLetters('Lætitia')).toEqual(['L', 'A', 'E', 'T', 'I', 'T', 'I', 'A']);
    expect(nameLetters("Œdipe d'Ys 2")).toEqual(['O', 'E', 'D', 'I', 'P', 'E', 'D', 'Y', 'S']);
  });

  it('les lettres en double sont des cases distinctes', () => {
    expect(nameLetters('Anna')).toEqual(['A', 'N', 'N', 'A']);
  });
});

describe('LetterAlbum — deux albums (GDD §10.2)', () => {
  it('d’abord les lettres du prénom, dans l’ordre', () => {
    const album = new LetterAlbum('Basile', [], []);
    expect(album.next()).toEqual({ letter: 'B', album: 'name', slot: 0 });
    expect(album.collect('B')).toMatchObject({ album: 'name', slot: 0, completed: false });
    expect(album.next()).toEqual({ letter: 'A', album: 'name', slot: 1 });
    expect(album.nameFilled).toBe(1);
  });

  it('les doublons se remplissent un à un', () => {
    const album = new LetterAlbum('Anna', [], []);
    for (const l of ['A', 'N', 'N']) album.collect(l);
    expect(album.next()).toEqual({ letter: 'A', album: 'name', slot: 3 });
    expect(album.collect('A')).toMatchObject({ album: 'name', slot: 3, completed: true });
    expect(album.nameComplete).toBe(true);
  });

  it('puis le reste de l’alphabet, par ordre alphabétique, dans un second album', () => {
    const album = new LetterAlbum('Basile', ['B', 'A', 'S', 'I', 'L', 'E'], []);
    expect(album.nameComplete).toBe(true);
    expect(album.restSlots).toEqual([...'CDFGHJKMNOPQRTUVWXYZ']);
    expect(album.next()).toEqual({ letter: 'C', album: 'rest', slot: 0 });
    expect(album.collect('C')).toMatchObject({ album: 'rest', slot: 0 });
    expect(album.next()?.letter).toBe('D');
  });

  it('les deux albums complets : plus rien à collecter, sans erreur', () => {
    const rest = [...'CDFGHJKMNOPQRTUVWXYZ'];
    const album = new LetterAlbum('Basile', [...'BASILE'], rest);
    expect(album.restComplete).toBe(true);
    expect(album.next()).toBeNull();
    expect(album.collect('Q')).toBeNull();
  });

  it('une lettre hors de son tour ne compte pas (la collecte suit l’ordre)', () => {
    const album = new LetterAlbum('Basile', [], []);
    expect(album.collect('L')).toBeNull();
    expect(album.nameFilled).toBe(0);
  });

  it('se sauvegarde et se relit', () => {
    const album = new LetterAlbum('Anna', [], []);
    album.collect('A');
    album.collect('N');
    const again = new LetterAlbum('Anna', album.save().nameLetters, album.save().alphabet);
    expect(again.nameFilled).toBe(2);
  });

  it('changer de prénom : l’album 1 suit le nouveau prénom (accents et casse ignorés)', () => {
    expect(new LetterAlbum('DANIÉL', [...'DAN'], []).nameFilled).toBe(3);
    const lea = new LetterAlbum('Léa', [...'DAN'], ['B', 'L']);
    expect(lea.nameSlots).toEqual(['L', 'E', 'A']);
    expect(lea.nameFilled).toBe(0);
    // L'album 2 de Léa ne contient pas ses lettres ; le B déjà trouvé reste trouvé.
    expect(lea.restSlots.includes('L')).toBe(false);
    expect(lea.restFilled('B')).toBe(true);
  });

  it('prénom sans lettre latine : directement l’alphabet entier', () => {
    const album = new LetterAlbum('李', [], []);
    expect(album.nameSlots).toEqual([]);
    expect(album.restSlots).toHaveLength(26);
    expect(album.next()).toEqual({ letter: 'A', album: 'rest', slot: 0 });
  });

  it('lettres collectées (wagon-lettres du dépôt) : sans doublon, prénom d’abord', () => {
    const album = new LetterAlbum('Anna', [...'ANN'], ['Z', 'B']);
    expect(album.collected()).toEqual(['A', 'N', 'B', 'Z']);
  });
});

describe('Sans prénom (addendum 0.9 §3.3)', () => {
  it('l’album vise l’alphabet, de A à Z ; premier palier (loco Étoile) à 6 lettres', () => {
    const album = new LetterAlbum('', [], []);
    expect(album.nameSlots).toEqual([]);
    expect(album.restSlots).toHaveLength(26);
    expect(album.next()).toEqual({ letter: 'A', album: 'rest', slot: 0 });
    for (const l of 'ABCDE') {
      expect(album.collect(l)).not.toBeNull();
      expect(album.firstGoal).toBe(false);
    }
    album.collect('F');
    expect(album.firstGoal).toBe(true);
    expect(album.collected()).toEqual([...'ABCDEF']);
  });

  it('avec un prénom, le premier palier est le prénom complet (même avec 6 lettres ailleurs)', () => {
    const album = new LetterAlbum('Léa', [], [...'BCDFGH']);
    expect(album.firstGoal).toBe(false);
    for (const l of 'LEA') album.collect(l);
    expect(album.firstGoal).toBe(true);
  });
});
