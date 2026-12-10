import type { Rng } from '../core/Rng';
import { AGENT_INFO, type AgentInfo, type AgentKind, type Reaction } from './agentKinds';
import { BIRD_AWAY_SECONDS, REACTION_SECONDS, WHISTLE_REACH } from './WhistleReactions';

export type AgentState = 'idle' | 'wander' | 'react' | 'return' | 'sleep' | 'away';

/**
 * Pose à afficher (coordonnées absolues) : le rendu en fait une matrice d'instance.
 * Animations procédurales (GDD §6.1) : élévation (sauts, envol), tangage (tête levée,
 * révérence), roulis (coucou, ailes), écrasement vertical (couché, dressé).
 */
export interface AgentPose {
  x: number;
  z: number;
  heading: number;
  lift: number;
  pitch: number;
  roll: number;
  squash: number;
  visible: boolean;
}

const ARRIVE = 0.1;
const SLEEP_SECONDS = 1;
/** Respiration de l'animal couché : le corps monte et descend de ±1,2 cm, un souffle en 3,5 s. */
const BREATH = 0.012;
const BREATH_RATE = (2 * Math.PI) / 3.5;
const NO_LIE: NonNullable<AgentInfo['lie']> = { lift: 0 };

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

/**
 * Un agent d'ambiance (GDD §6.1) : machine à états `idle` / `wander` / `react` / `return` /
 * `sleep` (+ `away` : oiseau envolé). Il flâne autour de chez lui, réagit au sifflet dans un
 * rayon de 40 m (GDD §6.2) et dort la nuit (§6.4). Logique pure, déterministe par sa graine.
 */
export class Agent {
  readonly info: AgentInfo;
  readonly pose: AgentPose;
  private stateValue: AgentState = 'idle';
  private timer: number;
  private targetX: number;
  private targetZ: number;
  private reactT = 0;
  /** Geste imposé pour cette réaction (salut au wagon bétail) au lieu de celui de l'espèce. */
  private reactionOverride: Reaction | null = null;
  /** Direction de fuite (poules, lapins, oiseaux) ou de course (chien le long de la voie). */
  private awayX = 1;
  private awayZ = 0;
  private night = false;
  private sleepT = 0;
  /** Temps du souffle (couché) ; côté où il se couche, tiré de son regard (pas de tirage de plus). */
  private breathT = 0;
  private readonly lieSide: 1 | -1;
  private gait = 0;
  /** Allure d'un déplacement scripté (`travel`), jusqu'à l'arrivée ; sinon celle de l'espèce. */
  private pace: number | null = null;
  /** Direction du regard au repos (perché : vers la voie). */
  private readonly facing: number;

  constructor(
    readonly kind: AgentKind,
    private homeX: number,
    private homeZ: number,
    private readonly rng: Rng,
    facing?: number,
  ) {
    this.info = AGENT_INFO[kind];
    this.facing = facing ?? rng.range(0, Math.PI * 2);
    this.lieSide = Math.sin(this.facing * 7.3) >= 0 ? 1 : -1;
    this.pose = {
      x: homeX,
      z: homeZ,
      heading: this.facing,
      lift: 0,
      pitch: 0,
      roll: 0,
      squash: 1,
      visible: !this.info.nocturnal,
    };
    this.targetX = homeX;
    this.targetZ = homeZ;
    this.timer = rng.range(0.5, 4);
  }

  get state(): AgentState {
    return this.stateValue;
  }

  /**
   * Déplacement scripté (troupeau qui traverse un pré) : sa maison devient (x, z). `pace` :
   * allure imposée jusqu'à l'arrivée (m/s ; le pas du troupeau, quelle que soit l'espèce).
   */
  travel(x: number, z: number, pace?: number): void {
    this.pace = pace ?? null;
    this.homeX = x;
    this.homeZ = z;
    this.targetX = x;
    this.targetZ = z;
    if (this.stateValue !== 'sleep' && this.stateValue !== 'away') {
      this.resetPose();
      this.stateValue = 'return';
    }
  }

