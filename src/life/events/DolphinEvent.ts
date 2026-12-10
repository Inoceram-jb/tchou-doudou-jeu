import {
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three';
import { boingScale } from '../../copilot/touchFx';
import { createRng } from '../../core/Rng';
import { createDolphin } from '../../models/seaLife';
import { newPose, type Pose2 } from '../../track/segments';
import { SEA_Y } from '../../world/sea';
import {
  DIVE_SECONDS,
  DolphinPod,
  FIN_TOP,
  JUMP_HEIGHT,
  JUMP_SECONDS,
  leapSeconds,
  POD_MAX,
  type Dolphin,
} from '../dolphins';
import type { StageKit } from './StageKit';

/**
 * Le banc et sa route, le long de la voie : à `lateral` m d'elle (l'eau profonde qui borde le
 * milieu des ponts), il attend dans le prochain pont de mer (`into` m après son début), en nageant
 * doucement (m/s) sans trop s'éloigner (`drift`), `wait` s au plus. Quand le train arrive à `lead`
 * m derrière lui, il file presque aussi vite que lui (`follow`) : il fait la course devant le
 * train, en sautant, et se laisse rattraper peu à peu. Il s'en va en plongeant quand le train l'a
 * laissé loin derrière, ou au bout de la course (`life` s). Au départ, il lui faut de l'eau
 * profonde dans les `scout` m de sa route, d'un côté ou de l'autre.
 */
const POD = {
  lateral: 7,
  into: 16,
  wait: 90,
  scout: 100,
  cruise: 1.5,
  drift: 4,
  lead: 30,
  follow: 0.95,
  behind: 40,
  life: 45,
  scale: 1.5,
} as const;
/** Il faut au moins ce fond pour que les dauphins y nagent et y sautent (m sous la surface). */
const DEEP = 1;
/** Un dauphin visible sur un fond moins profond est « échoué » (debug, e2e : jamais). */
const SHORE = 0.3;
/**
 * Saut par-dessus le pont : au moins à `margin` m devant le milieu de la loco (au sommet du saut,
 * ≈ 6 m devant son nez) ; le milieu du corps passe à `clear` m au-dessus de la voie ; il retombe
 * dans `landing` m d'eau au moins ; la traversée est abandonnée au bout de `timeout` s.
 */
const LEAP = { margin: 10, clear: 2.4, landing: 0.5, timeout: 6 } as const;
/** En partant, chacun finit son saut puis plonge : le banc a disparu bien avant (s). */
const LEAVE_SECONDS = 5;

const pose = newPose();
const m = new Matrix4();
const pos = new Vector3();
const rot = new Quaternion();
const euler = new Euler(0, 0, 0, 'YZX');
/** Échelle d'un dauphin, étirée par le boing du copilote. */
const boing = new Vector3();

/**
 * Dauphins (addendum 0.4, jalon D) : un banc qui nage le long de la voie, saute en vague sur l'eau
 * profonde et plonge ailleurs ; au sifflet, tout le banc saute ; une fois par pont, il saute
 * par-dessus, devant le train. Un seul `InstancedMesh` (un draw call, pendant l'événement
 * seulement). Logique du banc : `dolphins.ts`.
 */
export class DolphinEvent {
  private pod: DolphinPod | null = null;
  private readonly mesh: InstancedMesh;
  /** Route du banc : abscisse de départ, côté de la voie (1 : à droite), chemin parcouru (m). */
  private routeS = 0;
  private side: 1 | -1 = 1;
  private along = 0;
  /** Vitesse du banc (m/s), milieu de la loco. */
  private speed = 0;
  private centerS = 0;
  /** Le train l'a rejoint ; temps passé à l'attendre, puis à faire la course (s). */
  private joined = false;
  private age = 0;
  private cheered = false;
  /** Depuis combien de temps il s'en va (s), −1 tant qu'il reste. */
  private leftFor = -1;
  /** Le banc a traversé ce pont (raboutés compris) ; âge de la traversée, durée d'un saut (s). */
  private crossed = false;
  private crossAge = 0;
  private leapT = JUMP_SECONDS;
  /** Chaque dauphin : point de la voie à sa hauteur, cap, fond sous lui (+∞ hors de l'eau). */
  private readonly xs = new Float64Array(POD_MAX);
  private readonly zs = new Float64Array(POD_MAX);
  private readonly headings = new Float64Array(POD_MAX);
  private readonly floor = new Float64Array(POD_MAX);
  /** Depuis quand chaque dauphin fait boing (s), −1 sinon. */
  private readonly pokes = new Float64Array(POD_MAX).fill(-1);
  private readonly canLeap = (i: number): boolean => this.leapable(i);
  /** Pas où un dauphin visible nageait sur la terre ou un haut-fond (debug, e2e : 0 attendu). */
  aground = 0;

  constructor(private readonly kit: StageKit) {
    this.mesh = new InstancedMesh(createDolphin(), kit.material, POD_MAX);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    this.mesh.count = 0;
    this.mesh.name = 'events:dolphins';
    kit.group.add(this.mesh);
  }

  get active(): boolean {
    return this.pod !== null;
  }

  /** Dauphins du banc, et leurs sauts depuis son arrivée (debug, e2e). */
  get count(): number {
    return this.pod?.dolphins.length ?? 0;
  }

  get jumps(): number {
    return this.pod?.jumps ?? 0;
  }

  /** Sauts par-dessus le pont du banc actuel (debug, e2e). */
  get leaps(): number {
    return this.pod?.leaps ?? 0;
  }

  /**
   * Le banc arrive, caché, dans le prochain pont de mer du chemin, du côté `side` s'il y trouve de
   * l'eau profonde, sinon de l'autre ; faux sans pont, ou sans eau profonde d'aucun côté.
   */
  start(side: 1 | -1, seed: number): boolean {
    if (this.pod) return false;
    const bridge = this.kit.world.seaBridgeAhead();
    if (!bridge) return false;
    this.routeS = bridge.startS + Math.min(POD.into, bridge.length / 3);
    const chosen = this.waterSide(side);
    if (chosen === null) return false;
    this.side = chosen;
    this.along = 0;
    this.speed = 0;
    this.joined = false;
    this.age = 0;
    this.cheered = false;
    this.leftFor = -1;
    this.crossed = false;
    const pod = new DolphinPod(createRng(seed));
    this.pod = pod;
    this.pokes.fill(-1);
    this.mesh.count = pod.dolphins.length;
    this.mesh.visible = true;
    this.place(pod);
    this.draw(pod);
    return true;
  }

  /** Ce que le copilote peut toucher : le banc, s'il est là. */
  collect(out: Object3D[]): void {
    if (this.pod) out.push(this.mesh);
  }

  /** Le banc est-il cette pièce ? */
  owns(object: Object3D): boolean {
    return object === this.mesh;
  }

  /** Le copilote touche le dauphin `i` : il fait boing (0.4.1 B2). */
  poke(i: number): void {
    if (i >= 0 && i < POD_MAX) this.pokes[i] = 0;
  }

  /**
   * Coup de sifflet : tout le banc saute et pépie, s'il est en vue (le train l'a rejoint et l'un
   * d'eux nage sur l'eau profonde) ; sinon, rien (0.7 D1).
   */
  whistle(): boolean {
    if (!this.joined || !this.pod?.dolphins.some((d) => d.deep)) return false;
    if (!this.pod.whistle()) return false;
    this.kit.out.animal('dolphin');
    return true;
  }

  /** `centerS` : milieu de la loco sur le chemin. */
  update(dt: number, centerS: number): void {
    const pod = this.pod;
    if (!pod) return;
    this.centerS = centerS;
    for (let i = 0; i < POD_MAX; i++) if (this.pokes[i]! >= 0) this.pokes[i]! += dt;
    // Le train arrive : le banc file devant lui, presque aussi vite. L'âge repart de zéro.
    const train = centerS - this.routeS;
    const racing = train > this.along - POD.lead;
    if (racing && !this.joined) {
      this.joined = true;
      this.age = 0;
    }
    this.age += dt;
    this.speed = racing
      ? Math.max(POD.cruise, this.kit.speed * POD.follow)
      : this.along < POD.drift
        ? POD.cruise
        : 0;
    this.along += this.speed * dt;
    // Il s'en va au bout de la course, ou quand la loco quitte la mer (0.7 D1).
    const over =
      this.age > (this.joined ? POD.life : POD.wait) ||
      (this.joined && this.kit.world.biome() !== 'sea');
    if (this.leftFor < 0 && (over || train > this.along + POD.behind)) {
      this.leftFor = 0;
      pod.leave();
    }
    if (this.leftFor >= 0) {
      // Il s'en va quand tout le banc a plongé (au plus tard, au bout de quelques secondes).
      this.leftFor += dt;
      if (pod.hidden || this.leftFor > LEAVE_SECONDS) {
        this.end();
        return;
      }
    }
    this.place(pod);
    if (racing && this.leftFor < 0) this.crossBridge(pod, dt);
    pod.update(dt);
    // Au premier saut, les dauphins pépient (« Des dauphins ! ») : l'enfant lève les yeux, et
    // les a vus.
    if (!this.cheered && pod.jumps > 0) {
      this.cheered = true;
      this.kit.out.animal('dolphin');
      this.kit.out.say('dolphins', 'low');
      this.kit.out.seen('dolphins');
    }
    this.draw(pod);
  }

  dispose(): void {
    this.end();
    this.kit.group.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }

  private end(): void {
    this.pod = null;
    this.mesh.visible = false;
    this.mesh.count = 0;
  }

  /** Premier côté (`side`, puis l'autre) où l'eau est profonde quelque part sur la route. */
  private waterSide(side: 1 | -1): 1 | -1 | null {
    const { path } = this.kit.world;
    for (const sign of [side, side === 1 ? -1 : 1] as const) {
      for (let a = 0; a <= POD.scout; a += 10) {
        const s = this.routeS + a;
        if (s >= path.endS) break;
        if (this.isDeep(path.sample(s, pose), sign * POD.lateral)) return sign;
      }
    }
    return null;
  }

  /** L'eau a-t-elle ce fond (m) à `l` m de la voie (à droite si positif) au point `p` ? */
  private isDeep(p: Pose2, l: number, depth: number = DEEP): boolean {
    return this.bedAt(p, l) <= SEA_Y - depth;
  }

  /**
   * Fond de l'eau à `l` m de la voie au point `p` ; +∞ hors de l'eau : une vallée de montagne
   * peut descendre plus bas que la mer, sans eau (0.7 D1, les dauphins volants).
   */
  private bedAt(p: Pose2, l: number): number {
    const x = p.x + Math.sin(p.heading) * l;
    const z = p.z + Math.cos(p.heading) * l;
    const { world } = this.kit;
    return world.isWater(x, z) ? world.ground(x, z) : Infinity;
  }

  /** Écart signé à la voie du dauphin `d`, de son côté (à droite si positif). */
  private offset(d: Dolphin): number {
    return this.side * d.side * (POD.lateral + d.lane);
  }

  /**
   * Point de la voie à la hauteur de chaque dauphin, et l'eau sous lui : profonde ici et là où il
   * aurait replongé après un saut (hors du chemin connu, il plonge).
   */
  private place(pod: DolphinPod): void {
    const { path } = this.kit.world;
    const podS = this.routeS + this.along;
    const landing = Math.max(2, this.speed * (JUMP_SECONDS + DIVE_SECONDS));
    const { dolphins } = pod;
    for (let i = 0; i < dolphins.length; i++) {
      const d = dolphins[i] as Dolphin;
      const s = podS + d.along;
      path.sample(s, pose);
      this.xs[i] = pose.x;
      this.zs[i] = pose.z;
      this.headings[i] = pose.heading;
      const l = this.offset(d);
      this.floor[i] = this.bedAt(pose, l);
      d.deep =
        s > path.startS &&
        s + landing < path.endS &&
        this.floor[i]! <= SEA_Y - DEEP &&
        this.isDeep(path.sample(s + landing, pose), l);
    }
  }

  /**
   * Une fois par pont (raboutés compris), quand le train fait la course : le banc saute
   * par-dessus, à la file, devant la loco. Abandonné si le pont finit avant.
   */
  private crossBridge(pod: DolphinPod, dt: number): void {
    if (pod.crossing) {
      this.crossAge += dt;
      if (this.crossAge > LEAP.timeout) pod.cancelCross();
      return;
    }
    const leader = this.routeS + this.along;
    if (!this.onSeaBridge(leader)) {
      this.crossed = false;
      return;
    }
    if (this.crossed) return;
    const { path } = this.kit.world;
    const deck = Math.max(path.heightAt(leader), path.heightAt(leader + 10));
    const apex = Math.max(JUMP_HEIGHT, deck + LEAP.clear - SEA_Y);
    this.leapT = leapSeconds(apex);
    if (!this.leapable(0) || !pod.cross(apex, this.canLeap)) return;
    this.crossed = true;
    this.crossAge = 0;
    this.kit.out.animal('dolphin');
  }

  /**
   * Le dauphin `i` peut-il sauter par-dessus le pont maintenant : assez loin devant la loco, le
   * pont sous le sommet de son saut, et de l'eau de l'autre côté, là où il aura replongé ?
   */
  private leapable(i: number): boolean {
    const d = this.pod?.dolphins[i];
    if (!d?.deep) return false;
    const s = this.routeS + this.along + d.along;
    if (s < this.centerS + LEAP.margin) return false;
    const travel = this.speed * this.leapT;
    const dived = s + travel + this.speed * DIVE_SECONDS;
    const { path } = this.kit.world;
    if (!this.onSeaBridge(s + travel / 2) || dived >= path.endS) return false;
    return this.isDeep(path.sample(dived, pose), -this.offset(d), LEAP.landing);
  }

  private onSeaBridge(s: number): boolean {
    const { path } = this.kit.world;
    if (s < path.startS || s > path.endS) return false;
    return path.segments[path.indexAt(s)]?.feature === 'seaBridge';
  }

  private draw(pod: DolphinPod): void {
    const { origin } = this.kit.world;
    const { dolphins } = pod;
    for (let i = 0; i < dolphins.length; i++) {
      const d = dolphins[i] as Dolphin;
      const h = this.headings[i]!;
      // En traversant, il passe d'un côté à l'autre, le nez dans le sens de son élan.
      const side = this.offset(d);
      const l = side * (1 - 2 * d.across);
      const yaw =
        d.across > 0 ? Math.atan2((-2 * side) / this.leapT, Math.max(this.speed, 0.5)) : 0;
      pos.set(
        origin.toRenderX(this.xs[i]! + Math.sin(h) * l),
        SEA_Y + d.height,
        origin.toRenderZ(this.zs[i]! + Math.cos(h) * l),
      );
      euler.set(0, h - yaw, d.pitch, 'YZX');
      rot.setFromEuler(euler);
      const b = boingScale(this.pokes[i]!);
      boing.set(POD.scale * (1 - (b - 1) / 2), POD.scale * b, POD.scale * (1 - (b - 1) / 2));
      this.mesh.setMatrixAt(i, m.compose(pos, rot, boing));
      // Debug : visible au ras de l'eau, au-dessus d'un fond trop haut.
      const surfacing = d.height + FIN_TOP > 0 && d.height < 0.5 && d.across === 0;
      if (surfacing && this.floor[i]! > SEA_Y - SHORE) this.aground++;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
