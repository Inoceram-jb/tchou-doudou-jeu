import type { LocoId } from '../train/catalog';
import { clack, noise, steamWhistle, type SoundHandle } from './synths';

/**
 * Sons propres à chaque locomotive (GDD §8.1), synthétisés en WebAudio : klaxon deux tons du
 * diesel, « tuuut » aigu du train rapide, « ding-ding » du tram, sifflet + cloche de vache de
 * la loco de montagne, carillon de la loco Étoile. Plus le « clac » d'attelage du dépôt.
 */
export type WhistleSynth = (ctx: AudioContext, out: AudioNode, pitch: number) => SoundHandle;

export interface HornNote {
  readonly start: number;
  readonly dur: number;
  readonly freqs: readonly number[];
}

/** Klaxon : accord en dents de scie, filtré, une enveloppe par note. */
export function horn(
  ctx: AudioContext,
  out: AudioNode,
  pitch: number,
  notes: readonly HornNote[],
  brightness: number,
  level: number,
): SoundHandle {
  const t0 = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.value = level;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = brightness * pitch;
  tone.Q.value = 0.7;
  tone.connect(master).connect(out);
  const envs: GainNode[] = [];
  for (const n of notes) {
    const a = t0 + n.start;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, a);
    env.gain.linearRampToValueAtTime(1, a + 0.04);
    env.gain.setValueAtTime(1, a + n.dur - 0.07);
    env.gain.linearRampToValueAtTime(0, a + n.dur);
    env.connect(tone);
    envs.push(env);
    for (const f of n.freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * pitch * 0.97, a);
      osc.frequency.linearRampToValueAtTime(f * pitch, a + 0.06);
      osc.connect(env);
      osc.start(a);
      osc.stop(a + n.dur + 0.02);
    }
  }
  return fadeOut(ctx, master);
}

/** Cloche : partiels inharmoniques qui s'éteignent lentement, frappée à `when`. */
function bell(
  ctx: AudioContext,
  out: AudioNode,
  when: number,
  base: number,
  partials: readonly number[],
  decay: number,
  gain: number,
): void {
  partials.forEach((ratio, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = base * ratio;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain / (i + 1), when + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, when + decay / (1 + i * 0.6));
    osc.connect(env).connect(out);
    osc.start(when);
    osc.stop(when + decay + 0.05);
  });
}

function fadeOut(ctx: AudioContext, gain: GainNode): SoundHandle {
  return {
    stop(): void {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.03);
    },
  };
}

/** Diesel : klaxon deux tons « taa-tuu ». */
const dieselHorn: WhistleSynth = (ctx, out, pitch) =>
  horn(
    ctx,
    out,
    pitch,
    [
      { start: 0, dur: 0.38, freqs: [311, 370] },
      { start: 0.45, dur: 0.55, freqs: [262, 311] },
    ],
    1600,
    0.09,
  );

/** Train rapide : un long « tuuut » aigu. */
const expressHorn: WhistleSynth = (ctx, out, pitch) =>
  horn(ctx, out, pitch, [{ start: 0, dur: 0.95, freqs: [740, 932, 1109] }], 3400, 0.07);

/** Tram : « ding-ding ». */
const tramBell: WhistleSynth = (ctx, out, pitch) => {
  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(out);
  const t0 = ctx.currentTime + 0.01;
  for (const dt of [0, 0.3]) bell(ctx, master, t0 + dt, 1320 * pitch, [1, 2.76, 5.4], 0.9, 0.22);
  return fadeOut(ctx, master);
};

/** Loco de montagne : petit sifflet aigu puis tintement de la cloche de vache. */
const mountainWhistle: WhistleSynth = (ctx, out, pitch) => {
  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(out);
  const whistle = steamWhistle(ctx, master, pitch * 1.22);
  const t0 = ctx.currentTime + 1.0;
  [0, 0.16, 0.34].forEach((dt, i) =>
    bell(ctx, master, t0 + dt, (560 + i * 30) * pitch, [1, 1.48, 2.3], 0.35, 0.12),
  );
  const fade = fadeOut(ctx, master);
  return {
    stop(): void {
      whistle.stop();
      fade.stop();
    },
  };
};

/** Loco Étoile (surprise) : carillon magique, arpège montant de petites cloches cristallines. */
const starChime: WhistleSynth = (ctx, out, pitch) => {
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(out);
  const t0 = ctx.currentTime + 0.01;
  // Do, mi, sol, do, mi aigus, puis un petit écho.
  [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) =>
    bell(ctx, master, t0 + i * 0.09, f * pitch, [1, 2.0, 3.01], 0.8, 0.16),
  );
  bell(ctx, master, t0 + 0.62, 2093 * pitch, [1, 2.0], 0.9, 0.08);
  return fadeOut(ctx, master);
};

/** Un « coin » nasillard : dent de scie qui descend, formant de canard, attaque nette. */
function quack(ctx: AudioContext, out: AudioNode, t: number, pitch: number): void {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(430 * pitch, t);
  osc.frequency.exponentialRampToValueAtTime(290 * pitch, t + 0.17);
  const formant = ctx.createBiquadFilter();
  formant.type = 'bandpass';
  formant.frequency.value = 1150;
  formant.Q.value = 3.5;
  const nasal = ctx.createBiquadFilter();
  nasal.type = 'peaking';
  nasal.frequency.value = 2500;
  nasal.gain.value = 9;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(1.6, t + 0.015);
  env.gain.setValueAtTime(1.6, t + 0.09);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(formant).connect(nasal).connect(env).connect(out);
  osc.start(t);
  osc.stop(t + 0.22);
}

/** Sifflet canard (surprise, GDD §12), pour toutes les locos : « coin-coin ! ». */
export const duckCall: WhistleSynth = (ctx, out, pitch) => {
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(out);
  const t0 = ctx.currentTime + 0.01;
  quack(ctx, master, t0, pitch);
  quack(ctx, master, t0 + 0.26, pitch * 1.04);
  return fadeOut(ctx, master);
};

export const WHISTLES: Readonly<Record<LocoId, WhistleSynth>> = {
  steam: steamWhistle,
  diesel: dieselHorn,
  express: expressHorn,
  tram: tramBell,
  mountain: mountainWhistle,
  star: starChime,
};

/** « Clac » d'un wagon qu'on attache au dépôt : claquement boisé + petit cliquetis métallique. */
export function couplingClack(ctx: AudioContext, out: AudioNode): void {
  const t0 = ctx.currentTime + 0.01;
  clack(ctx, out, t0, 0.35, 0.8);
  const click = ctx.createBufferSource();
  click.buffer = noise(ctx);
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 3500;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.12, t0 + 0.04);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
  click.connect(high).connect(env).connect(out);
  click.start(t0 + 0.04, 0.3);
  click.stop(t0 + 0.1);
}
