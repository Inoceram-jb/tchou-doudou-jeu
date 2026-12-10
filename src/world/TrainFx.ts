import { TextureLoader, Vector3, type Texture } from 'three';
import type { Rng } from '../core/Rng';
import { LOCO_LOOK } from '../models/vehicles';
import type { LocoId } from '../train/catalog';
import type { VehiclePose } from '../train/Consist';
import type { TrainView } from '../train/TrainView';
import { SmokeParticles } from './SmokeParticles';
import { createSparkles } from './sparkles';

const SMOKE_TEXTURE = `${import.meta.env.BASE_URL}textures/kenney-smoke-particles/PNG/White%20puff/whitePuff00.png`;
/** Une bouffée de vapeur tous les … m parcourus. */
const CHUFF_METERS = 1.8;
/** Loco Étoile : deux étoiles tous les … m. */
const SPARKLE_METERS = 0.6;
/** Train rapide : filets de vent au-dessus de … m/s, tous les … s. */
const WIND_SPEED = 10;
const WIND_SECONDS = 0.05;
/** À l'arrêt, une petite bouffée toutes les … s. */
const IDLE_PUFF_SECONDS = 1.4;

/** Ce que les effets lisent du train (sa vue change à chaque recomposition). */
export interface TrainFxSource {
  trainView(): TrainView;
  loco(): LocoId;
  speed(): number;
  locoPose(): VehiclePose;
}

/** Effets du train : vapeur de la cheminée et du sifflet, étoiles de la loco Étoile, vent. */
export class TrainFx {
  readonly smoke: SmokeParticles;
  readonly sparkles: SmokeParticles;
  private readonly sparkleRng: Rng;
  private smokeTexture: Texture | null = null;
  private chuffDistance = 0;
  private sparkleDistance = 0;
  private windTimer = 0;
  private idleTimer = 0;
  private readonly tmp = new Vector3();

  constructor(
    rng: Rng,
    private readonly src: TrainFxSource,
  ) {
    this.smoke = new SmokeParticles(rng.fork('fx'));
    this.sparkles = createSparkles(rng.fork('sparkles'));
    this.sparkleRng = rng.fork('sparkleTrail');
  }

  /** Sprite de la fumée (chargé en arrière-plan ; pas de fumée avant). */
  loadTexture(): void {
    new TextureLoader().load(SMOKE_TEXTURE, (texture) => {
      this.smokeTexture = texture;
      this.smoke.setMap(texture);
    });
  }

  /** Le train a parcouru `travelled` m pendant cette image. */
  emit(travelled: number, dt: number): void {
    this.emitSmoke(travelled, dt);
    this.emitWind(dt);
    this.emitSparkles(travelled);
  }

  /** Petit nuage du sifflet, à l'endroit propre à chaque loco (dôme, gyrophare, cloche…). */
  whistlePuff(): void {
    const [lx, ly, lz] = LOCO_LOOK[this.src.loco()].whistleAt;
    const p = this.src.trainView().locoPoint(lx, ly, lz, this.tmp);
    for (let i = 0; i < 4; i++) this.puff(p.x, p.y, p.z, 0, 3.2 + i * 0.4, 0, 0.45, 0.9);
  }

  update(dt: number): void {
    this.smoke.update(dt);
    this.sparkles.update(dt);
  }

  /** Floating origin : les particules suivent le monde. */
  shift(dx: number, dz: number): void {
    this.smoke.shift(dx, dz);
    this.sparkles.shift(dx, dz);
  }

  dispose(): void {
    this.smoke.dispose();
    this.sparkles.mesh.material.uniforms.map?.value?.dispose();
    this.sparkles.dispose();
    this.smokeTexture?.dispose();
  }

  private emitSmoke(travelled: number, dt: number): void {
    const view = this.src.trainView();
    if (!this.smokeTexture || !view.hasChimney) return;
    view.chimneyTop(this.tmp);
    this.chuffDistance += Math.abs(travelled);
    if (this.chuffDistance >= CHUFF_METERS) {
      this.chuffDistance %= CHUFF_METERS;
      this.puff(this.tmp.x, this.tmp.y, this.tmp.z, 0, 2.4, 0, 0.7, 1.8);
    }
    if (Math.abs(this.src.speed()) < 0.3) {
      this.idleTimer += dt;
      if (this.idleTimer >= IDLE_PUFF_SECONDS) {
        this.idleTimer = 0;
        this.puff(this.tmp.x, this.tmp.y, this.tmp.z, 0, 1.2, 0, 0.5, 2.4);
      }
    }
  }

  /** GDD §8.1 : traînée de vent du train rapide à pleine vitesse (filets de chaque côté). */
  private emitWind(dt: number): void {
    const from = LOCO_LOOK[this.src.loco()].windFrom;
    if (!from || this.src.speed() < WIND_SPEED) {
      this.windTimer = 0;
      return;
    }
    this.windTimer += dt;
    if (this.windTimer < WIND_SECONDS) return;
    this.windTimer = 0;
    for (const side of [-1, 1]) {
      const p = this.src.trainView().locoPoint(from[0], from[1], side * 0.8, this.tmp);
      const loco = this.src.locoPose();
      const vx = Math.sin(loco.heading) * side * 0.6;
      const vz = Math.cos(loco.heading) * side * 0.6;
      this.puff(p.x, p.y, p.z, vx, 0.2, vz, 0.28, 0.35);
    }
  }

  /** GDD §8.1 : la loco Étoile laisse derrière elle des étoiles qui scintillent. */
  private emitSparkles(travelled: number): void {
    const from = LOCO_LOOK[this.src.loco()].sparklesFrom;
    if (!from) return;
    this.sparkleDistance += Math.abs(travelled);
    if (this.sparkleDistance < SPARKLE_METERS) return;
    this.sparkleDistance %= SPARKLE_METERS;
    const rng = this.sparkleRng;
    for (let i = 0; i < 2; i++) {
      const p = this.src
        .trainView()
        .locoPoint(from[0], from[1] + rng.range(-0.4, 0.4), rng.range(-0.7, 0.7), this.tmp);
      this.sparkles.puff(
        p.x,
        p.y,
        p.z,
        0,
        rng.range(0.2, 0.9),
        0,
        rng.range(0.35, 0.6),
        rng.range(1.2, 2),
      );
    }
  }

  private puff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
  ): void {
    if (this.smokeTexture) this.smoke.puff(x, y, z, vx, vy, vz, size, life);
  }
}
