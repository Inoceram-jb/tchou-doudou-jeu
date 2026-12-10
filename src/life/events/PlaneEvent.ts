import { DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D } from 'three';
import {
  createPlaneGeometry,
  createPropellerGeometry,
  PROPELLER_PIVOT,
} from '../../models/meshes/plane';
import { PALETTE } from '../../models/palette';
import { createLetterTexture } from '../../ui/emojiTexture';
import { numberLine, type LineKey } from '../../voice/voiceLines';
import { PLANE_PATH, planeHeading, planePosition } from '../planePath';
import type { StageKit } from './StageKit';

/** Avion à banderole : sa traversée est calée sur la caméra (`planePath`). */
interface Plane {
  readonly mesh: Mesh;
  /** L'hélice, enfant de l'avion : elle tourne (0.9 D2). */
  readonly propeller: Mesh;
  readonly side: 1 | -1;
  t: number;
  /** Chiffre à dire quand l'avion est bien à l'écran (dit une seule fois). */
  line: LineKey | null;
  /** Le chiffre de la banderole, redit à chaque toucher (recette 0.8). */
  readonly number: LineKey | null;
}

const PLANE_SCALE = 1.5;
/**
 * Vitesse de l'hélice (rad/s) : 3 tours par seconde, soit 18° par image à 60 images/s. Bien en
 * deçà du demi-tour par image (deux pales) : elle ne paraît jamais tourner à l'envers.
 */
const PROPELLER_SPIN = 3 * 2 * Math.PI;
/** Le chiffre n'est dit que si l'avion est dans cette part de l'image (coordonnées normalisées). */
const PLANE_SAY_FRAME = 0.8;

/** Avion à banderole (GDD §6.3) : il tire un grand chiffre, dit quand on le voit bien. */
export class PlaneEvent {
  private plane: Plane | null = null;
  private readonly planeAt = new Vector3();

  constructor(private readonly kit: StageKit) {}

  /** Ce que le copilote peut toucher : l'avion et sa banderole. */
  collect(out: Object3D[]): void {
    if (this.plane) out.push(this.plane.mesh);
  }

  /** Le chiffre que dit l'avion touché (`root` : l'avion, banderole comprise), sinon `null`. */
  numberOf(root: Object3D): LineKey | null {
    return this.plane?.mesh === root ? this.plane.number : null;
  }

  start(side: 1 | -1, n: number): boolean {
    if (this.plane) return false;
    const plane = this.kit.mesh(createPlaneGeometry());
    plane.scale.setScalar(PLANE_SCALE);
    // L'hélice, à part pour tourner (un appel de dessin de plus, le temps de la traversée).
    const propeller = this.kit.mesh(createPropellerGeometry());
    propeller.name = 'propeller';
    propeller.position.set(...PROPELLER_PIVOT);
    plane.add(propeller);
    // Banderole avec un grand chiffre, tirée derrière l'avion.
    const texture = createLetterTexture(String(n), PALETTE.tomato, 256);
    // Chiffre carré (texture partagée, non déformée) sur une toile crème plus large.
    const banner = new Mesh(
      new PlaneGeometry(2.8, 2.8),
      new MeshBasicMaterial({ map: texture, color: '#FFFFFF', transparent: true }),
    );
    const backing = new Mesh(
      new PlaneGeometry(6.2, 2.8),
      new MeshBasicMaterial({ color: PALETTE.cream, side: DoubleSide }),
    );
    backing.position.set(-5.8, -0.4, 0);
    // Face lisible tournée vers le train, quel que soit le sens du passage (jamais en miroir).
    banner.position.set(-5.8, -0.4, side > 0 ? -0.02 : 0.02);
    if (side > 0) banner.rotation.y = Math.PI;
    plane.add(backing, banner);
    this.kit.group.add(plane);
    this.plane = {
      mesh: plane,
      propeller,
      side,
      t: 0,
      line: numberLine(n),
      number: numberLine(n),
    };
    this.update(0);
    return true;
  }

  /**
   * L'avion traverse l'image de la caméra active (retour de recette M4 : posé dans le monde,
   * il passait parfois au-dessus du train ou hors champ). Le chiffre est dit quand il est
   * bien visible, au milieu de sa traversée.
   */
  update(dt: number): void {
    const p = this.plane;
    if (!p) return;
    p.t += dt;
    const world = this.kit.world;
    const camera = world.camera;
    const u = p.t / PLANE_PATH.life;
    const origin = world.origin;
    const ground = (x: number, z: number): number => world.ground(x + origin.x, z + origin.z);
    planePosition(camera, Math.min(1, u), p.side, ground, this.planeAt);
    p.mesh.position.copy(this.planeAt);
    p.mesh.position.y += Math.sin(p.t * 0.8) * 0.4;
    p.mesh.rotation.y = planeHeading(camera, p.side);
    p.propeller.rotation.x = (p.t * PROPELLER_SPIN) % (2 * Math.PI);
    if (p.line && u >= PLANE_PATH.sayFrom && u <= PLANE_PATH.sayUntil) {
      const s = this.planeAt.project(camera);
      if (Math.abs(s.x) < PLANE_SAY_FRAME && Math.abs(s.y) < PLANE_SAY_FRAME && s.z < 1) {
        this.kit.out.say(p.line);
        p.line = null;
      }
    }
    if (u >= 1) {
      this.kit.release(p.mesh);
      this.plane = null;
    }
  }

  dispose(): void {
    if (this.plane) this.kit.release(this.plane.mesh);
    this.plane = null;
  }
}
