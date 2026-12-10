// Découpe de la prise de voix (jalon V), l'analyse fine : niveau et voix de chaque trame de 10 ms,
// puis les répliques. Un souffle, un clic de souris ou un bruit de bouche n'ont pas de hauteur
// (pas de voix) : ils comptent comme du silence, même au milieu des 2 s de pause.
import type { Span } from './voiceSplit.ts';

/** Durée d'une trame (s). */
export const FRAME = 0.01;
const FLOOR_DB = -120;

/** Niveau efficace (dB) de chaque trame de 10 ms. */
export function frameLevels(samples: Float32Array, rate: number): Float32Array {
  const hop = Math.round(rate * FRAME);
  const out = new Float32Array(Math.floor(samples.length / hop));
  for (let f = 0; f < out.length; f++) {
    let sum = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) sum += samples[i]! * samples[i]!;
    out[f] = sum > 0 ? Math.max(FLOOR_DB, 10 * Math.log10(sum / hop)) : FLOOR_DB;
  }
  return out;
}

/** Bruit de la pièce (dB) : la médiane des trames du début, qu'un clic de départ ne fausse pas. */
export function roomLevel(levels: Float32Array, seconds = 2.5): number {
  const head = [...levels.slice(0, Math.max(1, Math.round(seconds / FRAME)))].sort((a, b) => a - b);
  return head[Math.floor(head.length / 2)] ?? FLOOR_DB;
}

/** Une hauteur entre 80 et 400 Hz : pic d'autocorrélation normalisée, net et assez haut. */
const MIN_F0 = 80;
const MAX_F0 = 400;
const WINDOW = 0.04;
const PEAK = 0.6;
const PROMINENCE = 0.15;

/**
 * Trames voisées (1) : une voyelle, un « m », un « l » ont une hauteur ; un souffle, un « s »,
 * un clic n'en ont pas. Cherchée seulement au-dessus de `minDb` (le seuil de silence).
 */
export function voicedFrames(
  samples: Float32Array,
  rate: number,
  levels: Float32Array,
  minDb: number,
): Uint8Array {
  const hop = Math.round(rate * FRAME);
  const w = Math.round(rate * WINDOW);
  const lo = Math.floor(rate / MAX_F0) - 1;
  const hi = Math.ceil(rate / MIN_F0) + 1;
  const r = new Float64Array(hi + 1);
  const out = new Uint8Array(levels.length);
  for (let f = 0; f < levels.length; f++) {
    if (levels[f]! <= minDb) continue;
    const s = f * hop + (hop >> 1) - (w >> 1);
    if (s < 0 || s + w + hi > samples.length) continue;
    let e0 = 0;
    for (let i = s; i < s + w; i++) e0 += samples[i]! * samples[i]!;
    let eLag = 0;
    for (let i = s + lo; i < s + lo + w; i++) eLag += samples[i]! * samples[i]!;
    for (let lag = lo; lag <= hi; lag++) {
      let cross = 0;
      for (let i = s; i < s + w; i++) cross += samples[i]! * samples[i + lag]!;
      r[lag] = e0 > 0 && eLag > 0 ? cross / Math.sqrt(e0 * eLag) : 0;
      eLag += samples[s + lag + w]! ** 2 - samples[s + lag]! ** 2;
    }
    let lowest = r[lo]!;
    for (let lag = lo + 1; lag < hi; lag++) {
      lowest = Math.min(lowest, r[lag]!);
      const peak = r[lag]! >= PEAK && r[lag]! > r[lag - 1]! && r[lag]! >= r[lag + 1]!;
      if (peak && r[lag]! - lowest >= PROMINENCE) {
        out[f] = 1;
        break;
      }
    }
  }
  return out;
}

