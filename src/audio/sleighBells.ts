import type { Hit } from './soundFiles';

/**
 * Grelots du traîneau du Père Noël (addendum 0.8.1, B) : `public/audio/sfx/sleighbells.mp3`
 * (candidats fal, choisis à l'oreille), sinon cette synthèse : des secousses de grelots sur un petit
 * rythme de galop (ta-ta-tam), qui montent puis s'éloignent.
 */
export const SLEIGH_BELLS_SAMPLE = 'sleighbells';
export const SLEIGH_BELLS = { seconds: 3.6, stride: 0.42, level: 0.05 } as const;
/** Une foulée : trois secousses, la dernière plus forte. */
const STRIDE: readonly (readonly [number, number])[] = [
  [0, 0.7],
  [0.09, 0.6],
  [0.2, 1],
];
/** Les grelots d'une secousse (Hz), un peu désaccordés entre eux. */
const BELLS = [2960, 3520, 4180, 5240] as const;

/** Les secousses, foulée après foulée : `level` monte puis retombe (il passe, puis s'en va). */
export function sleighBellHits(): Hit[] {
  const { seconds, stride } = SLEIGH_BELLS;
  const hits: Hit[] = [];
  for (let start = 0; start < seconds; start += stride) {
    const swell = Math.sin((Math.PI * start) / seconds);
    STRIDE.forEach(([at, level], i) => {
      hits.push({ at: start + at, level: level * (0.25 + 0.75 * swell), pitch: 1 + 0.02 * i });
    });
  }
  return hits;
}

/** Une secousse : chaque grelot tinte brièvement. */
function jingle(ctx: BaseAudioContext, out: AudioNode, t: number, hit: Hit): void {
  BELLS.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * hit.pitch, t + i * 0.008);
    const env = ctx.createGain();
    const peak = Math.max(0.0002, SLEIGH_BELLS.level * hit.level * (1 - i * 0.15));
    const start = t + i * 0.008;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    osc.connect(env).connect(out);
    osc.start(start);
    osc.stop(start + 0.18);
  });
}

/** Les grelots en synthèse, à partir de `t`. */
export function sleighBells(ctx: BaseAudioContext, out: AudioNode, t: number): void {
  for (const hit of sleighBellHits()) jingle(ctx, out, t + hit.at, hit);
}
