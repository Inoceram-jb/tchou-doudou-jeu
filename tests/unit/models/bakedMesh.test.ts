import { describe, expect, it } from 'vitest';
import { decodeBakedMesh } from '../../../src/models/bakedMesh';
import { createDecorGeometry } from '../../../src/models/decor';
import { createBoatGeometry } from '../../../src/models/meshes/boat';
import { createCactusGeometry } from '../../../src/models/meshes/cactus';
import { createCakeMoundGeometry } from '../../../src/models/meshes/cakeMound';
import { createCamelGeometry } from '../../../src/models/meshes/camel';
import { createCaramelPondBaseGeometry } from '../../../src/models/meshes/caramelPond';
import { createDeerGeometry } from '../../../src/models/meshes/deer';
import { createDogGeometry } from '../../../src/models/meshes/dog';
import { createDolphinGeometry } from '../../../src/models/meshes/dolphin';
import { createFennecGeometry } from '../../../src/models/meshes/fennec';
import { createGingerbreadGeometry } from '../../../src/models/meshes/gingerbread';
import { createGoatGeometry } from '../../../src/models/meshes/goat';
import { createGullGeometry } from '../../../src/models/meshes/gull';
import { createGumdropGeometry } from '../../../src/models/meshes/gumdrop';
import { createGummyBearGeometry } from '../../../src/models/meshes/gummyBear';
import { createMarmotGeometry } from '../../../src/models/meshes/marmot';
import { createOasisGeometry } from '../../../src/models/meshes/oasis';
import { createPalmGeometry } from '../../../src/models/meshes/palm';
import { createPeppermintGeometry } from '../../../src/models/meshes/peppermint';
import { createRedButteGeometry } from '../../../src/models/meshes/redButte';
import { createSheepGeometry } from '../../../src/models/meshes/sheep';
import {
  createPineTreeGeometry,
  createSnowPineGeometry,
} from '../../../src/models/meshes/snowPine';
import { createSwirlLollipopGeometry } from '../../../src/models/meshes/swirlLollipop';
import { createTentGeometry } from '../../../src/models/meshes/tent';
import { createTunnelMoundGeometry } from '../../../src/models/meshes/tunnelMound';
import { createTunnelPortalsGeometry } from '../../../src/models/meshes/tunnelPortals';

/** Encode un maillage minimal (sommets en unités quantifiées, triangles, indices de palette). */
function encodeMesh(
  verts: readonly (readonly [number, number, number])[],
  tris: readonly (readonly [number, number, number, number])[],
): string {
  const buf = new ArrayBuffer(4 + verts.length * 6 + tris.length * 7);
  const view = new DataView(buf);
  view.setUint16(0, verts.length, true);
  view.setUint16(2, tris.length, true);
  let off = 4;
  for (const [x, y, z] of verts) {
    view.setInt16(off, x, true);
    view.setInt16(off + 2, y, true);
    view.setInt16(off + 4, z, true);
    off += 6;
  }
  for (const [a, b, c] of tris) {
    view.setUint16(off, a, true);
    view.setUint16(off + 2, b, true);
    view.setUint16(off + 4, c, true);
    off += 6;
  }
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < tris.length; i++) bytes[off + i] = tris[i]![3];
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

