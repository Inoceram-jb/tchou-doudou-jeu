/**
 * Petites animations de « toucher le monde » (GDD §11), en fonction du temps écoulé depuis le
 * clic : l'objet fait boing (s'étire puis s'écrase), la maison clignote, le train sautille.
 * Toutes reviennent exactement à l'état de départ.
 */

/** Boing : oscillation amortie de la hauteur ; s'arrête sur une fin d'oscillation. */
export const BOING = { seconds: 0.625, amplitude: 0.28, frequency: 3.2, decay: 4.5 } as const;

/** Facteur d'échelle verticale (l'horizontale compense à moitié : 1 − (s − 1) / 2). */
export function boingScale(t: number): number {
  if (t <= 0 || t >= BOING.seconds) return 1;
  return (
    1 + BOING.amplitude * Math.sin(2 * Math.PI * BOING.frequency * t) * Math.exp(-BOING.decay * t)
  );
}

/** Clignotement d'une maison : trois éclats en 1,2 s. */
export const BLINK = { seconds: 1.2, flashes: 3, glow: 0.75 } as const;

/** Multiplicateur de couleur (1 = couleur d'origine, plus = éclat). */
export function blinkGlow(t: number): number {
  if (t <= 0 || t >= BLINK.seconds) return 1;
  const phase = (t / BLINK.seconds) * BLINK.flashes;
  const frac = phase - Math.floor(phase);
  return frac < 0.5 ? 1 + BLINK.glow * Math.sin(2 * Math.PI * frac) : 1;
}

/** Saut d'un véhicule du train (m). */
export const HOP = { seconds: 0.5, height: 0.55 } as const;

export function hopHeight(t: number): number {
  if (t <= 0 || t >= HOP.seconds) return 0;
  return HOP.height * Math.sin((Math.PI * t) / HOP.seconds);
}
