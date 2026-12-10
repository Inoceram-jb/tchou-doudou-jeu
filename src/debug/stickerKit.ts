import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { createRng } from '../core/Rng';
import type { AgentKind } from '../life/agentKinds';
import { createAnimalGeometry } from '../models/animals';
import { createDecorGeometry, type DecorKind } from '../models/decor';
import { PALETTE } from '../models/palette';
import { PartsBuilder } from '../models/PartsBuilder';
import { cloudGeometry } from '../sky/CloudView';
import { cloudLayout } from '../sky/clouds';
import { lineSegment } from '../track/segments';
import { createTrackGeometry, fillTrackGeometry } from '../track/trackMesh';

/** Un sujet d'autocollant : ce qu'on photographie, d'où, et sur quel fond. */
export interface StickerPose {
  readonly object: Object3D;
  /** Du sujet vers la caméra. Les modèles regardent +X ; leur gauche est −Z. */
  readonly toward: readonly [number, number, number];
  /** Pastille ronde derrière le sujet (scènes de ciel). */
  readonly disc?: string;
  /** Part du diamètre de la pastille occupée par le sujet. */
  readonly fill?: number;
}

export const THREE_QUARTER = [1, 0.35, -0.9] as const;
export const DIORAMA = [1, 0.6, -1.1] as const;
export const FACING = [0, 0, 1] as const;
export const NIGHT = '#2E3B6E';

export type Place = readonly [number, number, number];

/** Ce qu'un objet du décor garde sous son pied : moins que l'épaisseur du socle (0,5 m). */
const BURIED = 0.3;

/** Les vêtements blancs (comme les murs des immeubles) prennent cette couleur. */
function dress(g: BufferGeometry, hex: string): BufferGeometry {
  const color = g.getAttribute('color');
  const c = new Color(hex);
  for (let i = 0; i < color.count; i++) {
    if (color.getX(i) > 0.99 && color.getY(i) > 0.99 && color.getZ(i) > 0.99) {
      color.setXYZ(i, c.r, c.g, c.b);
    }
  }
  return g;
}

/** Couleur des vêtements (palette, comme la galerie des parapluies). */
const SHIRTS: Partial<Record<AgentKind, string>> = {
  pedestrian: PALETTE.sky,
  child: PALETTE.apple,
  farmer: PALETTE.tomato,
  // La coque du bateau, l'ourson en gomme (addendum 0.4).
  boat: PALETTE.tomato,
  gummyBear: '#F2475E',
};

/** Le studio : le matériau des jouets, et l'assemblage des sujets. */
export class Kit {
  constructor(readonly wood: Material) {}

  mesh(g: BufferGeometry, at: Place = [0, 0, 0], turn = 0, scale = 1, m?: Material): Mesh {
    const mesh = new Mesh(g, m ?? this.wood);
    mesh.position.set(...at);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  group(...children: Object3D[]): Group {
    const g = new Group();
    g.add(...children);
    return g;
  }

  animal(kind: AgentKind, at: Place = [0, 0, 0], turn = 0): Mesh {
    const shirt = SHIRTS[kind];
    const g = createAnimalGeometry(kind);
    return this.mesh(shirt ? dress(g, shirt) : g, at, turn);
  }

  /**
   * Un objet du décor. Son soubassement (jusqu'à 4 m sous terre, pour les pentes) est arasé à
   * `BURIED` m sous son pied : il reste caché dans le socle (0.7 D5).
   */
  decor(kind: DecorKind, at: Place, turn = 0, scale = 1, wall?: string): Mesh {
    const g = createDecorGeometry(kind);
    const pos = g.getAttribute('position');
    const floor = -BURIED / scale;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) < floor) pos.setY(i, floor);
    pos.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return this.mesh(wall ? dress(g, wall) : g, at, turn, scale);
  }

  /** Socle rond du diorama : bois clair, dessus d'herbe (ou de pavés, de neige). */
  base(radius: number, top: string = PALETTE.grass): Mesh {
    const b = new PartsBuilder();
    b.add(new CylinderGeometry(radius, radius, 0.5, 48), PALETTE.woodGroove, {
      position: [0, -0.3, 0],
    });
    b.add(new CylinderGeometry(radius - 0.12, radius - 0.12, 0.12, 48), top, {
      position: [0, -0.02, 0],
    });
    const mesh = this.mesh(b.build());
    mesh.castShadow = false;
    return mesh;
  }

  /** Un bout de voie droite, de `from` à `to` le long de X. */
  track(from: number, to: number): Mesh {
    const g = createTrackGeometry(2);
    fillTrackGeometry(g, [lineSegment({ x: from, z: 0, heading: 0 }, to - from)], 0, 0, 0);
    const mesh = this.mesh(g);
    mesh.castShadow = false;
    return mesh;
  }

  /** Image plate (Lune, traînée, goutte) tournée vers la caméra. */
  flat(texture: Texture, width: number, height: number, at: Place, roll = 0): Mesh {
    const m = new MeshBasicMaterial({ map: texture, transparent: true, side: DoubleSide });
    const mesh = new Mesh(new PlaneGeometry(width, height), m);
    mesh.position.set(...at);
    mesh.rotation.z = roll;
    return mesh;
  }

  sprite(texture: Texture, width: number, height: number, at: Place): Sprite {
    const s = new Sprite(new SpriteMaterial({ map: texture }));
    s.scale.set(width, height, 1);
    s.position.set(...at);
    return s;
  }

  /** Étoile à cinq branches (la tête de l'étoile filante). */
  star(radius: number, at: Place): Mesh {
    const shape = new Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? radius : radius * 0.45;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const m = new MeshBasicMaterial({ color: '#FFE37A' });
    return this.mesh(new ShapeGeometry(shape), at, 0, 1, m);
  }

  /** Petites étoiles du ciel de nuit (les `Points` du jeu sont des ronds). */
  stars(places: readonly Place[], size: number): Mesh[] {
    const m = new MeshBasicMaterial({ color: '#FFF4C2' });
    return places.map((at) => this.mesh(new SphereGeometry(size, 10, 8), at, 0, 1, m));
  }

  /** Un nuage du jeu (le premier de la mise en page), face à +Z, centré, `width` de large. */
  cloud(width: number, at: Place, tint = '#FFFFFF'): Mesh {
    const puffs = cloudLayout(createRng(5), [])[0]?.puffs ?? [];
    const g = cloudGeometry([{ azimuth: -Math.PI / 2, elevation: 0, puffs }]);
    g.computeBoundingBox();
    const box = g.boundingBox;
    if (!box) throw new Error('studio : nuage vide');
    g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const m = new MeshBasicMaterial({ vertexColors: true, color: tint });
    return this.mesh(g, at, 0, width / (box.max.x - box.min.x), m);
  }
}

export const friend =
  (kind: AgentKind, toward: StickerPose['toward'] = THREE_QUARTER) =>
  (k: Kit): StickerPose => ({ object: k.animal(kind), toward });