describe('Décodeur de maillages Blender (bakedMesh)', () => {
  it('calcule normales plates, UV triplanaires, glow sélectif et quantScale personnalisé', () => {
    const b64 = encodeMesh(
      [
        [0, 0, 0],
        [0, 0, 100],
        [100, 0, 0],
        [0, 200, 0],
      ],
      [
        [0, 1, 2, 0],
        [0, 2, 3, 1],
      ],
    );
    const g = decodeBakedMesh(b64, ['#FFFFFF', '#FFD45C'], {
      quantScale: 1 / 100,
      glowIndices: new Set([1]),
      uvScale: 1,
    });
    expect(g.getAttribute('position').count).toBe(6);
    expect(g.boundingBox!.max.x).toBeCloseTo(1, 5);
    expect(g.boundingBox!.max.y).toBeCloseTo(2, 5);
    expect(g.boundingBox!.max.z).toBeCloseTo(1, 5);
    // Triangle 0 (palette 0) : normale +Y, glow 0 ; triangle 1 (palette 1) : glow 1.
    const normal = g.getAttribute('normal');
    expect(normal.getY(0)).toBeCloseTo(1, 5);
    const glow = g.getAttribute('glow');
    expect(glow.getX(0)).toBe(0);
    expect(glow.getX(3)).toBe(1);
    g.dispose();
  });

  it('décode le chameau avec tous ses attributs et posé exactement au sol', () => {
    const g = createCamelGeometry();
    expect(g.getAttribute('position').count).toBeGreaterThan(0);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('glow')).toBeDefined();
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeLessThan(2.2);
    g.dispose();
  });

  it('décode l’ourson en gomme posé au sol, sobre et compatible dressedWood', () => {
    const g = createGummyBearGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThan(1000);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeLessThan(1.2);
    // Le corps (#FFFFFF) a r+g+b >= 2.99 (teinté), mais l'éclat des yeux (#F8F6F2) reste < 2.99.
    const col = g.getAttribute('color');
    let tinted = 0;
    let nonWhiteHighlight = 0;
    for (let i = 0; i < col.count; i++) {
      const sum = col.getX(i) + col.getY(i) + col.getZ(i);
      if (sum >= 2.99) tinted++;
      else if (sum > 2.4) nonWhiteHighlight++;
    }
    expect(tinted).toBeGreaterThan(0);
    expect(nonWhiteHighlight).toBeGreaterThan(0);
    g.dispose();
  });

  it('décode le fennec posé exactement au sol dans le budget low-poly', () => {
    const g = createFennecGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(910);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('glow')).toBeDefined();
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeLessThan(1.2);
    g.dispose();
  });

  it('décode le cerf posé exactement au sol dans le budget low-poly sans glow', () => {
    const g = createDeerGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(880);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.6);
    expect(g.boundingBox!.max.y).toBeLessThan(2.2);
    g.dispose();
  });

  it('décode le chien posé exactement au sol dans le budget low-poly sans glow', () => {
    const g = createDogGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(900);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.75);
    expect(g.boundingBox!.max.y).toBeLessThan(1.2);
    g.dispose();
  });

  it('décode la chèvre alpine posée exactement au sol dans le budget troupeaux', () => {
    const g = createGoatGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(850);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.0);
    expect(g.boundingBox!.max.y).toBeLessThan(1.3);
    g.dispose();
  });

  it('décode le mouton posé exactement au sol sous 700 triangles sans glow', () => {
    const g = createSheepGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(700);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.85);
    expect(g.boundingBox!.max.y).toBeLessThan(1.2);
    g.dispose();
  });

  it('décode la marmotte alpine posée exactement au sol sous 1 100 triangles sans glow', () => {
    const g = createMarmotGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(1100);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    const box = g.boundingBox!;
    expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.y).toBeGreaterThan(0.7);
    expect(box.max.y).toBeLessThan(0.85);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(0.01);
    g.dispose();
  });
  it('décode le bateau à la flottaison, coque blanc pur seule teintée par instance', () => {
    const g = createBoatGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(800);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.25);
    expect(g.boundingBox!.max.y).toBeLessThan(2.2);
    expect(g.boundingBox!.max.x).toBeLessThan(2.4);
    // `dressOnly` ne teint que le blanc pur : la coque l'est, rien d'autre n'en approche.
    const color = g.getAttribute('color');
    let white = 0;
    for (let i = 0; i < color.count; i++) {
      const sum = color.getX(i) + color.getY(i) + color.getZ(i);
      if (sum >= 2.99) white++;
      else expect(sum).toBeLessThan(2.7);
    }
    expect(white).toBeGreaterThan(color.count / 5);
    g.dispose();
  });

  it('décode le dauphin centré sur le corps, sans glow et sous 950 triangles', () => {
    const g = createDolphinGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(950);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThan(-1.5);
    expect(box.max.x).toBeLessThan(1.5);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.5);
    expect(box.max.y).toBeGreaterThan(0.65);
    expect(box.max.y).toBeLessThan(0.85);
    g.dispose();
  });

  it('décode la mouette en vol plané, sans glow, envergure ≈ 2,3 m et sous 850 triangles', () => {
    const g = createGullGeometry();
    const tris = g.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(850);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const glow = g.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    const box = g.boundingBox!;
    expect(box.min.y).toBeGreaterThanOrEqual(0);
    expect(box.max.y).toBeGreaterThan(0.65);
    expect(box.max.y).toBeLessThan(1.0);
    // Envergure symétrique en ±Z (≈ 2,32 m) pour la lisibilité dans le ciel.
    expect(box.max.z - box.min.z).toBeGreaterThan(2.0);
    expect(box.max.z - box.min.z).toBeLessThan(2.7);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(0.01);
    g.dispose();
  });

  it('décode le tunnel gâteau avec gabarit libre, bougies lumineuses et budget réduit', () => {
    const g = createCakeMoundGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThan(3200);
    expect(g.boundingBox!.min.x).toBeGreaterThan(-1);
    expect(g.boundingBox!.max.x).toBeLessThan(33);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.15);
    expect(g.boundingBox!.max.y).toBeGreaterThan(10);
    // Gabarit de passage libre PORTAL (halfWidth = 2.6, height = 3.6) respecté sur tout le tunnel.
    let lit = 0;
    for (let i = 0; i < pos.count; i++) {
      if (glow.getX(i) > 0) lit++;
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x > 0.2 && x < 31.8 && y > 0) {
        expect((z / 2.6) ** 2 + (y / 3.6) ** 2).toBeGreaterThanOrEqual(1);
      }
    }
    expect(lit).toBeGreaterThan(0);
    g.dispose();
  });

  it('décode l’oasis dans le budget low-poly avec soubassement en pente sous y = 0', () => {
    const g = createOasisGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(1978);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    expect(g.boundingBox!.min.y).toBeLessThanOrEqual(-1.1);
    expect(g.boundingBox!.max.y).toBeGreaterThan(5);
    expect(g.boundingBox!.max.y).toBeLessThan(6.5);
    // Aucun sommet lumineux la nuit et talus inférieur plus large que la crête de berge.
    let maxRCrest = 0;
    let maxRBottom = 0;
    for (let i = 0; i < pos.count; i++) {
      expect(glow.getX(i)).toBe(0);
      const y = pos.getY(i);
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (y > 0.15 && y < 0.4) maxRCrest = Math.max(maxRCrest, r);
      if (y < -1.2) maxRBottom = Math.max(maxRBottom, r);
    }
    expect(maxRBottom).toBeGreaterThan(maxRCrest + 0.5);
    g.dispose();
  });

  it('décode le palmier isolé sous 450 triangles, ancré sous y = 0 et cohérent avec l’oasis', () => {
    const g = createPalmGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(450);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    expect(g.boundingBox!.min.y).toBeLessThanOrEqual(-0.15);
    expect(g.boundingBox!.max.y).toBeGreaterThan(5);
    expect(g.boundingBox!.max.y).toBeLessThan(6.2);
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // Vérifie qu'aucune facette verte ne glisse sur le bas du tronc (intégrité table couleurs).
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      const minY = Math.min(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      if (minY < 1) expect(col.getX(i)).toBeGreaterThan(col.getY(i));
    }
    g.dispose();
  });

  it('décode la sucette spirale sous 350 triangles, orientée en ±Z et ancrée sous y = 0', () => {
    const g = createSwirlLollipopGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(350);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThanOrEqual(-1.6);
    expect(box.max.x).toBeLessThanOrEqual(1.6);
    expect(box.min.y).toBeLessThanOrEqual(-0.05);
    expect(box.max.y).toBeGreaterThan(4.7);
    expect(box.max.y).toBeLessThan(5.1);
    // Disque dans le plan XY (largeur X >> épaisseur Z) pour DISC_TO_CAMERA et caramelPond.
    expect(box.max.x - box.min.x).toBeGreaterThan((box.max.z - box.min.z) * 3);
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // Le bas du bâton (y < 1.6) ne contient que la couleur crème chaude (r >= g >= b > 0.5).
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      const maxY = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      if (maxY < 1.6) {
        expect(col.getX(i)).toBeGreaterThan(0.7);
        expect(col.getY(i)).toBeGreaterThan(0.6);
        expect(col.getZ(i)).toBeGreaterThan(0.5);
      }
    }
    g.dispose();
  });

  it('décode la sucette à la menthe sous 350 triangles, orientée en ±Z et ancrée sous y = 0', () => {
    const g = createPeppermintGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(350);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThanOrEqual(-1.4);
    expect(box.max.x).toBeLessThanOrEqual(1.4);
    expect(box.min.y).toBeLessThanOrEqual(-0.05);
    expect(box.max.y).toBeGreaterThan(4.5);
    expect(box.max.y).toBeLessThan(4.9);
    // Disque dans le plan XY (largeur X >> épaisseur Z) pour DISC_TO_CAMERA et caramelPond.
    expect(box.max.x - box.min.x).toBeGreaterThan((box.max.z - box.min.z) * 3);
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // Le bas du bâton (y < 1.8) ne contient que la couleur crème chaude (pas de rouge cerise).
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      const maxY = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      if (maxY < 1.8) {
        expect(col.getX(i)).toBeGreaterThan(0.7);
        expect(col.getY(i)).toBeGreaterThan(0.6);
        expect(col.getZ(i)).toBeGreaterThan(0.5);
      }
    }
    g.dispose();
  });

  it('décode la boule de gomme unitaire sous 60 triangles, ancrée sous y = 0 et colorable', () => {
    const green = createGumdropGeometry('#4CC46A');
    const red = createGumdropGeometry('#F2475E');
    const tris = green.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(60);
    expect(green.getAttribute('color')).toBeDefined();
    expect(green.getAttribute('uv')).toBeDefined();
    const box = green.boundingBox!;
    expect(box.min.y).toBeLessThanOrEqual(-0.04);
    expect(box.max.y).toBeGreaterThan(1.35);
    expect(box.max.y).toBeLessThan(1.55);
    expect(box.max.x).toBeLessThanOrEqual(1.1);
    const glow = green.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // Vérifie que la couleur passée en paramètre teinte bien tout le maillage.
    const cGreen = green.getAttribute('color');
    const cRed = red.getAttribute('color');
    expect(cGreen.getY(0)).toBeGreaterThan(cGreen.getX(0));
    expect(cRed.getX(0)).toBeGreaterThan(cRed.getY(0));
    green.dispose();
    red.dispose();
  });

  it('décode la mare de caramel avec talus à 45° sous y = 0 et budget réduit', () => {
    const base = createCaramelPondBaseGeometry();
    const full = createDecorGeometry('caramelPond');
    const basePos = base.getAttribute('position');
    const fullPos = full.getAttribute('position');
    const baseTris = basePos.count / 3;
    const fullTris = fullPos.count / 3;
    expect(baseTris).toBeLessThanOrEqual(900);
    expect(fullTris).toBeLessThanOrEqual(4288);
    expect(base.getAttribute('color')).toBeDefined();
    expect(base.getAttribute('uv')).toBeDefined();
    expect(base.boundingBox!.min.y).toBeLessThanOrEqual(-1.25);
    expect(full.boundingBox!.max.y).toBeGreaterThan(4.4);
    expect(full.boundingBox!.max.y).toBeLessThan(5.4);
    // Talus extérieur à 45° : le rayon au pied (y = -1,3) dépasse la crête (y ≈ 0,28) d'environ 1,58 m.
    const glow = full.getAttribute('glow');
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    let maxRCrest = 0;
    let maxRBottom = 0;
    for (let i = 0; i < basePos.count; i++) {
      const y = basePos.getY(i);
      const r = Math.hypot(basePos.getX(i), basePos.getZ(i));
      if (y > 0.2 && y < 0.35) maxRCrest = Math.max(maxRCrest, r);
      if (y < -1.2) maxRBottom = Math.max(maxRBottom, r);
    }
    expect(maxRBottom - maxRCrest).toBeGreaterThan(1.3);
    expect(maxRBottom - maxRCrest).toBeLessThan(1.85);
    base.dispose();
    full.dispose();
  });

  it('décode le tunnel montagne avec gabarit libre PORTAL, 0 glow et budget low-poly sobre', () => {
    const g = createTunnelMoundGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(1200);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThan(-1);
    expect(box.max.x).toBeLessThan(33);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.15);
    expect(box.max.y).toBeGreaterThan(9.5);
    expect(box.max.y).toBeLessThan(11);
    expect(box.min.z).toBeGreaterThanOrEqual(-10.1);
    expect(box.max.z).toBeLessThanOrEqual(10.1);
    // Gabarit de passage libre PORTAL (halfWidth = 2.6, height = 3.6) respecté sur tout le tunnel.
    for (let i = 0; i < pos.count; i++) {
      expect(glow.getX(i)).toBe(0);
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x > 0.2 && x < 31.8 && y > 0) {
        expect((z / 2.6) ** 2 + (y / 3.6) ** 2).toBeGreaterThanOrEqual(1);
      }
    }
    g.dispose();
  });

  it('décode le sapin enneigé sous 60 triangles, ancré sous y = 0 et compatible perchoir', () => {
    const g = createSnowPineGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(60);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.y).toBeLessThanOrEqual(-0.15);
    expect(box.max.y).toBeGreaterThan(4.4);
    expect(box.max.y).toBeLessThan(4.6);
    expect(box.max.x).toBeLessThanOrEqual(1.6);
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // Le bas du tronc (y < 0.8) est en bois brun (r > g > b).
    const col = g.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      const maxY = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      if (maxY < 0.8) {
        expect(col.getX(i)).toBeGreaterThan(col.getY(i));
        expect(col.getY(i)).toBeGreaterThan(col.getZ(i));
      }
    }
    g.dispose();
  });

  it('décode le sapin vert (pineTree) sur le même maillage 60 tris avec cime verte', () => {
    const g = createPineTreeGeometry();
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    const glow = g.getAttribute('glow');
    expect(pos.count / 3).toBeLessThanOrEqual(60);
    expect(g.boundingBox!.min.y).toBeLessThanOrEqual(-0.15);
    expect(g.boundingBox!.max.y).toBeGreaterThan(4.4);
    expect(g.boundingBox!.max.y).toBeLessThan(4.6);
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    // La cime (y > 3.6) est verte (g > r et g > b), sans neige blanche.
    for (let i = 0; i < pos.count; i += 3) {
      const minY = Math.min(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      if (minY > 3.6) {
        expect(col.getY(i)).toBeGreaterThan(col.getX(i));
        expect(col.getY(i)).toBeGreaterThan(col.getZ(i));
      }
    }
    g.dispose();
  });

  it('décode la butte rouge du désert avec gabarit libre PORTAL, 0 glow et budget sobre', () => {
    const g = createRedButteGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(1500);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThan(-1);
    expect(box.max.x).toBeLessThan(33);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.15);
    expect(box.max.y).toBeGreaterThan(8.5);
    expect(box.max.y).toBeLessThan(10.5);
    expect(box.min.z).toBeGreaterThanOrEqual(-10.1);
    expect(box.max.z).toBeLessThanOrEqual(10.1);
    // Gabarit de passage libre PORTAL (halfWidth = 2.6, height = 3.6) respecté sur tout le tunnel.
    for (let i = 0; i < pos.count; i++) {
      expect(glow.getX(i)).toBe(0);
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x > 0.2 && x < 31.8 && y > 0) {
        expect((z / 2.6) ** 2 + (y / 3.6) ** 2).toBeGreaterThanOrEqual(1);
      }
    }
    g.dispose();
  });

  it('décode les portails de tunnel avec gabarit libre PORTAL, lanternes glow et budget réduit', () => {
    const g = createTunnelPortalsGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(1500);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    expect(box.min.x).toBeGreaterThan(-1.2);
    expect(box.max.x).toBeLessThan(33.2);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.15);
    expect(box.max.y).toBeGreaterThan(4.2);
    expect(box.max.y).toBeLessThanOrEqual(4.55);
    expect(box.min.z).toBeGreaterThanOrEqual(-3.5);
    expect(box.max.z).toBeLessThanOrEqual(3.5);
    // Gabarit de passage libre PORTAL (halfWidth = 2.6, height = 3.6) respecté sur toute la traversée.
    let lit = 0;
    for (let i = 0; i < pos.count; i++) {
      if (glow.getX(i) > 0) lit++;
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0) {
        expect((z / 2.6) ** 2 + (y / 3.6) ** 2).toBeGreaterThanOrEqual(1);
      }
    }
    expect(lit).toBeGreaterThan(0);
    g.dispose();
  });

  it('décode la tente du désert orientée vers +X, ancrée sous y = 0 et sans glow', () => {
    const g = createTentGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(600);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    const box = g.boundingBox!;
    expect(box.min.y).toBeLessThanOrEqual(-0.08);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.2);
    expect(box.max.y).toBeGreaterThan(3.1);
    expect(box.max.y).toBeLessThan(3.5);
    // Entrée + tapis d'accueil avancés vers +X, largeur symétrique en ±Z.
    expect(box.max.x).toBeGreaterThan(2.4);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(0.01);
    g.dispose();
  });

  it('décode la maison pain d’épices sous 1 424 tris, ancrée sous y = 0 et fenêtres glow', () => {
    const g = createGingerbreadGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(1424);
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    const box = g.boundingBox!;
    // Soubassement profond (-1,80 m) : aucun coin flottant sur les fortes pentes du biome Bonbons.
    expect(box.min.y).toBeLessThanOrEqual(-1.7);
    expect(box.min.y).toBeGreaterThanOrEqual(-1.9);
    expect(box.max.y).toBeGreaterThan(5.0);
    expect(box.max.y).toBeLessThan(5.35);
    expect(
      Math.hypot(
        Math.max(Math.abs(box.min.x), box.max.x),
        Math.max(Math.abs(box.min.z), box.max.z),
      ),
    ).toBeLessThan(3.4);
    // Seuls les vitrages (fenêtres latérales/arrière + lucarne pignon arrière) s'allument la nuit.
    let lit = 0;
    for (let i = 0; i < pos.count; i++) {
      if (glow.getX(i) > 0) {
        lit++;
        expect(pos.getY(i)).toBeGreaterThan(0.7);
        expect(pos.getY(i)).toBeLessThan(3.3);
      }
    }
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(pos.count / 10);
    g.dispose();
  });

  it('décode le cactus saguaro sous 200 triangles, ancré sous y = 0 et sans glow', () => {
    const g = createCactusGeometry();
    const pos = g.getAttribute('position');
    const glow = g.getAttribute('glow');
    const col = g.getAttribute('color');
    const tris = pos.count / 3;
    expect(tris).toBeLessThanOrEqual(200);
    expect(col).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    for (let i = 0; i < glow.count; i++) expect(glow.getX(i)).toBe(0);
    const box = g.boundingBox!;
    expect(box.min.y).toBeLessThanOrEqual(-0.15);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.25);
    expect(box.max.y).toBeGreaterThan(3.7);
    expect(box.max.y).toBeLessThan(4.2);
    // Bras étendus le long de ±Z (dans le rayon 1,4 m de DECOR_INFO.cactus).
    expect(Math.max(Math.abs(box.min.z), Math.abs(box.max.z))).toBeLessThanOrEqual(1.4);
    expect(box.max.z - box.min.z).toBeGreaterThan(2.2);
    expect(box.max.x - box.min.x).toBeLessThan(1.0);
    // Tous les sommets portent le vert franc saguaro (g > r et g > b).
    for (let i = 0; i < col.count; i++) {
      expect(col.getY(i)).toBeGreaterThan(col.getX(i));
      expect(col.getY(i)).toBeGreaterThan(col.getZ(i));
    }
    g.dispose();
  });
});
