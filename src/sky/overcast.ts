import { Color } from 'three';
import type { SkyState } from './DayNightCycle';

/**
 * Ciel couvert léger (addendum 0.3 §4) : troisième facteur des couleurs du monde, après le
 * mélange des biomes et l'heure. Le ciel et le brouillard tirent vers un gris-bleu doux, le
 * soleil faiblit un peu ; la lumière d'ambiance ne bouge pas, pour que les maisons, les ballons
 * et la voie gardent des couleurs franches (les défis de couleur se jouent aussi sous la pluie).
 */
export const OVERCAST = {
  color: new Color('#AEBFCC'),
  /** Part du gris-bleu dans le ciel et dans le brouillard, au plus couvert. */
  sky: 0.7,
  fog: 0.6,
  /** Le soleil perd cette part de sa force. */
  sunDim: 0.3,
} as const;

/** Applique le ciel couvert (`cover` de 0 à 1) au ciel de l'instant et au brouillard, sur place. */
export function applyOvercast(sky: SkyState, fog: Color, cover: number): void {
  if (cover <= 0) return;
  const c = Math.min(1, cover);
  sky.sky.lerp(OVERCAST.color, OVERCAST.sky * c);
  fog.lerp(OVERCAST.color, OVERCAST.fog * c);
  sky.sunIntensity *= 1 - OVERCAST.sunDim * c;
}
