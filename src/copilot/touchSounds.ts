import type { TouchResult } from './WorldTouch';

/**
 * Bruitages d'un clic du copilote (GDD §11) : un seul boing (objet, train) et un seul « ding »
 * (maison) par clic, même si plusieurs objets réagissent. Un animal qui ne réagit pas (endormi,
 * ou déjà en train de réagir) ne fait rien (0.6 D) ; celui qui réagit crie (bus `animalSound`).
 */
export function touchSounds(results: readonly TouchResult[]): { boing: boolean; ding: boolean } {
  return {
    boing: results.some((r) => r.kind === 'object' || r.kind === 'train'),
    ding: results.some((r) => r.kind === 'house'),
  };
}
