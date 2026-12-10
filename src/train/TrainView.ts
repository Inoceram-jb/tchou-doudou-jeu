import {
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { PALETTE } from '../models/palette';
import { WHEEL_RADIUS, WHEEL_Y, type VehicleModel } from '../models/vehicles';
import { TRACK_TOP_Y } from '../track/trackMesh';
import { letterTexture } from '../ui/emojiTexture';
import { rainbowStripeMaterial } from '../models/rainbowStripes';
import { driverGeometry } from '../models/hats';
import { sleepyEyesGeometry } from '../models/sleepyEyes';
import type { HatId } from '../save/schema';
import type { VehiclePose } from './Consist';
import { hopHeight, HOP } from '../copilot/touchFx';
import type { Object3D } from 'three';
import type { BalloonSlot } from '../models/vehicles';
import { TrainBalloons } from './TrainBalloons';

const AXLE = new Vector3(0, 0, 1);
const ONE = new Vector3(1, 1, 1);
const vehicleMatrix = new Matrix4();
const wheelLocal = new Matrix4();
const spin = new Matrix4();
const q = new Quaternion();
const p = new Vector3();
/** Le conducteur penche la tête vers la fenêtre (rad). */
const DRIVER_TILT = (20 * Math.PI) / 180;

/**
 * Rendu du convoi : une carrosserie par véhicule (1 draw call chacune), toutes les roues dans
 * un seul `InstancedMesh` qui tournent selon la distance parcourue, la lettre du wagon-lettres
 * sur ses panneaux, les ballons des wagons de jouets (`TrainBalloons`). Les géométries des
 * véhicules et de la roue appartiennent à l'appelant (cache `RollingStock`) : la vue ne libère
 * que ce qu'elle crée.
 */
export class TrainView {
  readonly group = new Group();
  private readonly bodies: Mesh[] = [];
  /** Temps depuis le dernier saut de chaque véhicule (copilote), ou −1. */
  private readonly hops: number[] = [];
  private readonly wheels: InstancedMesh;
  private readonly balloons: TrainBalloons;
  private readonly decalGeometry = new PlaneGeometry(1, 1);
  private readonly decalMaterials: MeshBasicMaterial[] = [];
  private wheelAngle = 0;
  private driver: Mesh | null = null;
  private eyelids: Mesh | null = null;
  private readonly bodyMaterial: Material;

  constructor(
    private readonly models: readonly VehicleModel[],
    letters: readonly (string | undefined)[],
    wheelGeometry: BufferGeometry,
    material: Material,
    private readonly origin: FloatingOrigin,
    /** Ballons des wagons de jouets : `dressedWood` (la couleur d'instance teint le ballon). */
    dressed: Material = material,
  ) {
    this.group.name = 'train';
    this.bodyMaterial = material;
    models.forEach((model, i) => {
      const body = new Mesh(model.geometry, material);
      body.castShadow = true;
      body.receiveShadow = true;
      const letter = letters[i];
      if (letter && model.letterPanels) {
        const decal = new MeshBasicMaterial({
          map: letterTexture(letter, PALETTE.ink),
          transparent: true,
          depthWrite: false,
        });
        this.decalMaterials.push(decal);
        for (const panel of model.letterPanels) {
          const plane = new Mesh(this.decalGeometry, decal);
          plane.position.set(panel.x, panel.y, panel.z);
          plane.rotation.y = panel.rotationY;
          plane.scale.setScalar(panel.size);
          body.add(plane);
        }
      }
      // Wagon arc-en-ciel : rayures animées (matériau partagé, pas libéré ici).
      for (const panel of model.stripePanels ?? []) {
        const plane = new Mesh(this.decalGeometry, rainbowStripeMaterial());
        plane.position.set(panel.x, panel.y, panel.z);
        plane.rotation.y = panel.rotationY;
        plane.scale.set(panel.width, panel.height, 1);
        body.add(plane);
      }
      this.bodies.push(body);
      this.hops.push(-1);
      this.group.add(body);
    });
    const wheelCount = models.reduce((n, m) => n + m.wheels.length, 0);
    this.wheels = new InstancedMesh(wheelGeometry, material, wheelCount);
    this.wheels.instanceMatrix.setUsage(DynamicDrawUsage);
    this.wheels.castShadow = true;
    this.wheels.frustumCulled = false;
    this.group.add(this.wheels);
    this.balloons = new TrainBalloons(models, dressed);
    if (this.balloons.mesh) this.group.add(this.balloons.mesh);
  }

  /** Longueur de la loco (le phare est sur son nez). */
  get locoLength(): number {
    return this.models[0]?.length ?? 4;
  }

  /** La loco a-t-elle une cheminée (vapeur, montagne) ? */
  get hasChimney(): boolean {
    return this.models[0]?.chimneyTop !== undefined;
  }

  /**
   * Véhicule (0 = la loco) dont fait partie cet objet (lancer de rayon ; `instanceId` : le
   * ballon touché d'un wagon de jouets), sinon −1.
   */
  vehicleOf(object: Object3D, instanceId?: number): number {
    if (object === this.balloons.mesh && instanceId !== undefined) {
      return this.balloons.vehicleOf(instanceId);
    }
    for (let o: Object3D | null = object; o; o = o.parent) {
      const i = this.bodies.indexOf(o as Mesh);
      if (i >= 0) return i;
    }
    return -1;
  }

  /**
   * Chapeau du conducteur (surprise) : le conducteur se penche à la fenêtre de la loco avec
   * son chapeau ; `none` : pas de conducteur.
   */
  setHat(hat: HatId): void {
    const body = this.bodies[0];
    if (this.driver) body?.remove(this.driver);
    this.driver = null;
    const at = this.models[0]?.driverAt;
    const geometry = driverGeometry(hat);
    if (!body || !at || !geometry) return;
    this.driver = new Mesh(geometry, this.bodyMaterial);
    this.driver.castShadow = true;
    this.driver.position.set(at[0], at[1] + 0.06, at[2]);
    // La tête (et son chapeau) penche vers la fenêtre, du côté du conducteur (addendum 0.2 V3).
    this.driver.rotation.x = Math.sign(at[2]) * DRIVER_TILT;
    // Grosse tête de jouet : lisible depuis la caméra de poursuite.
    this.driver.scale.setScalar(1.35);
    body.add(this.driver);
  }

  /** Fin de session : la loco ferme les yeux (ou les rouvre). */
  setSleeping(on: boolean): void {
    const body = this.bodies[0];
    if (this.eyelids) {
      body?.remove(this.eyelids);
      this.eyelids.geometry.dispose();
      this.eyelids = null;
    }
    const eyes = this.models[0]?.eyes;
    if (!on || !body || !eyes) return;
    this.eyelids = new Mesh(sleepyEyesGeometry(eyes), this.bodyMaterial);
    body.add(this.eyelids);
  }

  /** Le copilote a touché ce véhicule : il sautille (roues comprises). */
  hop(vehicle: number): void {
    if (vehicle >= 0 && vehicle < this.hops.length) this.hops[vehicle] = 0;
  }

  /**
   * Jusqu'à `count` ballons du wagon de jouets `vehicle` s'envolent : il ne les a plus, ils
   * regonflent quelques secondes après. Rend leurs places (repère du wagon), d'où partir.
   */
  popBalloons(vehicle: number, count: number): BalloonSlot[] {
    return this.balloons.pop(vehicle, count);
  }

  /** Place les véhicules (poses absolues) ; `travelled` = distance depuis la frame précédente. */
  update(poses: readonly VehiclePose[], travelled: number, dt = 0): void {
    this.wheelAngle = (this.wheelAngle + travelled / WHEEL_RADIUS) % (Math.PI * 2);
    let w = 0;
    for (let i = 0; i < this.models.length; i++) {
      const pose = poses[i] as VehiclePose;
      const body = this.bodies[i] as Mesh;
      let lift = 0;
      const hop = this.hops[i] as number;
      if (hop >= 0) {
        const t = hop + dt;
        this.hops[i] = t >= HOP.seconds ? -1 : t;
        lift = hopHeight(t);
      }
      body.position.set(
        this.origin.toRenderX(pose.x),
        TRACK_TOP_Y + pose.y + lift,
        this.origin.toRenderZ(pose.z),
      );
      // Lacet puis tangage autour de l'axe latéral du véhicule.
      body.rotation.set(0, pose.heading, pose.pitch, 'YZX');
      p.copy(body.position);
      q.copy(body.quaternion);
      vehicleMatrix.compose(p, q, ONE);
      spin.makeRotationAxis(AXLE, -this.wheelAngle);
      for (const slot of (this.models[i] as VehicleModel).wheels) {
        wheelLocal.makeTranslation(slot.x, WHEEL_Y, slot.z).multiply(spin);
        this.wheels.setMatrixAt(w++, wheelLocal.premultiply(vehicleMatrix));
      }
    }
    this.wheels.instanceMatrix.needsUpdate = true;
    this.balloons.update(this.bodies, dt);
  }

  /** Position de rendu du sommet de la cheminée de la loco (fumée). */
  chimneyTop(out: Vector3): Vector3 {
    const top = this.models[0]?.chimneyTop ?? [0, 2, 0];
    const loco = this.bodies[0];
    out.set(top[0], top[1], top[2]);
    if (loco) {
      loco.updateMatrix();
      out.applyMatrix4(loco.matrix);
    }
    return out;
  }

  /** Position de rendu d'un point du repère de la loco (ex. pointe du nez du train rapide). */
  locoPoint(x: number, y: number, z: number, out: Vector3): Vector3 {
    out.set(x, y, z);
    const loco = this.bodies[0];
    if (loco) {
      loco.updateMatrix();
      out.applyMatrix4(loco.matrix);
    }
    return out;
  }

  dispose(): void {
    this.eyelids?.geometry.dispose();
    this.wheels.dispose();
    this.balloons.dispose();
    this.decalGeometry.dispose();
    for (const m of this.decalMaterials) m.dispose();
    this.group.clear();
  }
}
