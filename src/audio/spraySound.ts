import { noise, type SoundHandle } from './synths';

/**
 * « Pschhh » doux du jet de la citerne (18 novembre 2026) : bruit filtré en bande vers les
 * aigus, attaque et fin douces, léger tremblé (les gouttes). Niveau bas : il accompagne, il ne
 * couvre rien. Un fichier CC0 `sfx/spray` le remplace sans code.
 */
export const SPRAY_SOUND = {
  level: 0.03,
  attack: 0.25,
  release: 0.5,
  /** Filtre passe-bande (Hz) et sa largeur. */
  centre: 4200,
  q: 0.8,
  /** Tremblé : fréquence (Hz) et profondeur (part du niveau). */
  flutter: 9,
  depth: 0.3,
} as const;

/** L'enveloppe d'un jet de `seconds` : points (instant, niveau), du silence au silence. */
export function sprayEnvelope(seconds: number): [number, number][] {
  const { level, attack, release } = SPRAY_SOUND;
  const end = Math.max(seconds, attack + release);
  return [
    [0, 0],
    [attack, level],
    [end - release, level],
    [end, 0],
  ];
}

export function spraySound(ctx: AudioContext, out: AudioNode, seconds: number): SoundHandle {
  const t0 = ctx.currentTime + 0.01;
  const env = sprayEnvelope(seconds);
  const end = t0 + (env.at(-1)?.[0] ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = SPRAY_SOUND.centre;
  band.Q.value = SPRAY_SOUND.q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t0);
  for (const [t, level] of env.slice(1)) gain.gain.linearRampToValueAtTime(level, t0 + t);
  const trem = ctx.createGain();
  trem.gain.value = 1;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = SPRAY_SOUND.flutter;
  const depth = ctx.createGain();
  depth.gain.value = SPRAY_SOUND.depth;
  lfo.connect(depth).connect(trem.gain);
  src.connect(band).connect(gain).connect(trem).connect(out);
  src.start(t0);
  lfo.start(t0);
  src.stop(end + 0.05);
  lfo.stop(end + 0.05);
  return {
    stop(): void {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.03);
    },
  };
}
