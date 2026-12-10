import { describe, expect, it } from 'vitest';
import {
  FRAME,
  findLines,
  frameLevels,
  roomLevel,
  voicedFrames,
  type LineOptions,
} from '../../../scripts/lib/voiceFrames';

const RATE = 16000;

/** Bruit blanc déterministe (Math.random interdit), dans [−1, 1]. */
function noise(n: number, seed = 1): Float32Array {
  const out = new Float32Array(n);
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    out[i] = s / 2 ** 31 - 1;
  }
  return out;
}

/** Voyelle : 150 Hz et ses harmoniques. */
function vowel(seconds: number, f0 = 150, amp = 0.3): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++)
    for (let h = 1; h <= 5; h++) out[i]! += (amp / h) * Math.sin((2 * Math.PI * f0 * h * i) / RATE);
  return out;
}

describe('voice-split : niveau et voix, trame par trame (10 ms)', () => {
  it('niveau efficace de chaque trame, en dB', () => {
    const half = new Float32Array(RATE / 10).fill(0.5);
    const levels = frameLevels(half, RATE);
    expect(levels.length).toBe(10);
    expect(levels[0]).toBeCloseTo(-6.02, 1);
    expect(frameLevels(new Float32Array(160), RATE)[0]).toBe(-120);
  });

  it('bruit de la pièce : la médiane du début, que le clic de départ ne fausse pas', () => {
    const levels = new Float32Array(300).fill(-66);
    levels[30] = -1;
    levels[31] = -3;
    expect(roomLevel(levels)).toBe(-66);
  });

  it('une voyelle a une hauteur ; un souffle (bruit, même sourd) n’en a pas', () => {
    const hum = vowel(0.5);
    const voicedHum = voicedFrames(hum, RATE, frameLevels(hum, RATE), -60);
    expect([...voicedHum.slice(5, 45)].every(Boolean)).toBe(true);
    // Haute (enfantine) ou grave : de 80 à 400 Hz.
    for (const f0 of [90, 350]) {
      const v = vowel(0.3, f0);
      expect(
        [...voicedFrames(v, RATE, frameLevels(v, RATE), -60).slice(5, 25)].every(Boolean),
      ).toBe(true);
    }
    const hiss = noise(RATE / 2);
    expect(voicedFrames(hiss, RATE, frameLevels(hiss, RATE), -60).some(Boolean)).toBe(false);
    // Bruit sourd, corrélé d'un échantillon au suivant (souffle près du micro).
    const dull = noise(RATE / 2, 7);
    for (let i = 1; i < dull.length; i++) dull[i] = 0.95 * dull[i - 1]! + 0.05 * dull[i]!;
    expect(voicedFrames(dull, RATE, frameLevels(dull, RATE), -90).some(Boolean)).toBe(false);
  });

  it('pas de voix cherchée sous le seuil de silence', () => {
    const quiet = vowel(0.3, 150, 0.001);
    expect(voicedFrames(quiet, RATE, frameLevels(quiet, RATE), -40).some(Boolean)).toBe(false);
  });
});

/** Une prise décrite morceau par morceau : niveau (dB) et voix de chaque trame. */
type Piece = 'silence' | 'voice' | 'breath' | 'consonant' | 'click';
const LEVEL: Record<Piece, number> = {
  silence: -66,
  voice: -15,
  breath: -35,
  consonant: -28,
  click: -3,
};
function take(...pieces: [Piece, number][]) {
  const levels: number[] = [];
  const voiced: number[] = [];
  for (const [piece, seconds] of pieces)
    for (let i = 0; i < Math.round(seconds / FRAME); i++) {
      levels.push(LEVEL[piece]);
      voiced.push(piece === 'voice' ? 1 : 0);
    }
  return { levels: Float32Array.from(levels), voiced: Uint8Array.from(voiced) };
}
const OPTIONS: LineOptions = {
  silenceDb: -54,
  gap: 1.2,
  attach: 0.3,
  touch: 0.03,
  maxBurst: 0.15,
  maxOnset: 0.2,
  maxCoda: 0.5,
  minVoiced: 0.05,
  minSpeech: 0.15,
};
const lines = (t: ReturnType<typeof take>) => findLines(t.levels, t.voiced, OPTIONS);
const round = (spans: readonly { start: number; end: number }[]) =>
  spans.map((s) => [Number(s.start.toFixed(2)), Number(s.end.toFixed(2))]);

