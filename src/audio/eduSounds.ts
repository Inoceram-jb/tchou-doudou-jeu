import { noise } from './synths';

/**
 * Sons de l'éveil (GDD §10, §18 : chaque action a au moins deux retours) : « pop » du
 * ballon, petit carillon de fête, fanfare de la Gare de {prénom}, sifflet du chef de gare,
 * feu d'artifice, « ding » d'un chiffre ou d'une lettre. Doux, sans aigu agressif.
 */
type Synth = (ctx: BaseAudioContext, out: AudioNode, t: number) => void;

/** Note avec enveloppe : attaque brève, décroissance exponentielle. */
function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  freq: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'sine',
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Bruit filtré bref (pop, crépitement). */
function burst(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  freq: number,
  dur: number,
  gain: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(env).connect(out);
  src.start(t, (t * 7.3) % 0.8);
  src.stop(t + dur + 0.02);
}

const pop: Synth = (ctx, out, t) => {
  burst(ctx, out, t, 1400, 0.09, 0.5);
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.12);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.35, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + 0.16);
};

/** Arpège joyeux do-mi-sol-do. */
const cheer: Synth = (ctx, out, t) => {
  [523, 659, 784, 1047].forEach((f, i) => {
    note(ctx, out, t + i * 0.09, f, 0.5, 0.16, 'triangle');
    note(ctx, out, t + i * 0.09, f * 2, 0.3, 0.03);
  });
};

/** Petite fanfare « ta-ta-ta-taaa » (sol-do-mi-sol). */
const fanfare: Synth = (ctx, out, t) => {
  const steps: readonly [number, number, number][] = [
    [392, 0, 0.16],
    [523, 0.18, 0.16],
    [659, 0.36, 0.16],
    [784, 0.54, 0.7],
  ];
  for (const [f, at, dur] of steps) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    filter.connect(out);
    note(ctx, filter, t + at, f, dur + 0.15, 0.12, 'sawtooth');
    note(ctx, filter, t + at, f * 1.005, dur + 0.15, 0.08, 'square');
  }
};

/** Sifflet à roulette du chef de gare : deux coups trillés. */
const stationWhistle: Synth = (ctx, out, t) => {
  for (const [at, dur] of [
    [0, 0.22],
    [0.32, 0.5],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.frequency.value = 2300;
    const trill = ctx.createOscillator();
    trill.frequency.value = 28;
    const depth = ctx.createGain();
    depth.gain.value = 140;
    trill.connect(depth).connect(osc.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t + at);
    env.gain.exponentialRampToValueAtTime(0.09, t + at + 0.02);
    env.gain.setValueAtTime(0.09, t + at + dur - 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    osc.connect(env).connect(out);
    osc.start(t + at);
    trill.start(t + at);
    osc.stop(t + at + dur + 0.02);
    trill.stop(t + at + dur + 0.02);
  }
};

/** Feu d'artifice : sifflement qui monte, puis bouquets crépitants. */
const firework: Synth = (ctx, out, t) => {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(500, t);
  osc.frequency.exponentialRampToValueAtTime(1500, t + 0.6);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.05, t + 0.1);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + 0.65);
  for (let i = 0; i < 3; i++) {
    const at = t + 0.65 + i * 0.35;
    burst(ctx, out, at, 300, 0.4, 0.45);
    for (let k = 0; k < 6; k++) burst(ctx, out, at + 0.12 + k * 0.05, 3000, 0.03, 0.12);
  }
};

/** « Ding » clair (chiffre, lettre). */
const ding: Synth = (ctx, out, t) => {
  note(ctx, out, t, 1568, 0.6, 0.12);
  note(ctx, out, t, 2349, 0.35, 0.05);
};

/**
 * Coup de baguette magique du copilote (GDD §11) : un scintillement qui monte (sol-si-ré-sol),
 * doux, avec une harmonique cristalline.
 */
const magic: Synth = (ctx, out, t) => {
  [784, 988, 1175, 1568, 1976].forEach((f, i) => {
    note(ctx, out, t + i * 0.055, f, 0.45, 0.07);
    note(ctx, out, t + i * 0.055 + 0.02, f * 3, 0.18, 0.012);
  });
};

/**
 * Un coup de la cloche du passage à niveau : plus grave que le « ding » des chiffres, une cloche
 * de métal (partiels inharmoniques), brève pour laisser respirer entre deux coups.
 */
export function crossingDing(ctx: BaseAudioContext, out: AudioNode, t: number): void {
  note(ctx, out, t, 1046, 0.34, 0.16, 'triangle');
  note(ctx, out, t, 2510, 0.16, 0.04);
  note(ctx, out, t, 3480, 0.08, 0.018);
}

export type EduSynth =
  'pop' | 'cheer' | 'fanfare' | 'stationWhistle' | 'firework' | 'ding' | 'magic';

export const EDU_SYNTHS: Readonly<Record<EduSynth, Synth>> = {
  pop,
  cheer,
  fanfare,
  stationWhistle,
  firework,
  ding,
  magic,
};
