import { Sprite, SpriteMaterial, type Vector3 } from 'three';
import { letterTexture } from '../ui/emojiTexture';

const COUNT = 3;
/** Durée de la montée d'un « Z » (s). */
const RISE = 2.4;

/**
 * Les « Z » qui montent au-dessus de la loco endormie (fin de session, GDD §10.3) : trois
 * lettres qui s'élèvent en grossissant et s'effacent, en boucle.
 */
export class ZzzView {
  readonly sprites: Sprite[] = [];
  private time = 0;
  private active = false;

  constructor() {
    for (let i = 0; i < COUNT; i++) {
      const material = new SpriteMaterial({
        map: letterTexture('Z', '#FFFFFF'),
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 3;
      this.sprites.push(sprite);
    }
  }

  setActive(on: boolean): void {
    this.active = on;
    this.time = 0;
    for (const s of this.sprites) s.visible = on;
  }

  /** `from` : point de départ, en coordonnées de rendu (au-dessus de la cabine). */
  update(dt: number, from: Vector3): void {
    if (!this.active) return;
    this.time += dt;
    this.sprites.forEach((s, i) => {
      const t = ((this.time + (i * RISE) / COUNT) % RISE) / RISE;
      s.position.set(from.x + Math.sin(t * 5 + i) * 0.35, from.y + 0.3 + t * 2.4, from.z);
      s.scale.setScalar(0.7 + t * 0.9);
      s.material.opacity = Math.min(1, t * 5) * (1 - t);
    });
  }

  dispose(): void {
    for (const s of this.sprites) s.material.dispose();
  }
}