  /** Nuit : les agents de jour vont dormir, le hibou sort (et inversement au matin). */
  setNight(night: boolean): void {
    this.night = night;
  }

  /**
   * Coup de sifflet en (x, z) ; `trackHeading` = direction du train (le chien court le long
   * de la voie). Renvoie vrai si l'agent réagit.
   */
  whistle(x: number, z: number, trackHeading: number): boolean {
    if (!this.awake || this.stateValue === 'react' || this.stateValue === 'away') return false;
    const dx = this.pose.x - x;
    const dz = this.pose.z - z;
    const d = Math.hypot(dx, dz);
    if (d > WHISTLE_REACH) return false;
    this.stateValue = 'react';
    this.reactT = 0;
    if (this.info.reaction === 'runAlong') {
      this.awayX = Math.cos(trackHeading);
      this.awayZ = -Math.sin(trackHeading);
    } else {
      this.awayX = d > 1e-6 ? dx / d : 1;
      this.awayZ = d > 1e-6 ? dz / d : 0;
    }
    // Il se tourne vers le train (ou dans le sens de sa course / de sa fuite).
    const flee = this.fleeing;
    this.pose.heading = Math.atan2(
      flee ? -this.awayZ : this.awayZ,
      flee ? this.awayX : -this.awayX,
    );
    return true;
  }

  /**
   * Le wagon bétail passe en (x, z) (addendum 0.3 §8) : la bête se tourne vers lui et lève la
   * tête, quelle que soit son espèce. Refusé comme le sifflet (endormie, déjà en réaction, partie).
   */
  greet(x: number, z: number): boolean {
    if (!this.awake || this.stateValue === 'react' || this.stateValue === 'away') return false;
    this.stateValue = 'react';
    this.reactT = 0;
    this.reactionOverride = 'lookUp';
    this.pose.heading = Math.atan2(-(z - this.pose.z), x - this.pose.x);
    return true;
  }

  update(dt: number): void {
    const p = this.pose;
    if (this.info.nocturnal) {
      this.updateNocturnal(dt);
      return;
    }
    if (this.info.soar) {
      this.updateSoaring(dt, this.info.soar.altitude);
      return;
    }
    if (this.night && this.stateValue !== 'sleep' && this.stateValue !== 'away') {
      this.stateValue = 'sleep';
      this.sleepT = 0;
    }
    switch (this.stateValue) {
      case 'sleep':
        if (!this.night) {
          this.stateValue = 'idle';
          this.timer = this.rng.range(0.5, 2);
          this.resetPose();
          return;
        }
        this.sleepT = Math.min(SLEEP_SECONDS, this.sleepT + dt);
        if (this.info.sleep === 'stay') return;
        if (this.info.sleep === 'hide') {
          p.visible = false;
        } else {
          this.lieDown(dt);
        }
        return;
      case 'idle':
        this.idle(dt);
        return;
      case 'wander':
        if (this.walkTo(this.targetX, this.targetZ, this.info.speed, dt)) this.toIdle();
        return;
      case 'return': {
        const speed = this.pace ?? this.info.speed * 1.6;
        if (this.walkTo(this.targetX, this.targetZ, speed, dt)) {
          this.pace = null;
          this.toIdle();
        }
        return;
      }
      case 'react':
        this.react(dt);
        return;
      case 'away':
        this.timer -= dt;
        p.visible = false;
        if (this.timer <= 0) {
          p.x = this.homeX;
          p.z = this.homeZ;
          this.resetPose();
          this.toIdle();
        }
        return;
    }
  }

  private get awake(): boolean {
    return this.info.nocturnal ? this.night : !this.night && this.stateValue !== 'sleep';
  }

  /** Réactions où l'agent tourne le dos au train. */
  private get fleeing(): boolean {
    const r = this.info.reaction;
    return r === 'scatter' || r === 'flyAway' || r === 'bound' || r === 'runAlong';
  }

