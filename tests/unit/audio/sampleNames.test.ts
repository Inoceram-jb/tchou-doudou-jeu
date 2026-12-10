import { describe, expect, it } from 'vitest';
import { sampleName } from '../../../src/audio/sampleNames';

describe('Fichiers son déposés (public/audio/sfx|ambience)', () => {
  it('nom du son = nom du fichier sans extension ni numéro de variante', () => {
    expect(sampleName('moo.mp3')).toBe('moo');
    expect(sampleName('moo-2.ogg')).toBe('moo');
    expect(sampleName('moo_3.wav')).toBe('moo');
    expect(sampleName('crickets.m4a')).toBe('crickets');
    expect(sampleName('Birds.MP3')).toBe('birds');
  });

  it('les autres fichiers sont ignorés', () => {
    expect(sampleName('.gitkeep')).toBeNull();
    expect(sampleName('LISEZMOI.txt')).toBeNull();
    expect(sampleName('.mp3')).toBeNull();
  });
});
