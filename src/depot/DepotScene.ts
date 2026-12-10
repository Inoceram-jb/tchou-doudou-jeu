import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { FloatingOrigin } from '../core/FloatingOrigin';
import { createHangar, createShelfPlank, createTurntable } from '../models/depot';
import { PALETTE } from '../models/palette';
import type { RollingStock } from '../models/RollingStock';
import { lineSegment } from '../track/segments';
import { createTrackGeometry, fillTrackGeometry } from '../track/trackMesh';
import { TrackPath } from '../track/TrackPath';
import { LOCO_IDS, WAGON_KINDS, type TrainConfig } from '../train/catalog';
import { Consist, newVehiclePose, type VehiclePose } from '../train/Consist';
import { TrainView } from '../train/TrainView';
import type { DepotTouch, ShelfItem } from './DepotLogic';
import { pickZone, screenZone, type ScreenZone } from './depotPick';
import type { HatId } from '../save/schema';
import {
  DEPOT,
  depotCamera,
  shelfSlotX,
  spokePose,
  tableAngleFor,
  type DepotCamera,
  type ShelfReserve,
} from './depotLayout';

/** Écart entre véhicules attelés (identique au monde). */
const COUPLING_GAP = 0.6;
/** Voie droite de composition : de loin à gauche jusqu'après la porte. */
const SIDING_START_X = -90;
const SIDING_LENGTH = 140;
const TABLE_TURN_SECONDS = 0.55;
/** Manette, clavier : le coin droit (16 %) au rappel des boutons. */
const CLASSIC_RESERVE: ShelfReserve = { left: 0, right: 0.16, maxScale: 1 };
const CAMERA_TAU = 0.45;
const ATTACH_SECONDS = 0.45;
const ATTACH_FROM = 3.5;
const WIGGLE_SECONDS = 0.7;
export const EXIT_SECONDS = 1.6;
/**
 * Zones touchables au doigt (addendum 0.8 C) : plus grandes que les dessins. Loco de la plaque :
 * un carré de sa longueur ; véhicule du train : sa longueur sur 2,6 m de haut ; case de l'étagère :
 * sa largeur, du plateau jusqu'au-dessus du wagon soulevé (repère de l'étagère).
 */
const LOCO_PICK_Y = 1.4;
const TRAIN_PICK_Y = 1.1;
const TRAIN_PICK_HALF_H = 1.3;
const SHELF_PICK_Y = 0.3;
const SHELF_PICK_HALF_H = 0.55;
const pickAt = new Vector3();

export type DepotSceneStep = 'loco' | 'wagons';

const easeInOut = (t: number): number => t * t * (3 - 2 * t);

/**
 * Le dépôt en 3D (GDD §8.3) : hangar, plaque tournante avec les 5 locos en étoile, voie de
 * composition, étagère des wagons (attachée à la caméra, toujours en bas de l'image).
 * Vue seulement : la logique est dans `DepotLogic`, l'orchestration dans `DepotController`.
 */
export class DepotScene {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  private readonly origin = new FloatingOrigin();
  private readonly geometries: BufferGeometry[] = [];
  private readonly table = new Group();
  private readonly spokes = new Group();
  private readonly straight: Mesh;
  private readonly locoViews: TrainView[];
  /** Locos surprises pas encore débloquées : leur rayon reste vide. */
  private hiddenLocos: ReadonlySet<number> = new Set();
  private hat: HatId = 'none';
  private readonly locoPoses: VehiclePose[][];
  private readonly path = new TrackPath();
  private readonly shelf = new Group();
  private shelfView: TrainView | null = null;
  private shelfPoses: VehiclePose[] = [];
  private trainView: TrainView | null = null;
  private trainPoses: VehiclePose[] = [];
  private consist: Consist | null = null;
  private step: DepotSceneStep = 'loco';
  private tableFrom = tableAngleFor(0);
  private tableTo = tableAngleFor(0);
  private tableT = 1;
  private onTableArrive: (() => void) | null = null;
  private attachT = 1;
  private onAttachArrive: (() => void) | null = null;
  private wiggleT = WIGGLE_SECONDS;
  private exitT = -1;
  private time = 0;
  private selectedSlot = 0;
  private reserve: ShelfReserve = CLASSIC_RESERVE;
  private readonly camGoal: { position: Vector3; target: Vector3 } = {
    position: new Vector3(),
    target: new Vector3(),
  };
  private readonly camTarget = new Vector3();

