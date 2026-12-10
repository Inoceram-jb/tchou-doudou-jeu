/**
 * Sons synthétisés en WebAudio (aucun fichier) : sifflet vapeur, « ta-dam » des rails,
 * « boing » du heurtoir. Chaque fonction programme ses nœuds et les laisse se libérer.
 */
import type { Hit } from './soundFiles';

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

export function noise(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Bruit déterministe (LCG) : Math.random est banni du code du jeu.
    let seed = 0x1234567;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 0x80000000 - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

export interface SoundHandle {
  /** Coupe le son en douceur (fondu de 30 ms). */
  stop(): void;
}

/** Sifflet de loco vapeur « tchou-tchou » : deux coups d'un accord de trois notes. */
export function steamWhistle(ctx: AudioContext, out: AudioNode, pitch: number): SoundHandle {
  const t0 = ctx.currentTime + 0.01;
  const master = ctx.createGain();
  master.gain.value = 0;
  const tone = ctx.createBiquadFilter();
  tone.type = 'bandpass';
  tone.frequency.value = 1300 * pitch;
  tone.Q.value = 0.6;
  tone.connect(master);
  master.connect(out);

  const notes = [
    { start: 0, dur: 0.3 },
    { start: 0.38, dur: 0.55 },
  ];
  const end = t0 + 0.38 + 0.55 + 0.2;
  for (const freq of [587, 740, 880]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * pitch * 0.96, t0);
    osc.frequency.linearRampToValueAtTime(freq * pitch, t0 + 0.07);
    osc.connect(tone);
    osc.start(t0);
    osc.stop(end);
  }
  const breath = ctx.createBufferSource();
  breath.buffer = noise(ctx);
  breath.loop = true;
  const breathFilter = ctx.createBiquadFilter();
  breathFilter.type = 'bandpass';
  breathFilter.frequency.value = 2600;
  breathFilter.Q.value = 0.8;
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.35;
  breath.connect(breathFilter).connect(breathGain).connect(tone);
  breath.start(t0);
  breath.stop(end);

  const g = master.gain;
  g.setValueAtTime(0, t0);
  for (const n of notes) {
    const a = t0 + n.start;
    g.linearRampToValueAtTime(0.22, a + 0.04);
    g.setValueAtTime(0.22, a + n.dur - 0.08);
    g.linearRampToValueAtTime(0, a + n.dur);
  }
  return {
    stop(): void {
      const now = ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + 0.03);
    },
  };
}

/** Un « ta » ou un « dam » : petit claquement boisé (bruit filtré + coup sourd). */
export function clack(
  ctx: AudioContext,
  out: AudioNode,
  when: number,
  gain: number,
  pitch: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1700 * pitch;
  band.Q.value = 1.2;
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, when);
  env.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  src.connect(band).connect(env).connect(out);
  src.start(when, 0.1 * pitch);
  src.stop(when + 0.06);

  const thump = ctx.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(110 * pitch, when);
  thump.frequency.exponentialRampToValueAtTime(60, when + 0.07);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(gain * 1.4, when);
  tg.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
  thump.connect(tg).connect(out);
  thump.start(when);
  thump.stop(when + 0.09);
}

/** Coups de bois (`railHits`, `tacHits`) frappés à partir de `t0`, `gain` pour le plus fort. */
export function clacks(
  ctx: AudioContext,
  out: AudioNode,
  t0: number,
  gain: number,
  hits: readonly Hit[],
): void {
  for (const h of hits) clack(ctx, out, t0 + h.at, gain * h.level, h.pitch);
}

/** « Boing » du ressort : note qui descend avec un vibrato qui s'amortit. */
export function boing(ctx: AudioContext, out: AudioNode): void {
  const t0 = ctx.currentTime + 0.01;
  const dur = 0.8;
  const steps = 64;
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = (i / (steps - 1)) * dur;
    curve[i] = 330 - 150 * (t / dur) + 90 * Math.sin(2 * Math.PI * 13 * t) * Math.exp(-4 * t);
  }
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueCurveAtTime(curve, t0, dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** « Clic » d'interrupteur : petit claquement aigu et bref. */
export function click(ctx: AudioContext, out: AudioNode): void {
  clack(ctx, out, ctx.currentTime + 0.005, 0.12, 1.8);
}

/** Déclic d'appareil photo (addendum 0.2 §8) : « clic-clac », l'obturateur qui s'ouvre et se ferme. */
export function shutter(ctx: AudioContext, out: AudioNode): void {
  const t0 = ctx.currentTime + 0.005;
  clack(ctx, out, t0, 0.14, 2.6);
  clack(ctx, out, t0 + 0.075, 0.11, 1.7);
}
