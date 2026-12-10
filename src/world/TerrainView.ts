import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  Sphere,
  Vector3,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { Pool } from '../core/Pool';
import { CHUNK_SIZE, parseChunkKey } from './chunks';
import { TERRAIN_RES, type TerrainField } from './terrain';

const VERTS = (TERRAIN_RES + 1) ** 2;
const STEP = CHUNK_SIZE / TERRAIN_RES;

type ChunkMesh = Mesh<BufferGeometry, MeshLambertMaterial>;

/** Grille de (RES + 1)² sommets, indices partagés, positions et couleurs réécrites par chunk. */
function createChunkGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const positions = new Float32Array(VERTS * 3);
  for (let j = 0; j <= TERRAIN_RES; j++) {
    for (let i = 0; i <= TERRAIN_RES; i++) {
      const k = j * (TERRAIN_RES + 1) + i;
      positions[k * 3] = i * STEP;
      positions[k * 3 + 2] = j * STEP;
    }
  }
  const indices = new Uint16Array(TERRAIN_RES * TERRAIN_RES * 6);
  let n = 0;
  for (let j = 0; j < TERRAIN_RES; j++) {
    for (let i = 0; i < TERRAIN_RES; i++) {
      const a = j * (TERRAIN_RES + 1) + i;
      const b = a + 1;
      const c = a + TERRAIN_RES + 1;
      const d = c + 1;
      // Faces vers le haut (+Y) : (a, c, b) et (b, c, d).
      indices.set([a, c, b, b, c, d], n);
      n += 6;
    }
  }
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(VERTS * 3), 3));
  g.setIndex(new BufferAttribute(indices, 1));
  g.boundingSphere = new Sphere(new Vector3(CHUNK_SIZE / 2, 0, CHUNK_SIZE / 2), CHUNK_SIZE);
  return g;
}

/**
 * Terrain en chunks de 64 × 64 m (GDD §5.7) : maillages recyclés (pool), relief et couleurs
 * calculés par `TerrainField`, flat shading low-poly. Les chunks se construisent en étalant le
 * travail sur plusieurs frames (budget), au-delà du brouillard.
 */
export class TerrainView {
  readonly group = new Group();
  private readonly material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly pool = new Pool<ChunkMesh>(() => {
    const mesh = new Mesh(createChunkGeometry(), this.material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
  private readonly live = new Map<string, ChunkMesh>();
  private readonly heights = new Float32Array(VERTS);

  constructor(
    private readonly field: TerrainField,
    private readonly origin: FloatingOrigin,
  ) {
    this.group.name = 'terrain';
  }

  get chunkCount(): number {
    return this.live.size;
  }

  has(key: string): boolean {
    return this.live.has(key);
  }

  keys(): IterableIterator<string> {
    return this.live.keys();
  }

  build(key: string): void {
    if (this.live.has(key)) return;
    const [cx, cz] = parseChunkKey(key);
    const mesh = this.pool.acquire();
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const col = g.getAttribute('color') as BufferAttribute;
    this.field.fillChunk(cx, cz, this.heights, col.array as Float32Array);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < VERTS; k++) {
      const h = this.heights[k] as number;
      pos.setY(k, h);
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    g.computeVertexNormals();
    const sphere = g.boundingSphere as Sphere;
    sphere.center.y = (minY + maxY) / 2;
    sphere.radius = Math.hypot(CHUNK_SIZE / 2, CHUNK_SIZE / 2, (maxY - minY) / 2);
    mesh.userData.cx = cx;
    mesh.userData.cz = cz;
    this.place(mesh);
    this.live.set(key, mesh);
    this.group.add(mesh);
  }

  remove(key: string): void {
    const mesh = this.live.get(key);
    if (!mesh) return;
    this.group.remove(mesh);
    this.live.delete(key);
    this.pool.release(mesh);
  }

  onOriginShift(): void {
    for (const mesh of this.live.values()) this.place(mesh);
  }

  dispose(): void {
    for (const mesh of this.live.values()) mesh.geometry.dispose();
    this.live.clear();
    this.material.dispose();
    this.group.clear();
  }

  private place(mesh: ChunkMesh): void {
    mesh.position.set(
      this.origin.toRenderX((mesh.userData.cx as number) * CHUNK_SIZE),
      0,
      this.origin.toRenderZ((mesh.userData.cz as number) * CHUNK_SIZE),
    );
    mesh.updateMatrix();
  }
}