  private updateNocturnal(dt: number): void {
    const p = this.pose;
    p.visible = this.night;
    if (!this.night) {
      this.stateValue = 'idle';
      return;
    }
    if (this.stateValue === 'react') {
      this.reactT += dt;
      p.roll = 0.35 * Math.sin(this.reactT * 25);
      p.lift = 0.15 * Math.sin((Math.PI * this.reactT) / REACTION_SECONDS.flap);
      if (this.reactT >= REACTION_SECONDS.flap) this.toIdle();
      return;
    }
    // Perché : il tourne la tête de temps en temps, sans jamais tourner le dos à la voie.
    this.timer -= dt;
    p.roll = 0;
    p.lift = 0;
    if (this.timer <= 0) {
      p.heading = this.facing + this.rng.range(-0.8, 0.8);
      this.timer = this.rng.range(2, 5);
    }
  }

  /**
   * Vol plané (la mouette, addendum 0.4) : un cercle de rayon `roam` autour de chez elle, en
   * virage à gauche (vu d'en haut : à rebours des aiguilles d'une montre), penchée dans le
   * virage, qui monte et descend doucement.
   * Au sifflet, elle pique de plus de 2 m en battant des ailes, puis remonte. Rentrée la nuit.
   */
  private updateSoaring(dt: number, altitude: number): void {
    const p = this.pose;
    p.visible = !this.night;
    if (this.night) {
      this.stateValue = 'sleep';
      return;
    }
    if (this.stateValue === 'sleep') this.stateValue = 'idle';
    const radius = this.info.roam;
    // L'angle de départ sur le cercle vient de la direction tirée à la naissance.
    const angle = this.facing - (this.gait += (this.info.speed / radius) * dt);
    p.x = this.homeX + Math.cos(angle) * radius;
    p.z = this.homeZ + Math.sin(angle) * radius;
    // Tangente au cercle parcouru à rebours de l'angle : le cap croît, virage à gauche, l'aile
    // gauche plus basse (roulis négatif).
    p.heading = Math.PI / 2 - angle;
    p.lift = altitude + 0.35 * Math.sin(this.gait * 0.6);
    p.roll = -0.3;
    p.pitch = 0;
    p.squash = 1;
    if (this.stateValue !== 'react') return;
    const duration = REACTION_SECONDS.swoop;
    this.reactT = Math.min(duration, this.reactT + dt);
    const u = this.reactT / duration;
    p.lift -= 2.4 * Math.sin(Math.PI * u);
    p.roll += 0.35 * Math.sin(this.reactT * 22);
    if (this.reactT >= duration) this.stateValue = 'idle';
  }

  private idle(dt: number): void {
    this.timer -= dt;
    const p = this.pose;
    p.lift = 0;
    p.roll = 0;
    p.pitch = 0;
    p.squash = 1;
    if (this.timer > 0) return;
    const angle = this.rng.range(0, Math.PI * 2);
    const r = this.rng.range(0.3, 1) * this.info.roam;
    this.targetX = this.homeX + Math.cos(angle) * r;
    this.targetZ = this.homeZ + Math.sin(angle) * r;
    this.stateValue = this.info.roam > 0 ? 'wander' : 'idle';
    this.timer = this.rng.range(1.5, 5);
  }

