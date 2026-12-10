import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Vector3,
  type Camera,
  type Object3D,
  type Texture,
} from 'three';
import { boingScale } from '../copilot/touchFx';
import { createRng } from '../core/Rng';
import { cloudLayout } from './clouds';
import { CloudView } from './CloudView';
import type { SkyState } from './DayNightCycle';
import { moonFaceTexture, sunFaceTexture, sunglassesTexture, sunGlowTexture } from './skyFaces';
import { SunShades } from './sunShades';
import { SkyReactions, type SkyBody } from './skyReactions';

/** Distance du ciel (dans `camera.far`, derrière les collines lointaines). */
const SKY_RADIUS = 300;
/**
 * Distance de la Lune et du Soleil : devant les collines (285 m) et les pics (300 m). Posés à
 * 285 m, leur plan traversait l'anneau des collines et une montagne les coupait (retour de test).
 */
export const SKY_BODY_DISTANCE = 270;
/** Tailles vues à `SKY_BODY_DISTANCE` (42 m et 40 m à 285 m : même taille à l'écran). */
const MOON_SIZE = 39.8;
const SUN_SIZE = 37.9;
const STAR_COUNT = 420;
/**
 * Direction de la lune (repère du monde) : devant, un peu à gauche, basse sur l'horizon (visible
 * depuis la caméra de poursuite). Le Père Noël passe devant (0.8.1) : à lire, jamais à modifier.
 */
export const MOON_DIR = new Vector3(0.93, 0.12, -0.34).normalize();
/**
 * Le soleil, de l'autre côté (addendum 0.2, V5) : devant, un peu à droite, à la hauteur de la
 * lune. Plus à droite, il sortait de l'écran et touchait le disque du minuteur.
 */
export const SUN_DIR = new Vector3(0.95, 0.12, 0.2).normalize();
/** Les rayons du soleil qui rit battent à ce rythme (s par image). */
const RAY_BEAT = 0.12;
/** Éclat du Soleil du désert : taille (× le Soleil), opacité, rotation (rad/s), respiration. */
const GLOW_SIZE = 2.6;
const GLOW_OPACITY = 0.75;
const GLOW_SPIN = 0.06;
const GLOW_BREATH = 0.05;
const Z_AXIS = new Vector3(0, 0, 1);
const spin = new Quaternion();
const up = new Vector3();

type Face = Mesh<PlaneGeometry, MeshBasicMaterial>;

function face(texture: Texture, size: number, dir: Vector3): Face {
  const mesh = new Mesh(
    new PlaneGeometry(size, size),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      fog: false,
      opacity: 0,
    }),
  );
  mesh.position.copy(dir).multiplyScalar(SKY_BODY_DISTANCE);
  mesh.renderOrder = -1;
  mesh.visible = false;
  return mesh;
}

/**
 * Ornements du ciel (GDD §6.4, addendum 0.2 V5) : la nuit, un croissant de lune souriant et des
 * étoiles ; le jour, un soleil souriant. Le groupe suit la caméra (le ciel est « à l'infini ») ;
 * opacités réglées par le cycle jour/nuit (le soleil est là quand la lune n'y est pas). Au clic
 * du copilote, la Lune fait un clin d'œil et le Soleil rit (`SkyReactions`).
 */
export class SkyView {
  readonly group = new Group();
  /** Ciel couvert (météo, 0 à 1) : le Soleil s'efface pendant l'averse, puis revient. */
  veil = 0;
  /** Éclat du Soleil (biomes mêlés, `BiomeDefinition.sunGlow`) : au désert, il rayonne. */
  glow = 0;
  /** Lunettes du Soleil (biomes mêlés, `BiomeDefinition.sunShades`) : en mer, il les met. */
  shadesWeight = 0;
  private readonly shades = new SunShades();
  /** Les lunettes, par-dessus le visage (un draw call, seulement quand il les porte). */
  private readonly shadesFace: Face;
  private readonly shadesTexture = sunglassesTexture();
  private readonly moon: Face;
  private readonly sun: Face;
  /** Halo et longs rayons derrière le Soleil (un draw call, seulement quand il brille). */
  private readonly sunGlow: Face;
  private readonly glowTexture = sunGlowTexture();
  private glowTime = 0;
  private readonly stars: Points<BufferGeometry, PointsMaterial>;
  private readonly clouds: CloudView;
  private readonly moonOpen = moonFaceTexture(false);
  private readonly moonWink = moonFaceTexture(true);
  private readonly sunSmile = sunFaceTexture(false, true);
  private readonly sunLaughLong = sunFaceTexture(true, true);
  private readonly sunLaughShort = sunFaceTexture(true, false);
  private readonly reactions = new SkyReactions();
  private readonly bodyList: readonly Object3D[];

