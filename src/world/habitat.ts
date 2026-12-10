import type { TerrainField } from './terrain';

/**
 * Habitat d'un objet du décor ou d'un animal (addendum 0.4, jalon C) : la terre (par défaut),
 * l'eau de la mer (bateaux, bouées, au jalon D), ou l'air (mouettes), qui va partout.
 */
export type Habitat = 'land' | 'water' | 'air';

/** Peut-il se poser en (x, z) ? Rien de terrestre sur l'eau, rien d'aquatique sur la terre. */
export function habitatAllows(
  field: TerrainField,
  habitat: Habitat,
  x: number,
  z: number,
): boolean {
  if (habitat === 'air') return true;
  return field.isWater(x, z) === (habitat === 'water');
}