export interface LineOptions {
  /** Seuil de silence (dB). */
  readonly silenceDb: number;
  /** Silence (ou souffle) qui sépare deux répliques (s). */
  readonly gap: number;
  /**
   * Un bruit bref à moins de tant de la voix lui appartient, de proche en proche (le « te » de
   * « verte » après sa tenue).
   */
  readonly attach: number;
  /**
   * Après la voix, un bruit qui la touche presque (à moins de tant) lui appartient, même long :
   * un « te » un peu voisé (« teu »). On n'inspire pas si vite après avoir parlé.
   */
  readonly touch: number;
  /** Au-delà de cette durée (s), un bruit détaché est un souffle, pas une consonne. */
  readonly maxBurst: number;
  /** Une réplique ne commence pas plus tôt que tant avant sa voix (le « s » de « Six »). */
  readonly maxOnset: number;
  /** Ni ne finit plus tard que tant après (« Quatre », « Neuf » : une fin sourde). */
  readonly maxCoda: number;
  /** Voix minimale d'une réplique (s) : un claquement de langue n'en est pas une. */
  readonly minVoiced: number;
  /** Durée minimale d'une réplique (s). */
  readonly minSpeech: number;
}

interface Island {
  readonly from: number;
  readonly to: number;
  readonly voiced: number;
  readonly firstVoiced: number;
  readonly lastVoiced: number;
}

/** Les sons au-dessus du seuil, d'un seul tenant (en trames, `to` exclu). */
function islands(levels: Float32Array, voiced: Uint8Array, silenceDb: number): Island[] {
  const out: Island[] = [];
  let f = 0;
  while (f < levels.length) {
    if (levels[f]! <= silenceDb) {
      f++;
      continue;
    }
    const from = f;
    let count = 0;
    let first = -1;
    let last = -1;
    for (; f < levels.length && levels[f]! > silenceDb; f++)
      if (voiced[f]) {
        count++;
        if (first < 0) first = f;
        last = f;
      }
    out.push({ from, to: f, voiced: count, firstVoiced: first, lastVoiced: last });
  }
  return out;
}

const toSpan = (from: number, to: number): Span => ({ start: from * FRAME, end: to * FRAME });

/**
 * Les répliques : des sons avec de la voix, réunis tant que le silence (souffles compris) qui les
 * sépare dure moins de `gap`. Le reste (souffles, clics, bruits de bouche) : `noises`.
 */
export function findLines(
  levels: Float32Array,
  voiced: Uint8Array,
  o: LineOptions,
): { lines: Span[]; noises: Span[] } {
  const frames = (s: number) => Math.round(s / FRAME);
  const all = islands(levels, voiced, o.silenceDb);
  const isVoice = (i: Island) => i.voiced >= frames(o.minVoiced);
  const groups: { from: number; to: number; firstVoiced: number; lastVoiced: number }[] = [];
  for (const i of all.filter(isVoice)) {
    const last = groups.at(-1);
    if (last && i.from - last.to < frames(o.gap)) {
      last.to = i.to;
      last.lastVoiced = i.lastVoiced;
    } else groups.push({ ...i });
  }
  const noises = all.filter((i) => !isVoice(i));
  // Les bruits brefs collés à la voix, de proche en proche (le « t » de « verte » après sa
  // tenue) ; un souffle (bruit long), ou un bruit que les bornes couperaient, arrête la recherche.
  const brief = (n: Island) => n.to - n.from <= frames(o.maxBurst);
  const lines = groups.map((g) => {
    const earliest = g.firstVoiced - frames(o.maxOnset);
    const latest = g.lastVoiced + 1 + frames(o.maxCoda);
    let { from, to } = g;
    for (const n of noises.filter((n) => n.from >= g.to)) {
      if (n.from - to <= frames(o.touch)) {
        to = Math.min(n.to, latest);
        continue;
      }
      if (!brief(n) || n.from - to > frames(o.attach) || n.to > latest) break;
      to = n.to;
    }
    for (const n of noises.filter((n) => n.to <= g.from).reverse()) {
      if (!brief(n) || from - n.to > frames(o.attach) || n.from < earliest) break;
      from = n.from;
    }
    return { from: Math.max(from, earliest), to: Math.min(to, latest) };
  });
  const kept = lines.filter((l) => l.to - l.from >= frames(o.minSpeech));
  const inside = (n: Island) => kept.some((l) => n.from < l.to && n.to > l.from);
  return {
    lines: kept.map((l) => toSpan(l.from, l.to)),
    noises: [...lines.filter((l) => !kept.includes(l)), ...noises.filter((n) => !inside(n))]
      .sort((a, b) => a.from - b.from)
      .map((n) => toSpan(n.from, n.to)),
  };
}