  constructor(
    private readonly stock: RollingStock,
    private readonly wheelGeometry: BufferGeometry,
    private readonly material: Material,
    /** Ballons des wagons de jouets (`dressedWood`). */
    private readonly dressed: Material,
    aspect: number,
  ) {
    this.scene.name = 'depot';
    this.scene.background = new Color(PALETTE.cream);
    this.camera = new PerspectiveCamera(DEPOT.fov, aspect, 0.1, 300);
    this.scene.add(this.camera);

    const sky = new HemisphereLight('#FFF4DC', '#B98A5C', 2.1);
    const sun = new DirectionalLight('#FFE7C2', 2.2);
    sun.position.set(-12, 30, 18);
    sun.target.position.set(-6, 0, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const cam = sun.shadow.camera;
    cam.left = -45;
    cam.right = 45;
    cam.top = 30;
    cam.bottom = -30;
    cam.far = 90;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sky, sun, sun.target);

    const hangar = this.mesh(createHangar());
    hangar.receiveShadow = true;
    this.table.position.set(DEPOT.table.x, 0, DEPOT.table.z);
    const plate = this.mesh(createTurntable());
    plate.receiveShadow = true;
    this.table.add(plate, this.spokes);
    // Rails des 5 rayons (repère de la plaque, plaque à l'angle 0).
    for (let i = 0; i < LOCO_IDS.length; i++) {
      const heading = (i * 2 * Math.PI) / LOCO_IDS.length;
      const start = { x: Math.cos(heading) * 1.1, z: -Math.sin(heading) * 1.1, heading };
      this.spokes.add(this.trackMesh(start, DEPOT.table.radius - 1.4));
    }
    // Voie droite : composition du train et sortie par la porte.
    this.path.append(
      lineSegment({ x: SIDING_START_X, z: DEPOT.trainZ, heading: 0 }, SIDING_LENGTH),
    );
    this.straight = this.trackMesh(
      { x: SIDING_START_X, z: DEPOT.trainZ, heading: 0 },
      SIDING_LENGTH,
    );
    this.straight.visible = false;
    this.scene.add(hangar, this.table, this.straight);

    // Les 5 locos en étoile, chacune sa vue (corps + roues), posées sur leur rayon.
    this.locoViews = LOCO_IDS.map((id) => {
      const view = new TrainView([stock.loco(id)], [], wheelGeometry, material, this.origin);
      this.scene.add(view.group);
      return view;
    });
    this.locoPoses = LOCO_IDS.map(() => [newVehiclePose()]);

    const plank = this.mesh(createShelfPlank());
    plank.castShadow = false;
    this.shelf.add(plank);
    this.shelf.position.set(0, DEPOT.shelf.drop, -DEPOT.shelf.distance);
    this.shelf.rotation.x = DEPOT.shelf.tilt;
    this.shelf.visible = false;
    this.camera.add(this.shelf);
  }

  /** Ouvre le dépôt sur l'étape loco, loco `index` face à la caméra, caméra en place. */
  open(index: number, hidden: readonly number[] = []): void {
    this.hiddenLocos = new Set(hidden);
    this.step = 'loco';
    this.exitT = -1;
    this.tableFrom = this.tableTo = tableAngleFor(index);
    this.tableT = 1;
    this.onTableArrive = null;
    this.setTrain(null);
    this.applyStep();
    this.placeCamera(true);
  }

  /** Étape loco : la plaque tourne jusqu'à la loco `index` ; `onArrive` quand elle y est. */
  showLoco(index: number, onArrive: () => void): void {
    const from = this.currentTableAngle();
    let to = tableAngleFor(index);
    // Le plus court chemin (sens de la flèche).
    while (to - from > Math.PI) to -= 2 * Math.PI;
    while (to - from < -Math.PI) to += 2 * Math.PI;
    this.tableFrom = from;
    this.tableTo = to;
    this.tableT = 0;
    this.onTableArrive = onArrive;
  }

