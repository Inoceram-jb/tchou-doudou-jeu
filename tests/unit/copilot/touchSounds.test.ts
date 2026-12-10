import { describe, expect, it } from 'vitest';
import { touchSounds } from '../../../src/copilot/touchSounds';

describe('touchSounds : un boing et un ding au plus par clic du copilote', () => {
  it('fait boing sur un objet ou le train, ding sur une maison', () => {
    expect(touchSounds([{ kind: 'object' }])).toEqual({ boing: true, ding: false });
    expect(touchSounds([{ kind: 'train' }])).toEqual({ boing: true, ding: false });
    expect(touchSounds([{ kind: 'house', name: 'house', color: 'tomato' }])).toEqual({
      boing: false,
      ding: true,
    });
  });

  it('l’avion dit son chiffre : ni boing ni ding (recette 0.8)', () => {
    expect(touchSounds([{ kind: 'line', line: 'n4' }])).toEqual({ boing: false, ding: false });
  });

  it('laisse un animal endormi en paix : ni cri ni boing (0.6 D)', () => {
    expect(touchSounds([{ kind: 'animal', sound: null }])).toEqual({ boing: false, ding: false });
  });

  it('ne compte qu’un boing pour plusieurs objets touchés d’un coup', () => {
    expect(
      touchSounds([{ kind: 'object' }, { kind: 'train' }, { kind: 'animal', sound: 'moo' }]),
    ).toEqual({ boing: true, ding: false });
  });
});
