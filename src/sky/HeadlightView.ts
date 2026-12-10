import {
  AdditiveBlending,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';
import { createHaloTexture } from './HaloView';

const BEAM_LENGTH = 16;
const ON = '#FFF3C4';
const OFF = '#8A8270';

/**
 * Où le phare est posé, en repère de la loco : `ahead` m devant le nez, à `height` m. Sous le
 * sourire de toutes les locos (testé) : à 1,05 m, l'ampoule en cachait le bas (addendum 0.1.1, B2).
 */
export const HEADLIGHT_MOUNT = { ahead: 0.12, height: 0.8, bulbRadius: 0.2 } as const;

/**
 * Phare de la loco (GDD §3.1, §6.4) : ampoule, halo, faisceau doux visible et une lumière
 * qui éclaire la voie devant. La lumière reste dans la scène, éteinte à 0 : pas de
 * recompilation des shaders quand on allume ou éteint. Repère local : nez de la loco, +X.
 */
export class HeadlightView {
  readonly group = new Group();
  private readonly light: SpotLight;
  private readonly bulb: Mesh<SphereGeometry, MeshBasicMaterial>;
  private readonly beam: Mesh<ConeGeometry, MeshBasicMaterial>;
  private readonly halo: Sprite;
  private readonly haloTexture: Texture;
  private level = 0;
  private bulbSize = 1;

  constructor() {
    this.group.name = 'headlight';
    this.bulb = new Mesh(
      new SphereGeometry(HEADLIGHT_MOUNT.bulbRadius, 12, 8),
      new MeshBasicMaterial({ color: OFF }),
    );
    this.haloTexture = createHaloTexture();
    this.halo = new Sprite(
      new SpriteMaterial({
        map: this.haloTexture,
        color: '#FFE7A0',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        opacity: 0,
      }),
    );
    this.halo.scale.setScalar(2.6);
    // Faisceau : cône couché le long de +X, pointe sur l'ampoule.
    this.beam = new Mesh(
      new ConeGeometry(2.4, BEAM_LENGTH, 20, 1, true),
      new MeshBasicMaterial({
        color: '#FFF0B0',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.beam.rotation.z = Math.PI / 2;
    this.beam.position.x = BEAM_LENGTH / 2;
    this.light = new SpotLight('#FFF0C8', 0, 45, 0.5, 0.6, 1.4);
    const target = new Object3D();
    target.position.set(20, -1.2, 0);
    this.light.target = target;
    this.group.add(this.bulb, this.halo, this.beam, this.light, target);
  }

  get isOn(): boolean {
    return this.level > 0.5;
  }

  get bulbVisible(): boolean {
    return this.bulb.visible;
  }

  /** Débogage (`?off=`, addendum 0.8.1 A5) : le faisceau ou le halo quittent la scène. */
  switchOff(part: 'beam' | 'halo'): void {
    (part === 'beam' ? this.beam : this.halo).removeFromParent();
  }

  /** Allume ou éteint, montre ou retire l'ampoule, en douceur (`dt` en secondes). */
  update(on: boolean, bulbShown: boolean, dt: number): void {
    const ease = 1 - Math.exp(-dt / 0.15);
    this.level += ((on ? 1 : 0) - this.level) * ease;
    this.bulbSize += ((bulbShown ? 1 : 0) - this.bulbSize) * ease;
    this.bulb.scale.setScalar(this.bulbSize);
    this.bulb.visible = this.bulbSize > 0.02;
    this.light.intensity = 260 * this.level;
    this.bulb.material.color.set(this.level > 0.5 ? ON : OFF);
    this.halo.material.opacity = 0.9 * this.level;
    this.beam.material.opacity = 0.12 * this.level;
    this.beam.visible = this.level > 0.02;
  }

  dispose(): void {
    this.bulb.geometry.dispose();
    this.bulb.material.dispose();
    this.halo.material.dispose();
    this.haloTexture.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.light.dispose();
  }
}
