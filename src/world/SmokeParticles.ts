import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type Texture,
} from 'three';
import type { Rng } from '../core/Rng';

const MAX_PARTICLES = 96;

const vertexShader = /* glsl */ `
  attribute vec3 iOffset;
  attribute vec2 iSizeAlpha;
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vAlpha = iSizeAlpha.y;
    vec4 mvPosition = modelViewMatrix * vec4(iOffset, 1.0);
    mvPosition.xy += position.xy * iSizeAlpha.x;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_fragment>
  void main() {
    float a = texture2D(map, vUv).a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(tint, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** Réglages d'un nuage de particules (fumée par défaut). */
export interface ParticleLook {
  /** Teinte des particules. */
  readonly tint?: string;
  /** Mélange additif (étincelles qui brillent) plutôt que transparent. */
  readonly additive?: boolean;
  /** Croissance de la taille sur la vie de la particule (négatif : elle rapetisse). */
  readonly grow?: number;
  readonly name?: string;
}

/**
 * Petits nuages de fumée (cheminée de la loco vapeur, jets de vapeur du sifflet) :
 * billboards instanciés, un seul draw call, aucune allocation en cours de jeu.
 * Positions en coordonnées de rendu (décalées lors d'un recentrage du floating origin).
 * Le même système sert aux étoiles scintillantes de la loco Étoile (`ParticleLook`).
 */
export class SmokeParticles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly offsets: InstancedBufferAttribute;
  private readonly sizeAlpha: InstancedBufferAttribute;
  private readonly px = new Float32Array(MAX_PARTICLES);
  private readonly py = new Float32Array(MAX_PARTICLES);
  private readonly pz = new Float32Array(MAX_PARTICLES);
  private readonly vx = new Float32Array(MAX_PARTICLES);
  private readonly vy = new Float32Array(MAX_PARTICLES);
  private readonly vz = new Float32Array(MAX_PARTICLES);
  private readonly age = new Float32Array(MAX_PARTICLES);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly size0 = new Float32Array(MAX_PARTICLES);
  private count = 0;
  private readonly channels: Float32Array[];
  private readonly grow: number;

  constructor(
    private readonly rng: Rng,
    look: ParticleLook = {},
  ) {
    this.grow = look.grow ?? 2.2;
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('uv', quad.getAttribute('uv'));
    this.offsets = new InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
    this.sizeAlpha = new InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 2), 2);
    this.offsets.setUsage(DynamicDrawUsage);
    this.sizeAlpha.setUsage(DynamicDrawUsage);
    geometry.setAttribute('iOffset', this.offsets);
    geometry.setAttribute('iSizeAlpha', this.sizeAlpha);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        { map: { value: null }, tint: { value: new Color(look.tint ?? '#ffffff') } },
      ]),
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      fog: true,
      ...(look.additive ? { blending: AdditiveBlending } : {}),
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.name = look.name ?? 'smoke';
    this.channels = [
      this.px,
      this.py,
      this.pz,
      this.vx,
      this.vy,
      this.vz,
      this.age,
      this.life,
      this.size0,
    ];
  }

  /** Sprite de fumée (chargé de façon asynchrone ; rien n'est émis avant). */
  setMap(map: Texture): void {
    this.mesh.material.uniforms.map!.value = map;
  }

  get liveCount(): number {
    return this.count;
  }

  /** Émet une bouffée (position de rendu, vitesse initiale, taille de départ, durée de vie). */
  puff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
  ): void {
    if (this.count >= MAX_PARTICLES) return;
    const i = this.count++;
    const j = this.rng.range(-0.25, 0.25);
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx + j;
    this.vy[i] = vy;
    this.vz[i] = vz - j;
    this.age[i] = 0;
    this.life[i] = life;
    this.size0[i] = size;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      const age = (this.age[i] as number) + dt;
      if (age >= (this.life[i] as number)) {
        this.removeAt(i);
        continue;
      }
      this.age[i] = age;
      const drag = Math.exp(-dt * 1.4);
      this.vx[i] = (this.vx[i] as number) * drag;
      this.vz[i] = (this.vz[i] as number) * drag;
      this.px[i] = (this.px[i] as number) + (this.vx[i] as number) * dt;
      this.py[i] = (this.py[i] as number) + (this.vy[i] as number) * dt;
      this.pz[i] = (this.pz[i] as number) + (this.vz[i] as number) * dt;
      const t = age / (this.life[i] as number);
      const alpha = Math.min(1, t * 8) * (1 - t) * 0.85;
      this.offsets.setXYZ(i, this.px[i] as number, this.py[i] as number, this.pz[i] as number);
      this.sizeAlpha.setXY(i, (this.size0[i] as number) * Math.max(0.05, 1 + t * this.grow), alpha);
      i++;
    }
    this.mesh.geometry.instanceCount = this.count;
    this.offsets.needsUpdate = true;
    this.sizeAlpha.needsUpdate = true;
  }

  /** Recentrage du floating origin : les particules suivent le monde. */
  shift(dx: number, dz: number): void {
    for (let i = 0; i < this.count; i++) {
      this.px[i] = (this.px[i] as number) - dx;
      this.pz[i] = (this.pz[i] as number) - dz;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private removeAt(i: number): void {
    const last = --this.count;
    for (const arr of this.channels) arr[i] = arr[last] as number;
  }
}
