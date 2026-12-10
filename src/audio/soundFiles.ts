import type { WhistleVariant } from '../save/schema';
import type { LocoId } from '../train/catalog';

/**
 * Fichiers qui remplacent les sons encore synthétisés (addendum 0.6 §4, jalon C) :
 * `public/audio/sfx/<nom>.mp3` (ou `<nom>-<n>.mp3`, joués à tour de rôle). Sans fichier,
 * la synthèse reste le repli. Noms en minuscules : `sampleName` les lit ainsi.
 */

/** Un choc de roue sur un joint de rail ; le jeu le joue deux fois (« ta », puis « dam »). */
export const RAIL_SAMPLE = 'rail';
/** Un « tac » d'attelage ; le jeu le joue une fois par attelage au démarrage. */
export const TAC_SAMPLE = 'tac';
/** Déclic de la photo-souvenir. */
export const SHUTTER_SAMPLE = 'shutter';
/**
 * « Boing » d'un objet touché ou du heurtoir : les boings de l'ourson en gélatine, à tour de
 * rôle (0.6 D : « on a enregistré plein de boings, on pourrait les réutiliser »), sans les
 * aigus (clôture 0.6 D) ; l'ourson garde les siens (`boing`).
 */
export const BOING_SAMPLE = 'bounce';

/** Sifflet de la loco (`whistle-steam`…), ou le canard, le même pour toutes. */
export function whistleSample(loco: LocoId, variant: WhistleVariant): string {
  return variant === 'duck' ? 'whistle-duck' : `whistle-${loco}`;
}

/**
 * Un coup : `at` (s après le premier), `level` (0 à 1, relatif au plus fort) et `pitch`
 * (hauteur : multiplicateur de fréquence en synthèse, vitesse de lecture d'un fichier).
 */
export interface Hit {
  readonly at: number;
  readonly level: number;
  readonly pitch: number;
}

/** « Ta-dam » : deux coups séparés de `gap`, plus forts quand `strength` (0,25 à 1) monte. */
export function railHits(strength: number, gap: number): readonly [Hit, Hit] {
  const level = (1 + 2 * strength) / 3;
  return [
    { at: 0, level, pitch: 1 },
    { at: gap, level: level * 0.85, pitch: 0.9 },
  ];
}

/** Démarrage : un léger « tac » par attelage, de la loco vers la queue (GDD §8.2). */
export function tacHits(couplings: number): Hit[] {
  return Array.from({ length: couplings }, (_, i) => ({
    at: i * 0.09,
    level: 1,
    pitch: 1.1 - i * 0.03,
  }));
}
