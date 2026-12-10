import { describe, expect, it } from 'vitest';
import { canResume, playThroughSilentSwitch } from '../../../src/audio/audioSession';

describe('canResume (addendum 0.8 D) : retour dans le jeu après un appel ou un verrouillage', () => {
  it('suspendu (pas encore de geste) ou interrompu (Safari : appel, écran verrouillé) : on relance', () => {
    expect(canResume('suspended')).toBe(true);
    expect(canResume('interrupted')).toBe(true);
  });

  it('en marche ou fermé : rien', () => {
    expect(canResume('running')).toBe(false);
    expect(canResume('closed')).toBe(false);
  });
});

describe('playThroughSilentSwitch (addendum 0.8 §1, son) : iPhone en mode silencieux', () => {
  it('Safari : la session audio passe en lecture, le jeu sonne quand même', () => {
    const nav = { audioSession: { type: 'auto' } };
    playThroughSilentSwitch(nav);
    expect(nav.audioSession.type).toBe('playback');
  });

  it('ailleurs (pas de session audio) : rien, sans erreur', () => {
    expect(() => playThroughSilentSwitch({})).not.toThrow();
  });
});
