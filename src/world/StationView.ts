import {
  Color,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { createAnimalGeometry } from '../models/animals';
import { BASE_COLORS, PALETTE } from '../models/palette';
import {
  createStationArm,
  createStationBuilding,
  createStationFlag,
  createStationMaster,
  createStationPlatform,
  MASTER_ARM,
  STATION_LAYOUT,
} from '../models/station';
import { newPose, type Segment } from '../track/segments';
import { badgeTexture, createNameTexture } from '../ui/emojiTexture';
import {
  CHEER,
  cheerJump,
  FLAG_SECONDS,
  flagPose,
  passengerX,
  STATION_PEOPLE,
  STATION_VIEW,
  type StationPlan,
} from './Station';

const L = STATION_LAYOUT;
const PASSENGER_SCALE = 1.2;
const WAIT_Z = STATION_PEOPLE.waitZ;
const EDGE_Z = STATION_PEOPLE.edgeZ;
/** Un passager marche jusqu'au bord du quai, puis saute dans le train. */
const BOARD_SECONDS = 0.55;
const HOP_SECONDS = 0.38;
const HOP_HEIGHT = 0.9;
const NUMBER_SECONDS = 1.9;
const NUMBER_SIZE = 1.6;
const WAVE_SECONDS = 3.5;
const SHIRTS = BASE_COLORS.map((c) => new Color(PALETTE[c]));

interface Passenger {
  readonly child: boolean;
  readonly color: Color;
  readonly x: number;
  /** Là où il monte : en face de lui, ou le bout du train le plus proche. */
  toX: number;
  /** 0 = attend ; > 0 = temps depuis le début de sa montée. */
  t: number;
  gone: boolean;
}

interface LiveStation {
  readonly seg: Segment;
  readonly plan: StationPlan;
  readonly group: Group;
  readonly x: number;
  readonly z: number;
  readonly passengers: Passenger[];
  readonly people: { adult: InstancedMesh; child: InstancedMesh };
  readonly numbers: { sprite: Sprite; t: number }[];
  readonly arm: Mesh;
  readonly flag: Mesh;
  readonly sign: Mesh;
  /** Texture du prénom (propre à la gare). */
  nameTexture: Texture | null;
  /** Prénom affiché au fronton (Gare de {prénom}). */
  shownName: string;
  waveT: number;
  flagT: number;
  /** Temps de joie qui reste (ballons du wagon de jouets), s. */
  cheerT: number;
  t: number;
}

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler(0, 0, 0, 'YZX');
const p = new Vector3();
const s = new Vector3();

/**
 * Vue des gares (GDD §5.8) : quai et marquise, bâtiment au fronton portant une grande lettre
 * (ou le prénom en entier, avec fanions), chef de gare et son drapeau, passagers qui attendent
 * puis montent un par un sous un chiffre géant, ou font coucou au passage du train.
 */
export class StationView {
  readonly group = new Group();
  private readonly live = new Map<Segment, LiveStation>();
  private readonly geometries: {
    platform: BufferGeometry;
    platformNamed: BufferGeometry;
    building: BufferGeometry;
    buildingNamed: BufferGeometry;
    master: BufferGeometry;
    arm: BufferGeometry;
    flag: BufferGeometry;
    adult: BufferGeometry;
    child: BufferGeometry;
    letter: PlaneGeometry;
    name: PlaneGeometry;
  };
  private readonly numberMaterials = new Map<number, SpriteMaterial>();
  private readonly letterMaterials = new Map<string, MeshBasicMaterial>();
  private readonly pose = newPose();

  constructor(
    private readonly material: Material,
    private readonly origin: FloatingOrigin,
    /** Passagers : la couleur d'instance ne teint que leurs vêtements (`dressOnly`). */
    private readonly dressed: Material = material,
  ) {
    this.group.name = 'stations';
    this.geometries = {
      platform: createStationPlatform(false),
      platformNamed: createStationPlatform(true),
      building: createStationBuilding(false, PALETTE.tomato),
      buildingNamed: createStationBuilding(true, PALETTE.sky),
      master: createStationMaster(),
      arm: createStationArm(),
      flag: createStationFlag(),
      adult: createAnimalGeometry('pedestrian'),
      child: createAnimalGeometry('child'),
      letter: new PlaneGeometry(L.letterPanel, L.letterPanel),
      name: new PlaneGeometry(L.namePanel[0], L.namePanel[1]),
    };
  }

  get count(): number {
    return this.live.size;
  }

  /** Nouvelle gare sur `seg`, au plan tiré ; `name` : le prénom (Gare de {prénom}). */
  add(seg: Segment, plan: StationPlan, name: string): void {
    if (this.live.has(seg)) return;
    const g = this.geometries;
    const group = new Group();
    const mesh = (geometry: BufferGeometry, shadow = true): Mesh => {
      const mm = new Mesh(geometry, this.material);
      mm.castShadow = shadow;
      mm.receiveShadow = true;
      group.add(mm);
      return mm;
    };
    mesh(plan.named ? g.platformNamed : g.platform, false);
    mesh(plan.named ? g.buildingNamed : g.building);
    const master = mesh(g.master);
    master.position.set(STATION_PEOPLE.masterX, L.platformTop, STATION_PEOPLE.masterZ);
    master.rotation.y = -Math.PI / 2;
    master.scale.setScalar(PASSENGER_SCALE);
    // Le bras part de l'épaule, le drapeau de la main : il les lève et l'agite (`flagPose`).
    const arm = new Mesh(g.arm, this.material);
    arm.castShadow = true;
    arm.position.set(...MASTER_ARM.shoulder);
    master.add(arm);
    const flag = new Mesh(g.flag, this.material);
    flag.castShadow = true;
    flag.position.set(0, -MASTER_ARM.length, 0);
    arm.add(flag);

    const nameTexture = plan.named ? createNameTexture(name, PALETTE.violet) : null;
    const signMaterial = nameTexture
      ? new MeshBasicMaterial({ map: nameTexture, transparent: true })
      : this.letterMaterial(plan.letter);
    const sign = new Mesh(plan.named ? g.name : g.letter, signMaterial);
    sign.position.set(0, L.platformTop + L.pedimentY, L.buildingFront + 0.24);
    group.add(sign);

    const people = {
      adult: this.people(g.adult, plan.passengers),
      child: this.people(g.child, plan.passengers),
    };
    group.add(people.adult, people.child);
    const passengers: Passenger[] = [];
    for (let i = 0; i < plan.passengers; i++) {
      const k = (seg.index * 7 + i * 3) % SHIRTS.length;
      const x = passengerX(i, plan.passengers);
      passengers.push({
        child: (seg.index + i) % 3 === 2,
        color: SHIRTS[k] as Color,
        x,
        toX: x,
        t: 0,
        gone: false,
      });
    }

    seg.sample(seg.length / 2, this.pose);
    const live: LiveStation = {
      seg,
      plan,
      group,
      x: this.pose.x,
      z: this.pose.z,
      passengers,
      people,
      numbers: [],
      arm,
      flag,
      sign,
      nameTexture,
      shownName: plan.named ? name : '',
      waveT: 0,
      flagT: 0,
      cheerT: 0,
      t: 0,
    };
    group.rotation.y = this.pose.heading + (plan.side > 0 ? 0 : Math.PI);
    this.place(live);
    this.live.set(seg, live);
    this.group.add(group);
    this.drawPeople(live);
  }

  remove(seg: Segment): void {
    const live = this.live.get(seg);
    if (!live) return;
    this.group.remove(live.group);
    for (const mesh of [live.people.adult, live.people.child]) mesh.dispose();
    if (live.nameTexture) {
      live.nameTexture.dispose();
      (live.sign.material as Material).dispose();
    }
    this.live.delete(seg);
  }

  /** Le prénom a changé (menu parent) : les frontons des Gares de {prénom} suivent. */
  rename(name: string): void {
    for (const live of this.live.values()) {
      if (!live.plan.named || live.shownName === name) continue;
      const texture = createNameTexture(name, PALETTE.violet);
      const material = live.sign.material as MeshBasicMaterial;
      material.map = texture;
      material.needsUpdate = true;
      live.nameTexture?.dispose();
      live.nameTexture = texture;
      live.shownName = name;
    }
  }

  /** Debug et e2e : lettre ou prénom au fronton de chaque gare vivante. */
  signs(): { letter: string; name: string }[] {
    return [...this.live.values()].map((l) => ({ letter: l.plan.letter, name: l.shownName }));
  }

  /** Vue de la gare (retour de recette) : œil et point visé, en coordonnées de rendu. */
  viewPose(seg: Segment, eye: Vector3, look: Vector3): boolean {
    const live = this.live.get(seg);
    if (!live) return false;
    live.group.updateWorldMatrix(true, false);
    live.group.localToWorld(eye.set(...STATION_VIEW.eye));
    live.group.localToWorld(look.set(...STATION_VIEW.look));
    return true;
  }

  /**
   * Le n-ième passager monte : il s'avance au bord du quai, en face du train, saute dedans ; son
   * chiffre s'affiche. `front` et `tail` : abscisses du train sur la voie.
   */
  board(seg: Segment, n: number, front: number, tail: number): void {
    const live = this.live.get(seg);
    const passenger = live?.passengers[n - 1];
    if (!live || !passenger) return;
    passenger.t = 1e-6;
    // Le train dans le repère de la gare (retourné si le quai est de l'autre côté).
    const center = seg.startS + seg.length / 2;
    const a = (front - center) * live.plan.side;
    const b = (tail - center) * live.plan.side;
    const inset = 0.6;
    passenger.toX = Math.min(Math.max(a, b) - inset, Math.max(Math.min(a, b) + inset, passenger.x));
    const sprite = new Sprite(this.numberMaterial(n));
    sprite.position.set(passenger.toX, L.platformTop + 3.3, WAIT_Z);
    sprite.scale.setScalar(0.01);
    sprite.renderOrder = 10;
    live.group.add(sprite);
    live.numbers.push({ sprite, t: 0 });
  }

  /** Passé sans s'arrêter : les passagers font coucou. */
  wave(seg: Segment): void {
    const live = this.live.get(seg);
    if (live) live.waveT = WAVE_SECONDS;
  }

  /** « En voiture ! » : le chef de gare lève et agite son drapeau. */
  allAboard(seg: Segment): void {
    const live = this.live.get(seg);
    if (live) live.flagT = FLAG_SECONDS;
  }

  /** Des ballons s'envolent du train : les passagers qui attendent encore sautent de joie. */
  cheer(seg: Segment): void {
    const live = this.live.get(seg);
    if (live) live.cheerT = CHEER.seconds;
  }

  update(dt: number): void {
    for (const live of this.live.values()) {
      live.t += dt;
      live.waveT = Math.max(0, live.waveT - dt);
      live.flagT = Math.max(0, live.flagT - dt);
      live.cheerT = Math.max(0, live.cheerT - dt);
      for (const passenger of live.passengers) {
        if (passenger.t > 0 && !passenger.gone) {
          passenger.t += dt;
          if (passenger.t > BOARD_SECONDS + HOP_SECONDS) passenger.gone = true;
        }
      }
      for (let i = live.numbers.length - 1; i >= 0; i--) {
        const n = live.numbers[i] as { sprite: Sprite; t: number };
        n.t += dt;
        const pop = Math.min(1, n.t / 0.25);
        const out = Math.max(0, (n.t - (NUMBER_SECONDS - 0.3)) / 0.3);
        const k = (1 + 0.25 * Math.sin(Math.PI * pop)) * pop * (1 - out);
        n.sprite.scale.setScalar(Math.max(0.01, NUMBER_SIZE * k));
        n.sprite.position.y = L.platformTop + 3.3 + 0.4 * Math.min(1, n.t / NUMBER_SECONDS);
        if (n.t >= NUMBER_SECONDS) {
          live.group.remove(n.sprite);
          live.numbers.splice(i, 1);
        }
      }
      const pose = flagPose(live.flagT > 0 ? FLAG_SECONDS - live.flagT : 0);
      live.arm.rotation.x = pose.arm;
      live.flag.rotation.x = pose.flag;
      this.drawPeople(live);
    }
  }

  onOriginShift(): void {
    for (const live of this.live.values()) this.place(live);
  }

  dispose(): void {
    for (const seg of [...this.live.keys()]) this.remove(seg);
    for (const geometry of Object.values(this.geometries)) geometry.dispose();
    for (const mat of this.numberMaterials.values()) mat.dispose();
    for (const mat of this.letterMaterials.values()) mat.dispose();
    this.numberMaterials.clear();
    this.letterMaterials.clear();
    this.group.clear();
  }

  private place(live: LiveStation): void {
    live.group.position.set(
      this.origin.toRenderX(live.x),
      live.seg.heightAt(live.seg.length / 2),
      this.origin.toRenderZ(live.z),
    );
  }

  private people(geometry: BufferGeometry, capacity: number): InstancedMesh {
    const mesh = new InstancedMesh(geometry, this.dressed, capacity);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }

  /**
   * Matrices des passagers : en attente (léger dandinement), qui marchent jusqu'au bord du quai
   * puis sautent dans le train (ils y disparaissent), ou qui font coucou.
   */
  private drawPeople(live: LiveStation): void {
    let adults = 0;
    let children = 0;
    live.passengers.forEach((passenger, i) => {
      if (passenger.gone) return;
      const mesh = passenger.child ? live.people.child : live.people.adult;
      const index = passenger.child ? children++ : adults++;
      const walk = Math.min(1, passenger.t / BOARD_SECONDS);
      const hop = Math.max(0, (passenger.t - BOARD_SECONDS) / HOP_SECONDS);
      const z =
        hop > 0 ? EDGE_Z + (STATION_PEOPLE.hopZ - EDGE_Z) * hop : WAIT_Z + (EDGE_Z - WAIT_Z) * walk;
      const bob = passenger.t > 0 && hop === 0 ? 0.08 * Math.abs(Math.sin(passenger.t * 18)) : 0;
      const jump = HOP_HEIGHT * Math.sin(Math.PI * Math.min(1, hop)) + 0.3 * hop;
      const joy = passenger.t === 0 ? cheerJump(live.cheerT, i) : 0;
      p.set(
        passenger.x + (passenger.toX - passenger.x) * walk,
        L.platformTop + bob + jump + joy,
        z,
      );
      const roll = live.waveT > 0 || joy > 0 ? 0.28 * Math.sin(live.t * 12 + i) : 0;
      e.set(roll, -Math.PI / 2, 0, 'YZX');
      q.setFromEuler(e);
      s.setScalar(PASSENGER_SCALE * (1 - 0.35 * hop));
      mesh.setMatrixAt(index, m.compose(p, q, s));
      mesh.setColorAt(index, passenger.color);
    });
    for (const [mesh, count] of [
      [live.people.adult, adults],
      [live.people.child, children],
    ] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private numberMaterial(n: number): SpriteMaterial {
    let mat = this.numberMaterials.get(n);
    if (!mat) {
      const color =
        PALETTE[BASE_COLORS[(n - 1) % BASE_COLORS.length] as (typeof BASE_COLORS)[number]];
      mat = new SpriteMaterial({ map: badgeTexture(String(n), color), depthTest: false });
      this.numberMaterials.set(n, mat);
    }
    return mat;
  }

  private letterMaterial(letter: string): MeshBasicMaterial {
    let mat = this.letterMaterials.get(letter);
    if (!mat) {
      mat = new MeshBasicMaterial({ map: badgeTexture(letter, PALETTE.sky), transparent: true });
      this.letterMaterials.set(letter, mat);
    }
    return mat;
  }
}
