import { Group, Mesh, Sprite, SpriteMaterial, type BufferGeometry, type Material } from 'three';
import { BOING, boingScale } from '../copilot/touchFx';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import {
  BALLOON_CENTER_Y,
  createLetterBalloon,
  createMilestonePost,
  MILESTONE_DISC_Y,
} from '../models/eduProps';
import { BASE_COLORS, PALETTE, type BaseColor } from '../models/palette';
import { badgeTexture } from '../ui/emojiTexture';
import { Confetti } from './Confetti';

/** Couleur du chiffre `n` (bornes, comptages) : les 6 couleurs de base, dans l'ordre. */
export const numberColor = (n: number): string =>
  PALETTE[BASE_COLORS[(n - 1 + BASE_COLORS.length) % BASE_COLORS.length] as BaseColor];

/** Un objet posé en coordonnées absolues (le rendu soustrait l'origine). */
interface Placed {
  readonly object: Mesh | Sprite | Group;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const NUMBER_SIZE = 1.5;
const BALLOON_LETTER_SIZE = 2.3;
/** Ballon agrandi : bien visible de loin, le train passe dessous. */
const BALLOON_SCALE = 1.4;

/**
 * Rendu de l'éveil (GDD §10) : bornes 1 → 10, ballon-lettre, fête du défi « Où est… ? »,
 * chiffres géants au-dessus des animaux comptés, confettis et feux d'artifice. La logique est
 * dans `EduSystem` (et ses modules purs) ; ici, seulement les images et leurs animations.
 */
export class EduStage {
  readonly group = new Group();
  readonly confetti: Confetti;
  private readonly postGeometry = createMilestonePost();
  private readonly milestones = new Map<number, Placed[]>();
  /** Bornes qui rebondissent (annonce) : clé et temps écoulé. */
  private bounces: { key: number; object: Placed['object']; t: number }[] = [];
  private readonly sprites = new Map<string, SpriteMaterial>();
  private balloon: { mesh: Mesh; letter: Sprite; x: number; y: number; z: number } | null = null;
  private numbers: (Placed & { object: Sprite; t: number })[] = [];
  private t = 0;

  constructor(
    private readonly material: Material,
    private readonly origin: FloatingOrigin,
    rng: Rng,
  ) {
    this.group.name = 'edu';
    this.confetti = new Confetti(rng);
    this.group.add(this.confetti.points);
  }

  // ——— Bornes ———————————————————————————————————————————————————————————

  /** Borne `n` (clé `key`) au pied (x, y, z), le disque tourné vers le train qui arrive. */
  addMilestone(key: number, n: number, x: number, y: number, z: number, heading: number): void {
    const post = new Mesh(this.postGeometry, this.material);
    post.castShadow = true;
    const disc = new Sprite(this.spriteMaterial(String(n), numberColor(n), false));
    disc.scale.setScalar(1.25);
    // Le disque est au-dessus du poteau (le poteau ne le coupe pas).
    disc.position.y = MILESTONE_DISC_Y + 0.75;
    const group = new Group();
    group.add(post, disc);
    group.rotation.y = heading;
    const placed: Placed = { object: group, x, y, z };
    this.put(placed);
    this.group.add(group);
    this.milestones.set(key, [placed]);
  }

  removeMilestone(key: number): void {
    for (const p of this.milestones.get(key) ?? []) this.group.remove(p.object);
    this.milestones.delete(key);
    this.bounces = this.bounces.filter((b) => b.key !== key);
  }

  /** Annonce de la borne : elle rebondit comme un décor touché (`boingScale`), sans son. */
  bounceMilestone(key: number): void {
    const object = this.milestones.get(key)?.[0]?.object;
    if (!object) return;
    const running = this.bounces.find((b) => b.key === key);
    if (running) running.t = 0;
    else this.bounces.push({ key, object, t: 0 });
  }

  // ——— Ballon-lettre ————————————————————————————————————————————————————

  /** Ballon-lettre au-dessus de la voie ; son centre est à `y + BALLOON_CENTER_Y`. */
  showBalloon(letter: string, color: BaseColor, x: number, y: number, z: number): void {
    this.hideBalloon();
    const mesh = new Mesh(createLetterBalloon(PALETTE[color]), this.material);
    mesh.castShadow = true;
    mesh.scale.setScalar(BALLOON_SCALE);
    // La lettre est au centre du ballon : dessinée par-dessus pour rester lisible.
    const sprite = new Sprite(this.spriteMaterial(letter, PALETTE[color], true));
    sprite.scale.setScalar(BALLOON_LETTER_SIZE);
    sprite.renderOrder = 5;
    this.group.add(mesh, sprite);
    this.balloon = { mesh, letter: sprite, x, y, z };
    this.updateBalloon();
  }

