import type { HornVoice } from '../wagons/WagonEvents';
import { horn, type HornNote } from './locoSounds';
import type { SoundHandle } from './synths';

interface CarHorn {
  readonly notes: readonly HornNote[];
  /** Fréquence de coupure du filtre (Hz) et niveau. */
  readonly brightness: number;
  readonly level: number;
}

/**
 * Klaxons de petites voitures (addendum 0.3 §8), plus aigus et plus brefs que celui du diesel :
 * les voitures qui attendent font « pouet-pouet » (deux fois la même note), celles du wagon
 * répondent sur deux tons, plus haut.
 */
export const CAR_HORNS: Readonly<Record<HornVoice, CarHorn>> = {
  crossing: {
    notes: [
      { start: 0, dur: 0.16, freqs: [415, 523] },
      { start: 0.24, dur: 0.2, freqs: [415, 523] },
    ],
    brightness: 2400,
    level: 0.06,
  },
  wagon: {
    notes: [
      { start: 0, dur: 0.18, freqs: [587, 740] },
      { start: 0.24, dur: 0.26, freqs: [494, 622] },
    ],
    brightness: 3000,
    level: 0.055,
  },
};

export function carHorn(ctx: AudioContext, out: AudioNode, voice: HornVoice): SoundHandle {
  const h = CAR_HORNS[voice];
  return horn(ctx, out, 1, h.notes, h.brightness, h.level);
}
