import type { BufferGeometry } from 'three';
import { decodeBakedMesh } from '../bakedMesh';

/**
 * Maillage low-poly d'une boule de gomme unitaire (`assets/blender/gumdrop.blend`, 60 triangles,
 * 0 arête ouverte, dôme octogonal dodu ancré sous `y = 0`, quantifié au millimètre en `Int16`).
 * Palette 0 : couleur bonbon paramétrable (`createGumdropGeometry(color)`), partagée entre le
 * bouquet `gumdrops` et la mare de caramel `caramelPond`.
 */
const GUMDROP_MESH_B64 =
  'IAA8ANMDxP9q/pYBxP8t/Gr+xP8t/C38xP9q/i38xP+WAWr+xP/TA5YBxP/TA9MDxP+WAXcDHAKR/m8BHAKJ/JH+HAKJ/In8HAKR/on8HAJvAZH+HAJ3A28BHAJ3A3cDHAJvAX0CYAT4/ggBYASD/fj+YASD/YP9YAT4/oP9YAQIAfj+YAR9AggBYAR9An0CYAQIAQMBqgWV/2sAqgX9/pX/qgX9/v3+qgWV//3+qgVrAJX/qgUDAWsAqgUDAQMBqgVrAAEACAAAAAIACQABAAMACgACAAQACwADAAUADAAEAAYADQAFAAcADgAGAAAADwAHAAkAEAAIAAoAEQAJAAsAEgAKAAwAEwALAA0AFAAMAA4AFQANAA8AFgAOAAgAFwAPABEAGAAQABIAGQARABMAGgASABQAGwATABUAHAAUABYAHQAVABcAHgAWABAAHwAXAAQAAgAAAB0AHgAfAAEACQAIAAIACgAJAAMACwAKAAQADAALAAUADQAMAAYADgANAAcADwAOAAAACAAPAAkAEQAQAAoAEgARAAsAEwASAAwAFAATAA0AFQAUAA4AFgAVAA8AFwAWAAgAEAAXABEAGQAYABIAGgAZABMAGwAaABQAHAAbABUAHQAcABYAHgAdABcAHwAeABAAGAAfAAAABwAGAAYABQAEAAQAAwACAAIAAQAAAAAABgAEAB8AGAAbABgAGQAbABkAGgAbABsAHAAfABwAHQAfAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

/** Construit la géométrie Three.js d'une boule de gomme unitaire (`r = 1`) de la couleur donnée. */
export function createGumdropGeometry(color = '#4CC46A'): BufferGeometry {
  return decodeBakedMesh(GUMDROP_MESH_B64, [color]);
}
