import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  type Scene,
} from 'three';
import type { BiomeWeights } from './biomeBlend';
import { BIOMES, type BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import { MAX_CARVE_DEPTH } from './featureCourses';
import { Horizon } from './Horizon';
import type { DayNightCycle } from '../sky/DayNightCycle';
import { applyOvercast } from '../sky/overcast';

/** Le sol de repli suit le train par pas de 20 m (pas de glissement visible). */
const GROUND_SNAP = 20;
/**
 * Sol de repli (visible seulement hors des chunks de terrain) : sous la voie la plus basse
 * possible, fond des vallées de viaduc compris. Un sol fixe plus haut recouvrait la voie et le
 * décor dans les descentes, puis l'eau au fond des vallées.
 */
export const FALLBACK_GROUND_Y =
  -Math.max(...BIOMES.map((id) => BIOME_DEFS[id].trackElevation)) - MAX_CARVE_DEPTH - 1.05;
const SUN_OFFSET = { x: -30, y: 50, z: 22 };
const SHADOW_HALF = 36;
/** Les couleurs d'ambiance changent en douceur (constante de temps, s). */
const COLOR_TAU = 1.5;

interface Palette {
  readonly sky: Color;
  readonly fog: Color;
  readonly ground: Color;
  readonly hills: Color;
}
const PALETTES: Readonly<Record<BiomeId, Palette>> = Object.fromEntries(
  BIOMES.map((id) => {
    const d = BIOME_DEFS[id];
    return [
      id,
      {
        sky: new Color(d.sky),
        fog: new Color(d.fog),
        ground: new Color(d.ground.low),
        hills: new Color(d.hills.color),
      },
    ];
  }),
) as Record<BiomeId, Palette>;

/**
 * Ambiance : ciel de matin de printemps et brouillard de distance teintés selon le biome
 * (GDD §5.1), soleil chaud dont l'ombre unique (1024 px) suit le train (GDD §16), sol de
 * repli infini, silhouettes lointaines.
 */
export class Environment {
  /** Ciel couvert (météo), de 0 à 1 : réglé avant `follow`. */
  cover = 0;
  private readonly sun: DirectionalLight;
  private readonly hemi: HemisphereLight;
  private readonly ground: Mesh<PlaneGeometry, MeshLambertMaterial>;
  private readonly horizon = new Horizon();
  /** Ciel affiché (biome teinté par l'heure) et ciel du biome seul (lissé). */
  private readonly sky: Color;
  private readonly biomeSky = new Color();
  private readonly biomeFog = new Color();
  private readonly biomeGround = new Color();
  private readonly fog: Fog;
  private readonly target = {
    sky: new Color(),
    fog: new Color(),
    ground: new Color(),
    hills: new Color(),
  };
  private readonly hills = new Color();
  private readonly tintedHills = new Color();
  private hillHeight = 22;
  private peaks = 0;
  private initialized = false;

  constructor(private readonly scene: Scene) {
    this.sky = new Color(BIOME_DEFS.countryside.sky);
    this.fog = new Fog(BIOME_DEFS.countryside.fog, 110, 330);
    scene.background = this.sky;
    scene.fog = this.fog;

    this.hemi = new HemisphereLight('#d9f1ff', '#a9d48a', 1.5);
    scene.add(this.hemi);
    this.sun = new DirectionalLight('#fff0d6', 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera;
    cam.left = -SHADOW_HALF;
    cam.right = SHADOW_HALF;
    cam.top = SHADOW_HALF;
    cam.bottom = -SHADOW_HALF;
    cam.near = 1;
    cam.far = 180;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun, this.sun.target);

    this.ground = new Mesh(
      new PlaneGeometry(1000, 1000),
      new MeshLambertMaterial({ color: BIOME_DEFS.countryside.ground.low }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.ground.name = 'ground';
    scene.add(this.ground, this.horizon.group);
  }

  /**
   * Suit le train (coordonnées de rendu, hauteur de voie `y`) et la caméra ; les couleurs
   * glissent vers le mélange de biomes `w` au point où se trouve le train.
   */
  follow(
    x: number,
    y: number,
    z: number,
    cameraX: number,
    cameraZ: number,
    w: BiomeWeights,
    dt: number,
    cycle: DayNightCycle,
  ): void {
    this.sun.position.set(x + SUN_OFFSET.x, y + SUN_OFFSET.y, z + SUN_OFFSET.z);
    this.sun.target.position.set(x, y, z);
    this.ground.position.set(
      Math.round(x / GROUND_SNAP) * GROUND_SNAP,
      FALLBACK_GROUND_Y,
      Math.round(z / GROUND_SNAP) * GROUND_SNAP,
    );

    const t = this.target;
    t.sky.setRGB(0, 0, 0);
    t.fog.setRGB(0, 0, 0);
    t.ground.setRGB(0, 0, 0);
    t.hills.setRGB(0, 0, 0);
    let hillHeight = 0;
    for (const id of BIOMES) {
      const weight = w[id];
      if (weight === 0) continue;
      const p = PALETTES[id];
      t.sky.r += p.sky.r * weight;
      t.sky.g += p.sky.g * weight;
      t.sky.b += p.sky.b * weight;
      t.fog.r += p.fog.r * weight;
      t.fog.g += p.fog.g * weight;
      t.fog.b += p.fog.b * weight;
      t.ground.r += p.ground.r * weight;
      t.ground.g += p.ground.g * weight;
      t.ground.b += p.ground.b * weight;
      t.hills.r += p.hills.r * weight;
      t.hills.g += p.hills.g * weight;
      t.hills.b += p.hills.b * weight;
      hillHeight += BIOME_DEFS[id].hills.height * weight;
    }
    const k = this.initialized ? 1 - Math.exp(-dt / COLOR_TAU) : 1;
    this.initialized = true;
    this.biomeSky.lerp(t.sky, k);
    this.biomeFog.lerp(t.fog, k);
    this.biomeGround.lerp(t.ground, k);
    this.hills.lerp(t.hills, k);
    // Heure du jour (GDD §6.4) : teinte du ciel, du brouillard, du sol lointain et des collines.
    const sky = cycle.sky(this.biomeSky);
    this.fog.color.copy(this.biomeFog).lerp(sky.tint, sky.tintAmount);
    // Météo (addendum 0.3 §4) : le ciel couvert par-dessus le biome et l'heure.
    applyOvercast(sky, this.fog.color, this.cover);
    this.sky.copy(sky.sky);
    this.ground.material.color.copy(this.biomeGround).lerp(sky.tint, sky.tintAmount * 0.6);
    this.tintedHills.copy(this.hills).lerp(sky.tint, sky.tintAmount * 0.7);
    this.sun.color.copy(sky.sunColor);
    this.sun.intensity = sky.sunIntensity;
    this.hemi.color.copy(sky.hemiSky);
    this.hemi.groundColor.copy(sky.hemiGround);
    this.hemi.intensity = sky.hemiIntensity;
    this.hillHeight += (hillHeight - this.hillHeight) * k;
    this.peaks += (w.mountain - this.peaks) * k;
    this.horizon.update(cameraX, cameraZ, this.tintedHills, this.hillHeight, this.peaks);
  }

  /** Qualité adaptative : ombre du soleil (les matériaux se recompilent d'eux-mêmes). */
  setShadows(on: boolean): void {
    this.sun.castShadow = on;
  }

  dispose(): void {
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.horizon.dispose();
    this.scene.remove(this.ground, this.sun, this.sun.target, this.horizon.group);
  }
}
