/** La session audio de Safari (16.4 et plus), absente des types du DOM. */
interface WithAudioSession {
  audioSession?: { type: string };
}

/**
 * iPhone en mode silencieux (addendum 0.8 §1) : Safari coupe le Web Audio, sauf si la session
 * audio est en `playback` (comme une musique). À faire avant de créer l'`AudioContext`.
 * Ailleurs, rien.
 */
export function playThroughSilentSwitch(nav: object): void {
  const session = (nav as WithAudioSession).audioSession;
  if (session) session.type = 'playback';
}

/**
 * Le contexte est-il à relancer au prochain geste ? Pas encore de geste (`suspended`), ou, sur
 * Safari, coupé par un appel ou l'écran verrouillé (`interrupted`, absent des types du DOM).
 */
export function canResume(state: string): boolean {
  return state === 'suspended' || state === 'interrupted';
}
