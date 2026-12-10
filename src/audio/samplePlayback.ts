import type { SoundHandle } from './synths';

/** Joue un son enregistré à `when`, à la vitesse `rate` (hauteur) et au niveau `level`. */
export function playBuffer(
  ctx: BaseAudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  when: number,
  rate = 1,
  level = 1,
): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  if (level === 1) {
    src.connect(out);
  } else {
    const gain = ctx.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(out);
  }
  src.start(when);
}

/** Son enregistré qu'on peut couper en fondu (un sifflet coupe le précédent). */
export function fadingSample(
  ctx: BaseAudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  rate: number,
): SoundHandle {
  const gain = ctx.createGain();
  gain.connect(out);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  src.connect(gain);
  src.start(ctx.currentTime + 0.01);
  return {
    stop(): void {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.03);
      src.stop(now + 0.05);
    },
  };
}
