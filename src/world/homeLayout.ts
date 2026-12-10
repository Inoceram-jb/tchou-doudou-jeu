import { SHED_HALF_WIDTH, SHED_LENGTH } from '../models/engineShedSize';

/**
 * Fin de session (addendum 0.1.1, B5) : la voie s'achève par une droite, et la remise est
 * alignée sur elle. Mesures le long de cette droite, depuis son début (m).
 */

/** La droite commence au moins à cette distance devant la loco. */
export const HOME_AHEAD = 62;
/** Voie droite avant la porte de la remise. */
export const HOME_APPROACH = 8.5;
/** La voie finit sous le toit, à cette distance de la porte du fond (heurtoir intérieur). */
export const HOME_END_INSET = 0.5;
/** Longueur de la droite : la remise, plus 8 m d'approche. */
export const HOME_STRAIGHT = HOME_APPROACH + SHED_LENGTH - HOME_END_INSET;
/** La loco s'arrête le nez à cette distance du bout de la voie (devant le heurtoir). */
export const HOME_STOP_GAP = 1.9;
/** Demi-largeur de l'emprise au sol de la remise (murs, poteaux, lanternes). */
export const SHED_FOOTPRINT_HALF_WIDTH = SHED_HALF_WIDTH + 0.8;

/** Emprise de la remise le long de la droite : [porte d'entrée, porte du fond]. */
export function shedSpan(): readonly [number, number] {
  return [HOME_APPROACH, HOME_APPROACH + SHED_LENGTH];
}