  /** Marche vers (x, z) en se dandinant ; renvoie vrai à l'arrivée. */
  private walkTo(x: number, z: number, speed: number, dt: number): boolean {
    const p = this.pose;
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < ARRIVE) return true;
    const step = Math.min(d, speed * dt);
    p.x += (dx / d) * step;
    p.z += (dz / d) * step;
    p.heading = Math.atan2(-dz, dx);
    this.gait += dt * speed * 6;
    p.lift = 0.05 * Math.abs(Math.sin(this.gait));
    return false;
  }

  private toIdle(): void {
    this.stateValue = 'idle';
    this.timer = this.rng.range(1.5, 5);
    this.resetPose();
  }

  /**
   * Couché pour la nuit (0.7 D7, option A) : la figurine bascule en douceur sur le flanc (son
   * côté suit sa graine), ou sur le dos (l'ourson), soulevée pour reposer sur le sol, et respire
   * lentement. Sans déformer le modèle.
   */
  private lieDown(dt: number): void {
    const p = this.pose;
    const lie = this.info.lie ?? NO_LIE;
    const k = smooth(this.sleepT / SLEEP_SECONDS);
    this.breathT += dt;
    const breath = BREATH * Math.sin(this.breathT * BREATH_RATE + this.facing * 5);
    p.squash = 1;
    p.lift = k * (lie.lift + breath);
    p.pitch = lie.onBack ? (k * Math.PI) / 2 : 0;
    p.roll = lie.onBack ? 0 : (k * this.lieSide * Math.PI) / 2;
  }

  private resetPose(): void {
    const p = this.pose;
    p.lift = 0;
    p.pitch = 0;
    p.roll = 0;
    p.squash = 1;
    p.visible = true;
  }

  private react(dt: number): void {
    const p = this.pose;
    const reaction = this.reactionOverride ?? this.info.reaction;
    const duration = REACTION_SECONDS[reaction];
    this.reactT = Math.min(duration, this.reactT + dt);
    const t = this.reactT;
    const u = t / duration;
    const bump = Math.sin(Math.PI * u);
    const flee = (speed: number): void => {
      p.x += this.awayX * speed * dt;
      p.z += this.awayZ * speed * dt;
    };
    switch (reaction) {
      case 'lookUp':
        p.pitch = 0.35 * bump;
        break;
      case 'hop':
        p.lift = 0.4 * Math.abs(Math.sin(u * Math.PI * 3));
        break;
      case 'scatter':
        flee(3);
        p.roll = 0.3 * Math.sin(t * 30);
        p.lift = 0.15 * Math.abs(Math.sin(t * 14));
        break;
      case 'flyAway':
        flee(3);
        p.lift = 12 * u ** 1.2;
        p.roll = 0.4 * Math.sin(t * 28);
        break;
      case 'wave':
        p.roll = 0.25 * Math.sin(t * 12);
        break;
      case 'jump':
        p.lift = 0.75 * Math.abs(Math.sin(u * Math.PI * 2));
        break;
      case 'runAlong':
        flee(4.5);
        p.lift = 0.12 * Math.abs(Math.sin(t * 16));
        break;
      case 'bound':
        if (t < 0.4) {
          p.pitch = 0.3;
        } else {
          p.pitch = 0;
          flee(3);
          p.lift = 0.45 * Math.abs(Math.sin(t * 9));
        }
        break;
      case 'whistleBack':
        p.squash = 1 + 0.25 * bump;
        break;
      case 'bleat':
        p.lift = 0.15 * bump;
        break;
      case 'hatTip':
        p.pitch = -0.3 * bump;
        break;
      case 'flap':
        p.roll = 0.35 * Math.sin(t * 25);
        break;
      case 'toot':
        // Le bateau dresse la proue et sautille sur l'eau, deux fois (« pouet-pouet »).
        p.pitch = -0.18 * bump;
        p.lift = 0.25 * Math.abs(Math.sin(u * Math.PI * 2));
        break;
    }
    if (this.reactT < duration) return;
    this.reactionOverride = null;
    if (reaction === 'flyAway') {
      this.stateValue = 'away';
      this.timer = BIRD_AWAY_SECONDS;
      p.visible = false;
      return;
    }
    // Retour près de chez lui.
    const angle = this.rng.range(0, Math.PI * 2);
    const r = this.rng.range(0, 0.5) * this.info.roam;
    this.targetX = this.homeX + Math.cos(angle) * r;
    this.targetZ = this.homeZ + Math.sin(angle) * r;
    this.resetPose();
    this.stateValue = 'return';
  }
}
