import type { BufferGeometry } from 'three';
import { decodeBakedMesh } from '../bakedMesh';

/**
 * Palette exacte du sapin enneigé low-poly (`assets/blender/snowPine.blend`), identique aux
 * sapins du tunnel montagne (`tunnelMound`) pour une cohérence totale sur tout le biome Montagne.
 */
const SNOW_PINE_PALETTE = [
  '#7A4A28', // 0 - tronc en bois chaud
  '#247240', // 1 - feuillage sapin profond (étages 1 et 3)
  '#348C4E', // 2 - feuillage sapin intermédiaire (étage 2)
  '#F5F7FA', // 3 - coiffe de neige au sommet
] as const;

/**
 * Palette du sapin vert sans neige (forêt, campagne, montagne), sur le même maillage 60 tris
 * que `snowPine` pour une cohérence visuelle complète et zéro octet de géométrie en plus.
 */
const PINE_TREE_PALETTE = [
  '#7A4A28', // 0 - tronc en bois chaud
  '#247240', // 1 - feuillage sapin profond (étages 1 et 3)
  '#348C4E', // 2 - feuillage sapin intermédiaire (étage 2)
  '#43A25A', // 3 - cime vert sapin lumineux
] as const;

/**
 * Maillage low-poly des sapins (`assets/blender/snowPine.blend`, 60 triangles, 0 arête ouverte,
 * quantifié au millimètre en `Int16`).
 */
const SNOW_PINE_MESH_B64 =
  'KAA8ABgBJP8AAMgAvwQAAIwAJP8O/2QAvwRT/3T/JP8O/5z/vwRT/+j+JP8AADj/vwQAAHT/JP/yAJz/vwStAIwAJP/yAGQAvwStAMgF3gMAAOQC3gP++hz93gP++jj63gMAABz93gMCBeQC3gMCBQAAqwkAAAEEYgew/QAAYgdg+//7Ygew/f/7YgdQAgAAYgegBAEEYgdQAgAA1QwAAFoDjAoAAK0BjAoZ/VP+jAoZ/ab8jAoAAFP+jArnAq0BjArnAgAASw8AANoBLw3u/gAALw3c/Sb+Lw3u/ib+Lw0SAQAALw0kAtoBLw0SAQAAlBEAAAgABAAAAAMABwALAAIAAQAAAAQAAwACAAYABQAEAAgABwAGAAoACQAIAAAACwAKABAADgAMAAwADQASAA0ADgASAA4ADwASAA8AEAASABAAEQASABEADAASABcAFQATABMAFAAZABQAFQAZABUAFgAZABYAFwAZABcAGAAZABgAEwAZAB4AHAAaABoAGwAgABsAHAAgABwAHQAgAB0AHgAgAB4AHwAgAB8AGgAgACIAIQAlACEAIgAnACIAIwAnACMAJAAnACQAJQAnACUAJgAnACYAIQAnAAAACgAIAAgABgAEAAQAAgAAAAsAAQADAAMABQAHAAcACQALAAIAAwABAAQABQADAAYABwAFAAgACQAHAAoACwAJAAAAAQALAAwAEQAQABAADwAOAA4ADQAMABMAGAAXABcAFgAVABUAFAATABoAHwAeAB4AHQAcABwAGwAaACEAJgAlACUAJAAjACMAIgAlAAAAAAAAAAAAAQEBAQEBAQICAgICAgIBAQEBAQEBAwMDAwMDAwAAAAAAAAAAAAAAAAEBAQICAgEBAQMDAw==';

/** Construit la géométrie Three.js du sapin enneigé low-poly (hauteur 4,5 m, ancré sous y = 0). */
export function createSnowPineGeometry(): BufferGeometry {
  return decodeBakedMesh(SNOW_PINE_MESH_B64, SNOW_PINE_PALETTE);
}

/** Construit la géométrie Three.js du sapin vert sans neige low-poly (même maillage 60 tris). */
export function createPineTreeGeometry(): BufferGeometry {
  return decodeBakedMesh(SNOW_PINE_MESH_B64, PINE_TREE_PALETTE);
}