  /** Étape wagons : le train (`config`) sur la voie droite. */
  showTrainStep(config: TrainConfig): void {
    this.step = 'wagons';
    this.setTrain(config);
    this.applyStep();
  }

  /** Retour à l'étape loco (B sans wagon). */
  showLocoStep(index: number): void {
    this.step = 'loco';
    this.setTrain(null);
    this.tableFrom = this.tableTo = tableAngleFor(index);
    this.tableT = 1;
    this.applyStep();
  }

  /** Chapeau du conducteur (surprise) : sur toutes les locos de la plaque et sur le train. */
  setHat(hat: HatId): void {
    this.hat = hat;
    for (const v of this.locoViews) v.setHat(hat);
    this.trainView?.setHat(hat);
  }

  /** Le train change ; s'il s'allonge, le dernier wagon arrive en glissant (`onArrive` = « clac »). */
  updateTrain(config: TrainConfig, onArrive?: () => void): void {
    const grew = (this.consist?.vehicles.length ?? 0) < config.wagons.length + 1;
    this.setTrain(config);
    if (grew && onArrive) {
      this.attachT = 0;
      this.onAttachArrive = onArrive;
    }
  }

  /** « Le train est plein » : il gigote un peu. */
  wiggle(): void {
    this.wiggleT = 0;
  }

  /** Étagère : wagon sélectionné, couleur de chaque case, lettre du wagon-lettres. */
  setShelf(selected: number, items: readonly ShelfItem[], letter: string | null): void {
    this.selectedSlot = selected;
    this.shelfView?.dispose();
    if (this.shelfView) this.shelf.remove(this.shelfView.group);
    const models = items.map(({ kind, color }) => this.stock.wagon(kind, color));
    const letters = items.map(({ kind }) => (kind === 'letters' && letter ? letter : undefined));
    this.shelfView = new TrainView(
      models,
      letters,
      this.wheelGeometry,
      this.material,
      this.origin,
      this.dressed,
    );
    this.shelfView.group.scale.setScalar(DEPOT.shelf.scale);
    // L'étagère suit la caméra : pas d'ombres projetées sur le plancher.
    this.shelfView.group.traverse((o) => (o.castShadow = false));
    this.shelf.add(this.shelfView.group);
    this.shelfPoses = models.map(newVehiclePose);
  }

  /** Ce qu'il y a sous le doigt (−1 à 1) : une loco de la plaque, une case de l'étagère, un véhicule. */
  pick(click: { readonly x: number; readonly y: number }): DepotTouch | null {
    return pickZone(click.x, click.y, this.zones());
  }

  /** Centre à l'écran (−1 à 1) d'une loco, d'une case ou d'un véhicule ; `null` : pas visible. */
  pointOf(target: DepotTouch): { readonly x: number; readonly y: number } | null {
    const key = JSON.stringify(target);
    const zone = this.zones().find((z) => JSON.stringify(z.touch) === key);
    return zone ? { x: zone.x, y: zone.y } : null;
  }