describe('voice-split : les répliques, entre les silences et les souffles', () => {
  it('un souffle au milieu des 2 s de pause ne coupe pas le silence en deux', () => {
    const t = take(
      ['silence', 3],
      ['voice', 0.5],
      ['silence', 0.8],
      ['breath', 0.4],
      ['silence', 0.8],
      ['voice', 0.6],
      ['silence', 2],
    );
    const found = lines(t);
    expect(round(found.lines)).toEqual([
      [3, 3.5],
      [5.5, 6.1],
    ]);
    expect(round(found.noises)).toEqual([[4.3, 4.7]]);
  });

  it('une inspiration détachée, même de 30 ms, part ; la consonne du début reste', () => {
    const found = lines(
      take(
        ['silence', 3],
        ['breath', 0.4],
        ['silence', 0.03],
        ['consonant', 0.12],
        ['voice', 0.3],
        ['consonant', 0.1],
        ['silence', 2],
      ),
    );
    expect(round(found.lines)).toEqual([[3.43, 3.95]]);
    expect(round(found.noises)).toEqual([[3, 3.4]]);
  });

  it('une inspiration collée à la voix : on garde 0,2 s avant la voix, pas plus', () => {
    const found = lines(take(['silence', 3], ['breath', 0.5], ['voice', 0.4], ['silence', 2]));
    expect(round(found.lines)).toEqual([[3.3, 3.9]]);
  });

  it('le « t » final de « Sept », détaché par sa tenue, reste dans la réplique', () => {
    const found = lines(
      take(['silence', 3], ['voice', 0.3], ['silence', 0.08], ['consonant', 0.05], ['silence', 2]),
    );
    expect(round(found.lines)).toEqual([[3, 3.43]]);
    expect(found.noises).toEqual([]);
  });

  it('le « te » de « verte », dit pour un enfant : longue tenue, puis deux bruits brefs', () => {
    // Relevé sur une vraie prise (15 novembre 2026) : le « t » 0,16 à 0,20 s après la voix.
    const found = lines(
      take(
        ['silence', 3],
        ['voice', 0.4],
        ['silence', 0.2],
        ['consonant', 0.05],
        ['silence', 0.08],
        ['consonant', 0.03],
        ['silence', 2],
      ),
    );
    expect(round(found.lines)).toEqual([[3, 3.76]]);
    expect(found.noises).toEqual([]);
  });

  it('un « te » plus long (« teu »), collé à la voix, reste ; borné à 0,5 s après elle', () => {
    // Relevé sur une vraie « La cabane verte ! » (16 novembre 2026) : 0,20 s, 20 ms après la voix.
    const te = take(
      ['silence', 3],
      ['voice', 0.4],
      ['silence', 0.02],
      ['consonant', 0.2],
      ['silence', 2],
    );
    expect(round(lines(te).lines)).toEqual([[3, 3.62]]);
    expect(lines(te).noises).toEqual([]);
    const sigh = take(
      ['silence', 3],
      ['voice', 0.4],
      ['silence', 0.02],
      ['breath', 0.8],
      ['silence', 2],
    );
    expect(round(lines(sigh).lines)).toEqual([[3, 3.9]]);
  });

  it('un souffle arrête la recherche : le bruit bref d’après n’est pas collé', () => {
    const found = lines(
      take(
        ['silence', 3],
        ['voice', 0.4],
        ['silence', 0.05],
        ['breath', 0.3],
        ['silence', 0.05],
        ['click', 0.02],
        ['silence', 2],
      ),
    );
    expect(round(found.lines)).toEqual([[3, 3.4]]);
    expect(round(found.noises)).toEqual([
      [3.45, 3.75],
      [3.8, 3.82],
    ]);
  });

  it('un clic de bouche 0,25 s avant la voix : ni lui, ni le silence qui le suit', () => {
    const found = lines(
      take(['silence', 3], ['click', 0.02], ['silence', 0.25], ['voice', 0.4], ['silence', 2]),
    );
    expect(round(found.lines)).toEqual([[3.27, 3.67]]);
    expect(round(found.noises)).toEqual([[3, 3.02]]);
  });

  it('une fin sourde (« Quatre », « Neuf ») : jusqu’à 0,5 s après la voix', () => {
    const found = lines(take(['silence', 3], ['voice', 0.4], ['consonant', 0.7], ['silence', 2]));
    expect(round(found.lines)).toEqual([[3, 3.9]]);
  });

  it('les clics du départ et de l’arrêt ne sont pas des répliques', () => {
    const found = lines(
      take(
        ['silence', 0.3],
        ['click', 0.02],
        ['silence', 2.68],
        ['voice', 0.5],
        ['silence', 2],
        ['click', 0.02],
      ),
    );
    expect(round(found.lines)).toEqual([[3, 3.5]]);
    expect(round(found.noises)).toEqual([
      [0.3, 0.32],
      [5.5, 5.52],
    ]);
  });

  it('deux mots séparés de moins de 1,2 s : une seule réplique', () => {
    const found = lines(
      take(['silence', 3], ['voice', 0.3], ['silence', 0.5], ['voice', 0.4], ['silence', 2]),
    );
    expect(round(found.lines)).toEqual([[3, 4.2]]);
  });

  it('un claquement voisé trop court n’est pas une réplique', () => {
    const found = lines(take(['silence', 3], ['voice', 0.03], ['silence', 2], ['voice', 0.4]));
    expect(round(found.lines)).toEqual([[5.03, 5.43]]);
    expect(round(found.noises)).toEqual([[3, 3.03]]);
  });
});
