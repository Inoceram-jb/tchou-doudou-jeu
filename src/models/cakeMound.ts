import type { BufferGeometry } from 'three';
import { createCakeMoundGeometry } from './meshes/cakeMound';

/**
 * Le tunnel des Bonbons (addendum 0.4, jalon E ; refonte low-poly Blender) : un gâteau
 * d'anniversaire à deux étages en génoise arc-en-ciel, percé d'une arche chocolat au gabarit du
 * train, nappé de glaçage à coulures et surmonté de bougies qui s'allument la nuit (`glow`).
 */
export function createCakeMound(): BufferGeometry {
  return createCakeMoundGeometry();
}
