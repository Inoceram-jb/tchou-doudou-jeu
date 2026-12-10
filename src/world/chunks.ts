/** Chunks de terrain de 64 × 64 m (GDD §5.7). */
export const CHUNK_SIZE = 64;
/** Le décor couvre un couloir de ±150 m autour de la voie (GDD §5.1). */
export const CORRIDOR = 150;
/**
 * Marge entre un chunk et la frontière de la voie connue. Elle couvre aussi le léger recul en x
 * des tracés des pièces spéciales (route, rivière, vallée : voir `featureCourses`), qui ne
 * doivent jamais toucher un chunk déjà construit.
 */
export const FRONTIER_MARGIN = 26;

export const chunkKey = (cx: number, cz: number): string => `${cx},${cz}`;

export function parseChunkKey(key: string): [number, number] {
  const [cx, cz] = key.split(',');
  return [Number(cx), Number(cz)];
}

/**
 * Chunks à construire : ceux qui touchent le couloir de ±150 m autour des échantillons de voie,
 * et qui sont entièrement derrière la frontière (la voie future ne peut pas y passer).
 */
export function desiredChunks(
  samples: Iterable<{ readonly x: number; readonly z: number }>,
  frontierX: number,
): Set<string> {
  const out = new Set<string>();
  const maxCx = Math.floor((frontierX - FRONTIER_MARGIN) / CHUNK_SIZE) - 1;
  for (const p of samples) {
    const x0 = Math.floor((p.x - CORRIDOR) / CHUNK_SIZE);
    const x1 = Math.min(Math.floor((p.x + CORRIDOR) / CHUNK_SIZE), maxCx);
    const z0 = Math.floor((p.z - CORRIDOR) / CHUNK_SIZE);
    const z1 = Math.floor((p.z + CORRIDOR) / CHUNK_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        // Distance du point au rectangle du chunk.
        const dx = Math.max(cx * CHUNK_SIZE - p.x, 0, p.x - (cx + 1) * CHUNK_SIZE);
        const dz = Math.max(cz * CHUNK_SIZE - p.z, 0, p.z - (cz + 1) * CHUNK_SIZE);
        if (dx * dx + dz * dz <= CORRIDOR * CORRIDOR) out.add(chunkKey(cx, cz));
      }
    }
  }
  return out;
}
