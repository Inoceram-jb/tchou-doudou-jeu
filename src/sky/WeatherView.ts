import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  Vector3,
  type Camera,
  type Texture,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import {
  FALL_STYLES,
  PRECIP_COUNT,
  PrecipitationField,
  precipitationCount,
  type Drop,
} from './precipitation';
import type { Precipitation } from './weather';

/** Aspect de ce qui tombe : taille du point (m), opacité au plus fort. */
const LOOKS = {
  rain: { size: 0.85, opacity: 0.75 },
  snow: { size: 0.3, opacity: 0.95 },
  sprinkles: { size: 0.6, opacity: 1 },
} as const satisfies Record<Precipitation, { size: number; opacity: number }>;
/** La boîte de pluie est centrée ce nombre de mètres devant la caméra. */
const AHEAD = 13;
/** Rien ne tombe à moins de cette distance de la caméra (m) : ni dans la cabine, ni en gros plan. */
const NEAR = 4;
/** Sous un tunnel, les gouttes s'effacent en une demi-seconde (constante de temps, s). */
const SHELTER_TAU = 0.25;
const HIDDEN_Y = -9999;

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) draw(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Une goutte : un trait un peu penché, bleu clair (comme un enfant dessine la pluie ; un trait
 * blanc ne se voyait pas sur le sol pâle de la ville), plus net en bas (la tête de la goutte).
 */
export function rainTexture(): Texture {
  return canvasTexture(64, (g) => {
    const stroke = g.createLinearGradient(0, 4, 0, 60);
    stroke.addColorStop(0, 'rgba(140, 196, 245, 0)');
    stroke.addColorStop(0.55, 'rgba(150, 204, 248, 0.85)');
    stroke.addColorStop(1, 'rgba(214, 237, 255, 1)');
    g.strokeStyle = stroke;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(36, 5);
    g.lineTo(29, 58);
    g.stroke();
  });
}

/** Un flocon : une petite boule blanche et douce. */
export function snowTexture(): Texture {
  return canvasTexture(32, (g) => {
    const fill = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    fill.addColorStop(0, 'rgba(255, 255, 255, 1)');
    fill.addColorStop(0.6, 'rgba(255, 255, 255, 0.95)');
    fill.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 32, 32);
  });
}

/** Les vermicelles (Bonbons, addendum 0.4) : trois bâtonnets arrondis, vifs, penchés au hasard. */
export function sprinklesTexture(): Texture {
  return canvasTexture(64, (g) => {
    g.lineWidth = 8;
    g.lineCap = 'round';
    for (const [x, y, angle, color] of [
      [20, 18, 0.7, '#F2475E'],
      [45, 30, -0.8, '#FFD23F'],
      [22, 46, -0.2, '#43A8F0'],
    ] as const) {
      const dx = Math.cos(angle) * 9;
      const dy = Math.sin(angle) * 9;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(x - dx, y - dy);
      g.lineTo(x + dx, y + dy);
      g.stroke();
    }
  });
}

/**
 * Pluie, neige (addendum 0.3 §4) et vermicelles (0.4) : tout ce qui tombe en une seule série de
 * points (1 draw call), dans une boîte qui suit la caméra. Tampons fixes, aucune allocation par
 * image. D'une nature à l'autre : l'une s'efface, l'autre apparaît (jamais les deux).
 */
export class WeatherView {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly field: PrecipitationField;
  private readonly positions = new Float32Array(PRECIP_COUNT * 3);
  private readonly textures: Readonly<Record<Precipitation, Texture>> = {
    rain: rainTexture(),
    snow: snowTexture(),
    sprinkles: sprinklesTexture(),
  };
  private readonly drop: Drop = { x: 0, y: 0, z: 0 };
  private readonly ahead = new Vector3();
  private count = PRECIP_COUNT;
  private fallen = 0;
  private t = 0;
  /** 1 à ciel ouvert, 0 sous un tunnel. */
  private open = 1;

  constructor(rng: Rng) {
    this.field = new PrecipitationField(rng);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.points = new Points(
      geometry,
      new PointsMaterial({
        map: this.textures.rain,
        size: LOOKS.rain.size,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
        fog: false,
        opacity: 0,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    // Après les autres objets transparents (fumée, halos) : les gouttes passent devant.
    this.points.renderOrder = 4;
    this.points.name = 'weather';
  }

  /** Gouttes ou flocons dessinés en ce moment (debug, e2e). */
  get liveCount(): number {
    return this.points.visible ? this.count : 0;
  }

  /** Qualité adaptative : moins de particules quand le décor s'allège. */
  setDensity(density: number): void {
    this.count = precipitationCount(density);
    this.points.geometry.setDrawRange(0, this.count);
  }

  /**
   * `shown` : ce qu'on voit tomber (0 à 1, `Weather.shown`) ; `kind` : sa nature ; `sheltered` :
   * le train est sous un tunnel. La boîte suit la caméra (coordonnées de rendu, d'où `origin`).
   */
  update(
    dt: number,
    shown: number,
    kind: Precipitation,
    sheltered: boolean,
    camera: Camera,
    origin: FloatingOrigin,
  ): void {
    this.open += ((sheltered ? 0 : 1) - this.open) * (1 - Math.exp(-dt / SHELTER_TAU));
    const look = LOOKS[kind];
    const style = FALL_STYLES[kind];
    const opacity = look.opacity * shown * this.open;
    const material = this.points.material;
    this.points.visible = opacity > 0.01;
    if (!this.points.visible) return;
    material.opacity = opacity;
    material.size = look.size;
    material.map = this.textures[kind];
    this.t += dt;
    this.fallen += style.speed * dt;

    // La boîte est poussée devant la caméra : peu de gouttes perdues dans son dos.
    const cam = camera.position;
    const ahead = camera.getWorldDirection(this.ahead);
    const cx = cam.x + origin.x + ahead.x * AHEAD;
    const cz = cam.z + origin.z + ahead.z * AHEAD;
    const p = this.drop;
    const positions = this.positions;
    for (let i = 0; i < this.count; i++) {
      this.field.position(i, this.fallen, this.t, style, cx, cam.y, cz, p);
      const x = origin.toRenderX(p.x);
      const z = origin.toRenderZ(p.z);
      const dx = x - cam.x;
      const dy = p.y - cam.y;
      const dz = z - cam.z;
      const k = i * 3;
      positions[k] = x;
      positions[k + 1] = dx * dx + dy * dy + dz * dz < NEAR * NEAR ? HIDDEN_Y : p.y;
      positions[k + 2] = z;
    }
    (this.points.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    for (const texture of Object.values(this.textures)) texture.dispose();
  }
}
