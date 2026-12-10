import { describe, expect, it } from 'vitest';
import { CINEMATIC_SECONDS, MAX_WAIT, SurpriseQueue } from '../../../src/unlocks/SurpriseQueue';

describe('SurpriseQueue — une cinématique de 5 s à la fois (GDD §12)', () => {
  it('commence dès que le jeu est prêt, finit au bout de 5 s', () => {
    const q = new SurpriseQueue();
    q.push(['starLoco']);
    expect(q.update(0.1, true)).toEqual({ started: 'starLoco' });
    expect(q.showing).toBe('starLoco');
    expect(q.update(CINEMATIC_SECONDS - 0.2, true)).toEqual({});
    expect(q.update(0.2, true)).toEqual({ ended: 'starLoco' });
    expect(q.showing).toBeNull();
  });

  it('les suivantes attendent leur tour', () => {
    const q = new SurpriseQueue();
    q.push(['hats', 'duckWhistle']);
    q.update(0.1, true);
    q.update(CINEMATIC_SECONDS, true);
    expect(q.update(0.1, true)).toEqual({ started: 'duckWhistle' });
  });

  it('attend que le jeu soit prêt (voix libre…), mais pas plus de quelques secondes', () => {
    const q = new SurpriseQueue();
    q.push(['hats']);
    expect(q.update(1, false)).toEqual({});
    expect(q.update(MAX_WAIT, false, true)).toEqual({ started: 'hats' });
  });

  it('jamais pendant une pause (dépôt, menu parent, fondu)', () => {
    const q = new SurpriseQueue();
    q.push(['hats']);
    expect(q.update(MAX_WAIT + 5, false, false)).toEqual({});
    expect(q.update(0.1, true, true)).toEqual({ started: 'hats' });
  });

  it('une surprise déjà en file n’est pas ajoutée deux fois', () => {
    const q = new SurpriseQueue();
    q.push(['hats']);
    q.push(['hats']);
    q.update(0.1, true);
    q.update(CINEMATIC_SECONDS, true);
    expect(q.update(0.1, true)).toEqual({});
  });
});