  /** Zones touchables de l'étape : les locos de la plaque, ou l'étagère et le train. */
  private zones(): ScreenZone<DepotTouch>[] {
    this.camera.updateMatrixWorld();
    const zones: ScreenZone<DepotTouch>[] = [];
    const add = (zone: ScreenZone<DepotTouch> | null) => zone && zones.push(zone);
    if (this.step === 'loco') {
      LOCO_IDS.forEach((loco, i) => {
        const pose = this.locoPoses[i]?.[0];
        if (!pose || this.hiddenLocos.has(i)) return;
        const half = this.stock.loco(loco).length / 2;
        pickAt.set(pose.x, LOCO_PICK_Y, pose.z);
        add(screenZone(this.camera, pickAt, half, half, { type: 'loco', loco }));
      });
      return zones;
    }
    const n = this.shelf.visible ? this.shelfPoses.length : 0;
    const scale = this.shelf.scale.x;
    for (let slot = 0; slot < n; slot++) {
      pickAt.set(shelfSlotX(slot, n), SHELF_PICK_Y, 0);
      this.shelf.localToWorld(pickAt);
      const halfWidth = (DEPOT.shelf.spacing / 2) * scale;
      const halfHeight = SHELF_PICK_HALF_H * scale;
      add(screenZone(this.camera, pickAt, halfWidth, halfHeight, { type: 'shelf', slot }));
    }
    this.trainPoses.forEach((pose, vehicle) => {
      const half = (this.consist?.vehicles[vehicle]?.length ?? 0) / 2;
      pickAt.set(pose.x, TRAIN_PICK_Y, pose.z);
      add(screenZone(this.camera, pickAt, half, TRAIN_PICK_HALF_H, { type: 'train', vehicle }));
    });
    return zones;
  }

  /** Sortie : le train roule vers la porte. */
  startExit(): void {
    this.exitT = 0;
  }

  get exiting(): boolean {
    return this.exitT >= 0;
  }

  /** La sortie est jouée jusqu'au bout. */
  get exitDone(): boolean {
    return this.exitT >= EXIT_SECONDS;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.layoutShelf();
  }

  /**
   * Parts de la largeur de l'écran laissées libres à gauche et à droite de l'étagère, et sa
   * taille au plus. Au doigt (addendum 0.8 C) : les boutons du coin, jusqu'à ×1,2 ; `null` : le
   * coin droit au rappel des boutons (manette, clavier).
   */
  setShelfReserve(reserve: ShelfReserve | null): void {
    const r = reserve ?? CLASSIC_RESERVE;
    const old = this.reserve;
    if (r.left === old.left && r.right === old.right && r.maxScale === old.maxScale) return;
    this.reserve = r;
    this.layoutShelf();
  }

  /** L'étagère tient dans la largeur laissée libre. */
  private layoutShelf(): void {
    const aspect = Math.max(this.camera.aspect, 0.5);
    const visible = 2 * DEPOT.shelf.distance * Math.tan((DEPOT.fov * Math.PI) / 360) * aspect;
    // Place prévue pour toute l'étagère, surprise comprise (pas de saut de taille au déblocage).
    const needed = DEPOT.shelf.spacing * WAGON_KINDS.length + 0.6;
    const { left, right, maxScale } = this.reserve;
    this.shelf.scale.setScalar(Math.min(maxScale, (visible * (1 - left - right)) / needed));
    this.shelf.position.x = (visible * (left - right)) / 2;
  }

  update(dt: number): void {
    this.time += dt;
    // Plaque tournante.
    if (this.tableT < 1) {
      this.tableT = Math.min(1, this.tableT + dt / TABLE_TURN_SECONDS);
      if (this.tableT >= 1) {
        const arrive = this.onTableArrive;
        this.onTableArrive = null;
        arrive?.();
      }
    }
    const angle = this.currentTableAngle();
    this.spokes.rotation.y = angle;
    if (this.step === 'loco') {
      LOCO_IDS.forEach((_, i) => {
        const p = spokePose(i, angle);
        const pose = this.locoPoses[i]?.[0] as VehiclePose;
        pose.x = p.x;
        pose.z = p.z;
        pose.heading = p.heading;
        this.locoViews[i]?.update(this.locoPoses[i] as VehiclePose[], 0);
      });
    }
    this.updateTrainPoses(dt);
    this.updateShelf();
    this.placeCamera(false, dt);
  }

  dispose(): void {
    for (const v of this.locoViews) v.dispose();
    this.trainView?.dispose();
    this.shelfView?.dispose();
    for (const g of this.geometries) g.dispose();
    this.scene.clear();
  }

  private currentTableAngle(): number {
    return this.tableFrom + (this.tableTo - this.tableFrom) * easeInOut(this.tableT);
  }

  private applyStep(): void {
    const loco = this.step === 'loco';
    this.locoViews.forEach((v, i) => (v.group.visible = loco && !this.hiddenLocos.has(i)));
    this.spokes.visible = loco;
    this.straight.visible = !loco;
    this.shelf.visible = !loco;
  }