  /** Pop ! Le ballon disparaît dans une gerbe de confettis ; renvoie son centre (rendu). */
  popBalloon(): { x: number; y: number; z: number } | null {
    const b = this.balloon;
    if (!b) return null;
    const center = { x: b.letter.position.x, y: b.letter.position.y, z: b.letter.position.z };
    this.confetti.burst(center.x, center.y, center.z, 140, 6);
    this.hideBalloon();
    return center;
  }

  // ——— Défi « Où est… ? » ————————————————————————————————————————————————

  /**
   * Fête au-dessus du bâtiment trouvé (coordonnées absolues) : confettis. Le bâtiment lui-même
   * est un objet du décor, repeint et animé par `DecorView` (le défi ne crée rien).
   */
  confettiAt(x: number, y: number, z: number, big: boolean): void {
    this.confetti.burst(
      this.origin.toRenderX(x),
      y,
      this.origin.toRenderZ(z),
      big ? 160 : 70,
      big ? 7 : 5,
    );
  }

  // ——— Chiffres géants (comptage) ———————————————————————————————————————————

  addNumber(n: number, x: number, y: number, z: number): void {
    const sprite = new Sprite(this.spriteMaterial(String(n), numberColor(n), true));
    sprite.renderOrder = 10;
    sprite.scale.setScalar(0.01);
    const placed = { object: sprite, x, y, z, t: 0 };
    this.put(placed);
    this.group.add(sprite);
    this.numbers.push(placed);
  }

  clearNumbers(): void {
    for (const n of this.numbers) this.group.remove(n.object);
    this.numbers = [];
  }

  /** Petit feu d'artifice (borne 10, GDD §10.2) au-dessus de (x, y, z), repère de rendu. */
  fireworks(x: number, y: number, z: number): void {
    this.confetti.firework(x, y + 16, z, 110, 7);
  }

  // ——— Boucle ————————————————————————————————————————————————————————————

  update(dt: number): void {
    this.t += dt;
    this.confetti.update(dt);
    this.updateBalloon();
    this.updateBounces(dt);
    for (const n of this.numbers) {
      n.t += dt;
      const pop = Math.min(1, n.t / 0.25);
      n.object.scale.setScalar(
        Math.max(0.01, NUMBER_SIZE * pop * (1 + 0.25 * Math.sin(Math.PI * pop))),
      );
      n.object.position.y = n.y + 0.15 * Math.sin(this.t * 2 + n.x);
    }
  }

  onOriginShift(dx: number, dz: number): void {
    for (const list of this.milestones.values()) for (const p of list) this.put(p);
    for (const n of this.numbers) this.put(n);
    this.updateBalloon();
    this.confetti.shift(dx, dz);
  }

  get liveMilestones(): number {
    return this.milestones.size;
  }

  get hasBalloon(): boolean {
    return this.balloon !== null;
  }

  dispose(): void {
    this.hideBalloon();
    this.clearNumbers();
    for (const key of [...this.milestones.keys()]) this.removeMilestone(key);
    this.postGeometry.dispose();
    for (const mat of this.sprites.values()) mat.dispose();
    this.sprites.clear();
    this.confetti.dispose();
    this.group.clear();
  }

  private hideBalloon(): void {
    if (!this.balloon) return;
    this.group.remove(this.balloon.mesh, this.balloon.letter);
    (this.balloon.mesh.geometry as BufferGeometry).dispose();
    this.balloon = null;
  }

  /** Hauteur en `boingScale`, l'horizontale compense à moitié (comme `DecorView`). */
  private updateBounces(dt: number): void {
    for (let i = this.bounces.length - 1; i >= 0; i--) {
      const b = this.bounces[i]!;
      b.t += dt;
      const s = boingScale(b.t);
      const wide = 1 - (s - 1) / 2;
      b.object.scale.set(wide, s, wide);
      if (b.t >= BOING.seconds) this.bounces.splice(i, 1);
    }
  }

  private updateBalloon(): void {
    const b = this.balloon;
    if (!b) return;
    const bob = 0.25 * Math.sin(this.t * 1.6);
    const sway = 0.12 * Math.sin(this.t * 1.1);
    b.mesh.position.set(this.origin.toRenderX(b.x), b.y + bob, this.origin.toRenderZ(b.z));
    b.mesh.rotation.z = sway;
    b.letter.position.set(
      b.mesh.position.x,
      b.y + bob + BALLOON_CENTER_Y * BALLOON_SCALE,
      b.mesh.position.z,
    );
  }

  private put(p: Placed): void {
    p.object.position.set(this.origin.toRenderX(p.x), p.y, this.origin.toRenderZ(p.z));
  }

  /** Pastille (chiffre ou lettre) en image toujours tournée vers la caméra, mise en cache. */
  private spriteMaterial(text: string, color: string, onTop: boolean): SpriteMaterial {
    const key = `${text}:${color}:${onTop}`;
    let mat = this.sprites.get(key);
    if (!mat) {
      mat = new SpriteMaterial({ map: badgeTexture(text, color), depthTest: !onTop });
      this.sprites.set(key, mat);
    }
    return mat;
  }
}
