import type { BufferGeometry } from 'three';
import { createDolphinGeometry } from './meshes/dolphin';

/**
 * Habitants de la mer (addendum 0.4, jalon D), style jouet : origine au centre du corps (dauphin)
 * ou aux pieds, regard vers +X. Le bateau, le dauphin et la mouette sont des maillages Blender
 * (`meshes/boat.ts`, `meshes/dolphin.ts`, `meshes/gull.ts`).
 */

/**
 * Dauphin low-poly (`assets/blender/dolphin.blend`) : origine au milieu du corps (il tourne
 * autour en sautant), regard vers +X. À `SWIM_DEPTH = -0,8 m` (échelle 1,5), seul l'aileron dépasse.
 */
export function createDolphin(): BufferGeometry {
  return createDolphinGeometry();
}