  private setTrain(config: TrainConfig | null): void {
    if (this.trainView) {
      this.scene.remove(this.trainView.group);
      this.trainView.dispose();
      this.trainView = null;
    }
    this.consist = null;
    if (!config) return;
    const models = this.stock.models(config);
    this.consist = new Consist(models, COUPLING_GAP);
    this.trainPoses = models.map(newVehiclePose);
    this.trainView = new TrainView(
      models,
      [undefined, ...config.wagons.map((w) => w.letter)],
      this.wheelGeometry,
      this.material,
      this.origin,
      this.dressed,
    );
    this.trainView.setHat(this.hat);
    this.scene.add(this.trainView.group);
  }

  private updateTrainPoses(dt: number): void {
    if (!this.trainView || !this.consist) return;
    let front = DEPOT.trainFrontX - SIDING_START_X;
    let wheelTravel = 0;
    if (this.exitT >= 0) {
      this.exitT += dt;
      // Démarre en douceur et accélère vers la porte : s = 2t + 5t², v = 2 + 10t.
      const t = this.exitT;
      front += 2 * t + 5 * t * t;
      wheelTravel = (2 + 10 * t) * dt;
    }
    this.consist.computePoses(this.path, front, this.trainPoses);
    if (this.attachT < 1) {
      this.attachT = Math.min(1, this.attachT + dt / ATTACH_SECONDS);
      const last = this.trainPoses.at(-1) as VehiclePose;
      last.x -= ATTACH_FROM * (1 - easeInOut(this.attachT));
      if (this.attachT >= 1) {
        const arrive = this.onAttachArrive;
        this.onAttachArrive = null;
        arrive?.();
      }
    }
    if (this.wiggleT < WIGGLE_SECONDS) {
      this.wiggleT += dt;
      const t = this.wiggleT;
      const shake = 0.12 * Math.sin(t * 38) * Math.exp(-4 * t);
      this.trainPoses.forEach((p, i) => (p.x += i % 2 === 0 ? shake : -shake));
    }
    this.trainView.update(this.trainPoses, wheelTravel);
  }

  private updateShelf(): void {
    if (!this.shelfView || !this.shelf.visible) return;
    this.shelfPoses.forEach((p, i) => {
      const selected = i === this.selectedSlot;
      p.x = shelfSlotX(i, this.shelfPoses.length) / DEPOT.shelf.scale;
      p.z = 0;
      p.heading = 0;
      p.y = selected ? (DEPOT.shelf.lift + 0.06 * Math.sin(this.time * 5)) / DEPOT.shelf.scale : 0;
    });
    this.shelfView.update(this.shelfPoses, 0);
  }

  private placeCamera(snap: boolean, dt = 0): void {
    const length = this.consist?.totalLength ?? 0;
    const goal: DepotCamera = depotCamera(this.step, length);
    this.camGoal.position.set(goal.position.x, goal.position.y, goal.position.z);
    this.camGoal.target.set(goal.target.x, goal.target.y, goal.target.z);
    if (snap) {
      this.camera.position.copy(this.camGoal.position);
      this.camTarget.copy(this.camGoal.target);
    } else {
      const k = 1 - Math.exp(-dt / CAMERA_TAU);
      this.camera.position.lerp(this.camGoal.position, k);
      this.camTarget.lerp(this.camGoal.target, k);
    }
    this.camera.lookAt(this.camTarget);
  }

  private mesh(geometry: BufferGeometry): Mesh {
    this.geometries.push(geometry);
    const m = new Mesh(geometry, this.material);
    m.castShadow = true;
    return m;
  }

  private trackMesh(start: { x: number; z: number; heading: number }, length: number): Mesh {
    const seg = lineSegment(start, length);
    const g = createTrackGeometry(2);
    fillTrackGeometry(g, [seg], 0, 0, 0);
    const m = this.mesh(g);
    m.castShadow = false;
    m.receiveShadow = true;
    return m;
  }
}