  constructor() {
    this.group.name = 'sky';
    this.moon = face(this.moonOpen, MOON_SIZE, MOON_DIR);
    this.sun = face(this.sunSmile, SUN_SIZE, SUN_DIR);
    this.sunGlow = face(this.glowTexture, SUN_SIZE * GLOW_SIZE, SUN_DIR);
    this.sunGlow.material.blending = AdditiveBlending;
    // Sous le visage : dessiné avant lui (les deux ne s'écrivent pas dans la profondeur).
    this.sunGlow.renderOrder = -1.5;
    // Les lunettes, dessinées juste après le visage.
    this.shadesFace = face(this.shadesTexture, SUN_SIZE, SUN_DIR);
    this.shadesFace.renderOrder = -0.9;

    // Étoiles semées sur la moitié haute du ciel, toujours les mêmes (seed fixe).
    const rng = createRng(0x57a25);
    const positions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const azimuth = rng.range(0, Math.PI * 2);
      const height = rng.range(0.12, 1);
      const r = Math.sqrt(1 - height * height);
      positions[i * 3] = Math.cos(azimuth) * r * SKY_RADIUS;
      positions[i * 3 + 1] = height * SKY_RADIUS;
      positions[i * 3 + 2] = Math.sin(azimuth) * r * SKY_RADIUS;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    this.stars = new Points(
      geometry,
      new PointsMaterial({
        color: '#FFF6D8',
        size: 2.6,
        sizeAttenuation: false,
        transparent: true,
        depthWrite: false,
        fog: false,
        opacity: 0,
      }),
    );
    this.stars.renderOrder = -2;
    this.stars.frustumCulled = false;
    // Les nuages sont toujours les mêmes, comme les étoiles.
    this.clouds = new CloudView(cloudLayout(createRng(0xc10d), [SUN_DIR]));
    this.group.add(
      this.stars,
      this.moon,
      this.sunGlow,
      this.sun,
      this.shadesFace,
      this.clouds.group,
    );
    this.bodyList = [this.moon, this.sun];
  }

  /** Suit la caméra (coordonnées de rendu) ; opacités et teinte de l'heure ; `dt` : réactions. */
  update(camera: Camera, sky: Readonly<SkyState>, dt: number): void {
    const { stars, moon } = sky;
    this.group.position.copy(camera.position);
    this.stars.material.opacity = stars;
    this.stars.visible = stars > 0.01;
    // Les nuages du jour s'effacent à mesure que les étoiles s'allument (lentement) ; le Soleil
    // et la Lune, eux, échangent leur place en peu de temps (0.8.1).
    this.clouds.update(dt, 1 - stars, this.veil, sky.tint, sky.tintAmount);
    this.reactions.update(dt);
    this.show(this.moon, moon, camera);
    const sunShown = (1 - moon) * (1 - this.veil);
    this.show(this.sun, sunShown, camera);
    this.updateGlow(dt, this.glow * sunShown, camera);
    this.moon.material.map = this.reactions.winking ? this.moonWink : this.moonOpen;
    const laugh = this.reactions.laughing;
    this.sun.material.map =
      laugh === null
        ? this.sunSmile
        : Math.floor(laugh / RAY_BEAT) % 2 === 0
          ? this.sunLaughLong
          : this.sunLaughShort;
    // Il rebondit en riant (comme un décor touché), puis reprend sa taille.
    const s = boingScale(laugh ?? 0);
    this.sun.scale.set(1 - (s - 1) / 2, s, 1);
    this.updateShades(dt, sunShown, laugh !== null, camera);
  }

  /**
   * Les lunettes suivent le visage (taille, rebond) ; elles glissent du ciel sur ses yeux, ou
   * remontent sur son front quand il rit (`SunShades`).
   */
  private updateShades(dt: number, sunShown: number, laughing: boolean, camera: Camera): void {
    this.shades.update(dt, this.shadesWeight, laughing);
    const face = this.shadesFace;
    this.show(face, this.shades.opacity * sunShown, camera);
    if (!face.visible) return;
    face.scale.copy(this.sun.scale);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    face.position
      .copy(SUN_DIR)
      .multiplyScalar(SKY_BODY_DISTANCE)
      .addScaledVector(up, this.shades.lift * SUN_SIZE * this.sun.scale.y);
  }

  /** Direction (repère du monde) où l'on voit cet astre depuis la caméra. */
  direction(body: SkyBody, out: Vector3): Vector3 {
    return out.copy(body === 'moon' ? MOON_DIR : SUN_DIR);
  }

  /** Les astres que le copilote peut toucher (invisibles : ignorés par le lancer de rayon). */
  bodies(): readonly Object3D[] {
    return this.bodyList;
  }

  bodyOf(object: Object3D): SkyBody | null {
    if (object === this.moon) return 'moon';
    return object === this.sun ? 'sun' : null;
  }

  /** Le copilote a touché cet astre : vrai s'il réagit (10 s au moins entre deux réactions). */
  react(body: SkyBody): boolean {
    return this.reactions.react(body);
  }

  dispose(): void {
    for (const mesh of [this.moon, this.sun, this.sunGlow, this.shadesFace]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.glowTexture.dispose();
    this.shadesTexture.dispose();
    for (const t of [this.moonOpen, this.moonWink, this.sunSmile, this.sunLaughLong]) t.dispose();
    this.sunLaughShort.dispose();
    this.stars.geometry.dispose();
    this.stars.material.dispose();
    this.clouds.dispose();
  }

  /** L'éclat tourne lentement et respire, toujours face à la caméra. */
  private updateGlow(dt: number, strength: number, camera: Camera): void {
    this.show(this.sunGlow, strength * GLOW_OPACITY, camera);
    if (!this.sunGlow.visible) return;
    this.glowTime += dt;
    spin.setFromAxisAngle(Z_AXIS, this.glowTime * GLOW_SPIN);
    this.sunGlow.quaternion.multiply(spin);
    this.sunGlow.scale.setScalar(1 + GLOW_BREATH * Math.sin((this.glowTime * Math.PI * 2) / 3));
  }

  /** Un astre fait toujours face à la caméra. */
  private show(mesh: Face, opacity: number, camera: Camera): void {
    mesh.material.opacity = opacity;
    mesh.visible = opacity > 0.01;
    mesh.quaternion.copy(camera.quaternion);
  }
}
