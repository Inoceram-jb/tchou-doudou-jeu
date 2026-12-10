import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createAnimalGeometry } from '../../../src/models/animals';
import { createUmbrellaGeometry, umbrellaMatrix } from '../../../src/models/umbrella';

/** Taille du personnage (`person` de `models/animals`) : l'enfant est à 0,72. */
const SIZES = { pedestrian: 1, child: 0.72 } as const;

/** Sommets du parapluie de ce porteur, dans le repère du personnage, à cette ouverture. */
function vertices(kind: keyof typeof SIZES, open: number): Vector3[] {
  const g = createUmbrellaGeometry();
  const m = umbrellaMatrix(kind, open, new Matrix4());
  const position = g.getAttribute('position');
  const out: Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    out.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(m));
  }
  return out;
}

describe('Parapluie (addendum 0.3 §5) : un modèle pour tous, instancié', () => {
  it('une géométrie colorée et légère (toile blanche, teintée par instance)', () => {
    const g = createUmbrellaGeometry();
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('glow')).toBeDefined();
    expect(g.getAttribute('position').count / 3).toBeLessThan(400);
  });

  it.each(['pedestrian', 'child'] as const)(
    '%s : la toile est au-dessus de la tête et ne la traverse jamais',
    (kind) => {
      const s = SIZES[kind];
      const head = new Vector3(0, 1.32 * s, 0);
      const headTop = createAnimalGeometry(kind).boundingBox!.max.y;
      for (const open of [0.05, 0.3, 0.7, 1]) {
        const points = vertices(kind, open);
        // Rien du parapluie dans la tête (rayon 0,22 ; cheveux 0,23), avec une marge.
        for (const p of points) expect(p.distanceTo(head)).toBeGreaterThan(0.25 * s);
        // La toile (tout ce qui est plus large que le manche) passe au-dessus de la tête.
        const cloth = points.filter((p) => Math.hypot(p.x, p.z - 0.3 * s) > 0.2 * s);
        if (open === 1) expect(cloth.length).toBeGreaterThan(20);
        for (const p of cloth) expect(p.y).toBeGreaterThan(headTop);
      }
    },
  );

  it.each(['pedestrian', 'child'] as const)('%s : grand ouvert, il abrite la tête', (kind) => {
    const s = SIZES[kind];
    const points = vertices(kind, 1);
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    // La tête (rayon 0,22) est sous la toile, de tous les côtés.
    expect(Math.min(...xs)).toBeLessThan(-0.3 * s);
    expect(Math.max(...xs)).toBeGreaterThan(0.3 * s);
    expect(Math.min(...zs)).toBeLessThan(-0.3 * s);
    expect(Math.max(...zs)).toBeGreaterThan(0.3 * s);
  });

  it('il s’ouvre : de plus en plus large', () => {
    const width = (open: number): number => {
      const xs = vertices('pedestrian', open).map((p) => p.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(0.1)).toBeLessThan(width(0.5));
    expect(width(0.5)).toBeLessThan(width(1) * 1.2);
    expect(width(0.1)).toBeLessThan(width(1) * 0.6);
  });

  it('le parapluie de l’enfant est plus petit que celui de l’adulte', () => {
    const top = (kind: keyof typeof SIZES) => Math.max(...vertices(kind, 1).map((p) => p.y));
    expect(top('child')).toBeLessThan(top('pedestrian'));
  });
});
