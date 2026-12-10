import { BufferAttribute, BufferGeometry, Color } from 'three';

/**
 * Décodeur générique des maillages low-poly exportés depuis Blender (`assets/blender/*.blend`).
 * Format binaire compact (base64, little-endian) :
 * - `uint16 vertCount`, `uint16 triCount`
 * - `int16[vertCount * 3]` positions quantifiées (`× 1 / quantScale`, repère Three.js : +X avant, +Y haut)
 * - `uint16[triCount * 3]` indices des triangles
 * - `uint8[triCount]` indice de couleur dans `palette`
 *
 * Normales plates par facette et UV triplanaires sont calculés au décodage (0 octet stocké),
 * garantissant le rendu facetté low-poly, 0 draw call supplémentaire et aucune dépendance GLTF.
 */
export interface BakedMeshOptions {
  /** Échelle de projection triplanaire du grain de bois (défaut : `0.8`). */
  readonly uvScale?: number;
  /** Indices de palette qui s'allument la nuit (`glow = 1`, ex. fenêtres, bougies, phares). */
  readonly glowIndices?: ReadonlySet<number>;
  /**
   * Échelle inverse de quantification des sommets (défaut : `1 / 1000`, précision 1 mm jusqu'à
   * ±32,767 m). Passer `1 / 100` (1 cm, ±327,67 m) pour les grands ouvrages (tunnels, quais…).
   */
  readonly quantScale?: number;
}

const DEFAULT_UV_SCALE = 0.8;
const DEFAULT_QUANT_SCALE = 1 / 1000;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Construit une `BufferGeometry` non indexée compatible `toyMaterials()` (`paintedWood` / `dressedWood`). */
export function decodeBakedMesh(
  b64: string,
  palette: readonly string[],
  options?: BakedMeshOptions,
): BufferGeometry {
  const uvScale = options?.uvScale ?? DEFAULT_UV_SCALE;
  const quantScale = options?.quantScale ?? DEFAULT_QUANT_SCALE;
  const glowIndices = options?.glowIndices;

  const bytes = decodeBase64(b64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vertCount = view.getUint16(0, true);
  const triCount = view.getUint16(2, true);

  let offset = 4;
  const verts = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount * 3; i++) {
    verts[i] = view.getInt16(offset, true) * quantScale;
    offset += 2;
  }

  const outVerts = triCount * 3;
  const positions = new Float32Array(outVerts * 3);
  const normals = new Float32Array(outVerts * 3);
  const uvs = new Float32Array(outVerts * 2);
  const colors = new Float32Array(outVerts * 3);
  const glow = new Float32Array(outVerts);

  const paletteRgb = palette.map((hex) => new Color(hex));
  const indicesOffset = offset;
  const colorsOffset = indicesOffset + triCount * 6;

  for (let t = 0; t < triCount; t++) {
    const i0 = view.getUint16(indicesOffset + t * 6, true) * 3;
    const i1 = view.getUint16(indicesOffset + t * 6 + 2, true) * 3;
    const i2 = view.getUint16(indicesOffset + t * 6 + 4, true) * 3;

    const x0 = verts[i0] as number;
    const y0 = verts[i0 + 1] as number;
    const z0 = verts[i0 + 2] as number;
    const x1 = verts[i1] as number;
    const y1 = verts[i1 + 1] as number;
    const z1 = verts[i1 + 2] as number;
    const x2 = verts[i2] as number;
    const y2 = verts[i2 + 1] as number;
    const z2 = verts[i2 + 2] as number;

    // Normale plate de la facette (rendu low-poly net).
    const e1x = x1 - x0;
    const e1y = y1 - y0;
    const e1z = z1 - z0;
    const e2x = x2 - x0;
    const e2y = y2 - y0;
    const e2z = z2 - z0;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const colorIdx = bytes[colorsOffset + t] as number;
    const c = paletteRgb[colorIdx] as Color;
    const isGlowing = glowIndices?.has(colorIdx) ? 1 : 0;

    const base3 = t * 9;
    const base2 = t * 6;
    const base1 = t * 3;
    const triCoords: readonly (readonly [number, number, number])[] = [
      [x0, y0, z0],
      [x1, y1, z1],
      [x2, y2, z2],
    ];
    for (let k = 0; k < 3; k++) {
      const [px, py, pz] = triCoords[k] as readonly [number, number, number];
      const o3 = base3 + k * 3;
      positions[o3] = px;
      positions[o3 + 1] = py;
      positions[o3 + 2] = pz;
      normals[o3] = nx;
      normals[o3 + 1] = ny;
      normals[o3 + 2] = nz;
      colors[o3] = c.r;
      colors[o3 + 1] = c.g;
      colors[o3 + 2] = c.b;
      glow[base1 + k] = isGlowing;

      const o2 = base2 + k * 2;
      if (ax >= ay && ax >= az) {
        uvs[o2] = pz * uvScale;
        uvs[o2 + 1] = py * uvScale;
      } else if (az >= ax && az >= ay) {
        uvs[o2] = px * uvScale;
        uvs[o2 + 1] = py * uvScale;
      } else {
        uvs[o2] = px * uvScale;
        uvs[o2 + 1] = pz * uvScale;
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('glow', new BufferAttribute(glow, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
