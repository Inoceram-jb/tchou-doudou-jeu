import { Scene, type PerspectiveCamera } from 'three';
import { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import { toyMaterials } from '../models/toyMaterials';
import { LOCO_LOOK } from '../models/vehicles';
import type { Junction, Side } from '../track/Junction';
import { TrackPath } from '../track/TrackPath';
import { TRACK_TOP_Y } from '../track/trackMesh';
import type { VehiclePose } from '../train/Consist';
import type { Train } from '../train/Train';
import { DayNightCycle } from '../sky/DayNightCycle';
import { AgentCrowd, type AgentReaction } from '../life/AgentCrowd';
import { AgentView } from '../life/AgentView';
import type { ForcedEvent } from '../life/SpontaneousEvents';
import type { OffPart } from '../debug/params';
import { CopilotMagic } from '../copilot/CopilotMagic';
import { WorldTouch } from '../copilot/WorldTouch';
import { Headlights } from '../sky/Headlights';
import { NightLights } from './NightLights';
import { DEFAULT_TRAIN, type TrainConfig } from '../train/catalog';
import type { RollingStock } from '../models/RollingStock';
import type { AmbienceMix } from '../audio/ambience';
import { EduSystem } from '../edu/EduSystem';
import type { MomentKind } from '../edu/EduDirector';
import { BiomeTracker } from './BiomeTracker';
import type { BiomeId } from './biomeIds';
import { ChunkStreaming } from './ChunkStreaming';
import { HomeShed } from './HomeShed';
import { TrackStreaming } from './TrackStreaming';
import { TrainFx } from './TrainFx';
import { WorldCamera } from './WorldCamera';
import { WorldEvents } from './WorldEvents';
import type { WorldListener } from './WorldListener';
import { START_S, WorldTrain } from './WorldTrain';
import { WorldWeather } from './WorldWeather';
import type { HatId } from '../save/schema';
import { WorldScenery } from './WorldScenery';
import { WorldSurprises } from './WorldSurprises';
import { LANDMARK_SIGHT, WorldEncounters } from './encounters';
import type { Landmark } from '../models/decor';

/**
 * Le monde : voie infinie et aiguillages, terrain en chunks, biomes, décor, train, caméra.
 * La logique avance à pas fixe (`fixedUpdate`), le rendu interpole (`render`).
 */
export class World {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly origin = new FloatingOrigin();
  readonly path = new TrackPath();
  /** Heure du jour (GDD §6.4), en temps simulé : en pause pendant le dépôt. */
  readonly cycle = new DayNightCycle();
  /** Phares : automatiques la nuit, croix ↑/↓ (ou H) pour les forcer (GDD §3.1). */
  readonly headlights = new Headlights();
  /** Lune et étoiles, halos des lampadaires, lucioles, phare de la loco. */
  private readonly nightLights: NightLights;
  /** Agents d'ambiance (GDD §6.1), nés et effacés avec leur chunk. */
  private readonly crowd: AgentCrowd;
  private readonly agentView: AgentView;
  /** Événements spontanés (GDD §6.3), ceux du copilote, et leur mise en scène. */
  private readonly events: WorldEvents;
  /** Magie du copilote (GDD §11) et son arc-en-ciel : `run`, `can`. */
  readonly magic = new CopilotMagic({
    path: this.path,
    cycle: this.cycle,
    train: () => this.worldTrain.train,
    edu: () => this.edu,
    events: () => this.events,
  });
  /**
   * Clic du copilote sur le monde (lancer de rayon) : tout ce qui est sous le curseur réagit ;
   * e2e : `debugScreenTarget`.
   */
  readonly worldTouch: WorldTouch;
  /** Éveil (GDD §10) : gares, bornes, ballons-lettres, défis. */
  private readonly edu: EduSystem;
  /** Le train : composition, logique, vue, poses, arrêt doux. */
  private readonly worldTrain: WorldTrain;
  /** La voie en flux, ses aiguillages et leurs branches. */
  private readonly track: TrackStreaming;
  /**
   * Les vues (GDD §7, addendum 0.2 §5), le tableau de bord de la cabine, la vue de la gare :
   * Y (`cycle`), `?view=` (`show`), sortie du dépôt (`reset`).
   */
  readonly cameraView: WorldCamera;
  /** Le décor fixe : lumière, relief, voie posée, décor, pièces spéciales, butoir. */
  private readonly scenery: WorldScenery;
  /** Vapeur de la cheminée et du sifflet, étoiles de la loco Étoile, vent du train rapide. */
  private readonly fx: TrainFx;
  /** Le paysage par chunks : terrain, décor, animaux. */
  private readonly chunks: ChunkStreaming;
  /** Biomes le long de la voie et sous la loco. */
  private readonly biomes = new BiomeTracker(this.path);
  /** Météo (addendum 0.3 §4) : averses, gouttes et flocons, ciel couvert. */
  readonly weather: WorldWeather;
  private lastRenderS: number;
  /** Fin de session (GDD §10.3) : la remise où le train va dormir, les « Z », la vue « bonne nuit ». */
  private readonly homeShed = new HomeShed({
    scene: this.scene,
    origin: this.origin,
    path: this.path,
    headlights: this.headlights,
    camera: () => this.camera,
    train: () => this.worldTrain.train,
    trainView: () => this.worldTrain.view,
    track: () => this.track,
    chunks: () => this.chunks,
    placeTrain: (frontS) => {
      this.train.placeAt(frontS);
      this.lastRenderS = frontS;
    },
  });
  /** Ce que le train rencontre : pièces de voie, nuit, averse, arc-en-ciel (autocollants). */
  private readonly encounters = new WorldEncounters(this, (e) => this.listener.encounter(e));
  /** Surprises dans le monde : feux d'artifice, voie arc-en-ciel, biomes rares débloqués. */
  readonly surprises: WorldSurprises;
  private readonly groundHeight = (x: number, z: number): number =>
    this.scenery.field.surfaceHeightAt(x, z);

  constructor(
    rng: Rng,
    aspect: number,
    private readonly listener: WorldListener,
    startBiome: BiomeId = 'countryside',
    trainConfig: TrainConfig = DEFAULT_TRAIN,
    /** Cache de modèles partagé avec le dépôt (sinon le monde a le sien). */
    stock?: RollingStock,
  ) {
    const { paintedWood, dressedWood } = toyMaterials();
    this.cameraView = new WorldCamera(aspect, paintedWood, rng.fork('cinematic'), {
      stationView: (eye, look) => this.edu.stationView(eye, look),
      speed: () => this.worldTrain.train.speedController,
      sightBlocked: (eye, subject) => this.scenery.decorView.blocksSight(eye, subject),
    });
    this.camera = this.cameraView.camera;
    this.scenery = new WorldScenery(rng, this.scene, paintedWood, this.origin);
    this.fx = new TrainFx(rng, {
      trainView: () => this.worldTrain.view,
      loco: () => this.worldTrain.config.loco,
      speed: () => this.worldTrain.train.speedController.speed,
      locoPose: () => this.worldTrain.locoPose,
    });
    this.surprises = new WorldSurprises(rng.fork('cityFireworks'), {
      night: () => this.night,
      biome: () => this.biome,
      fireworks: (spots) => this.edu.fireworks(spots),
      rainbowTrack: (on) => {
        this.scenery.trackView.setRainbow(on);
        this.track.branchView.rainbow = on;
      },
      rareBiomes: (ids) => this.track.setRareBiomes(ids),
    });
    this.crowd = new AgentCrowd(this.groundHeight);
    this.agentView = new AgentView(paintedWood, this.origin, dressedWood);
    this.nightLights = new NightLights(rng, {
      camera: this.camera,
      origin: this.origin,
      cycle: this.cycle,
      headlights: this.headlights,
      decorView: this.scenery.decorView,
      weights: this.biomes.weights,
      ground: this.groundHeight,
      trainView: () => this.worldTrain.view,
      locoPose: () => this.worldTrain.locoPose,
    });
    this.events = new WorldEvents(rng, paintedWood, {
      origin: this.origin,
      path: this.path,
      camera: this.camera,
      crowd: this.crowd,
      cycle: this.cycle,
      scenery: this.scenery,
      ground: this.groundHeight,
      train: () => this.worldTrain.train,
      trainView: () => this.worldTrain.view,
      config: () => this.worldTrain.config,
      quiet: () => listener.ending() || listener.cinematic() || (this.edu.busy && 'edu'),
      pouring: () => this.weather.pouring,
      stations: () => this.edu.visits,
      locoPose: () => this.worldTrain.locoPose,
      biome: () => this.biomes.at(this.worldTrain.train.frontS),
      say: (key, priority) => listener.say(key, priority),
      animal: (sound, wagon) => listener.animal(sound, wagon),
      horn: (voice) => listener.horn(voice),
      spray: (seconds) => listener.spray(seconds),
      sleighBells: () => listener.sleighBells(),
      encounter: (e) => listener.encounter(e),
    });
    const host = listener.edu;
    this.weather = new WorldWeather(rng, {
      path: this.path,
      cycle: this.cycle,
      camera: this.camera,
      origin: this.origin,
      weights: this.biomes.weights,
      environment: this.scenery.environment,
      sky: this.nightLights.sky,
      train: () => this.worldTrain.train,
      busy: () => this.busy,
      say: (key) => host.say(key, 'low'),
      rainbow: () => this.magic.startRainbow(),
    });
    this.edu = new EduSystem(
      paintedWood,
      {
        origin: this.origin,
        path: this.path,
        camera: this.camera,
        crowd: this.crowd,
        decor: this.scenery.decorView,
        train: () => this.worldTrain.train,
        ground: this.groundHeight,
        buildable: (x, z, r) => this.scenery.buildable(x, z, r),
        biome: () => this.biomes.at(this.worldTrain.train.frontS),
        busy: () => this.events.stage.busy || this.track.cameraRaised,
        night: () => this.cycle.nightness > 0.5,
      },
      host,
      rng.fork('edu'),
      () => host.album(),
      () => host.playerName(),
      START_S,
    );
    this.worldTrain = new WorldTrain(
      this.path,
      this.scene,
      this.origin,
      { paintedWood, dressedWood },
      trainConfig,
      () => listener.onBufferStop(),
      stock,
    );

    this.track = new TrackStreaming(rng, startBiome, paintedWood, this.origin, {
      path: this.path,
      index: this.scenery.index,
      trackView: this.scenery.trackView,
      field: this.scenery.field,
      featureView: this.scenery.featureView,
      edu: this.edu,
      ground: this.groundHeight,
      onJunction: (notice) => listener.onJunction(notice),
    });
    this.track.stream(this.train.frontS, this.train.tailS);
    this.train.consist.computePoses(this.path, START_S, this.worldTrain.poses);
    this.lastRenderS = START_S;
    this.chunks = new ChunkStreaming(rng, {
      path: this.path,
      track: this.track,
      field: this.scenery.field,
      index: this.scenery.index,
      terrainView: this.scenery.terrainView,
      decorView: this.scenery.decorView,
      crowd: this.crowd,
      locoPose: () => this.worldTrain.locoPose,
    });
    this.chunks.buildAll();

    this.scene.add(
      this.scenery.terrainView.group,
      this.scenery.trackView.group,
      this.scenery.featureView.group,
      this.scenery.decorView.mesh,
      this.worldTrain.view.group,
      this.scenery.bufferView.group,
      this.track.branchView.group,
      this.fx.smoke.mesh,
      this.fx.sparkles.mesh,
      this.camera,
      this.nightLights.sky.group,
      this.agentView.group,
      this.events.stage.group,
      this.nightLights.halos.points,
      this.nightLights.headlight.group,
      this.nightLights.fireflies.points,
      this.edu.stage.group,
      this.edu.stations.group,
      this.magic.rainbow.mesh,
      this.weather.view.points,
      ...this.homeShed.zzz.sprites,
    );
    this.worldTouch = new WorldTouch({
      camera: this.camera,
      origin: this.origin,
      crowd: this.crowd,
      agentView: this.agentView,
      decorView: this.scenery.decorView,
      occluders: [
        this.scenery.terrainView.group,
        this.scenery.trackView.group,
        this.scenery.featureView.group,
        this.track.branchView.group,
        this.edu.stations.group,
      ],
      sky: this.nightLights.sky,
      events: this.events.stage,
      trainView: () => this.worldTrain.view,
      locoPose: () => this.locoPose,
      starShower: () => this.events.starShower(),
    });
    this.fx.loadTexture();
  }

  get train(): Train {
    return this.worldTrain.train;
  }

  /** Composition actuelle du train (loco et wagons). */
  get trainConfig(): TrainConfig {
    return this.worldTrain.config;
  }

  /** Chapeau du conducteur (surprise) : le conducteur se penche à la fenêtre avec. */
  setHat(hat: HatId): void {
    this.worldTrain.setHat(hat);
  }

  /** Train recomposé au dépôt : nouveau convoi à la même place (à l'arrêt). */
  setTrain(config: TrainConfig): void {
    this.lastRenderS = this.worldTrain.recompose(config);
  }

  fixedUpdate(dt: number): void {
    this.cycle.update(dt);
    this.crowd.update(dt, this.cycle.nightness > 0.5);
    this.events.update(dt);
    this.worldTrain.fixedUpdate(dt);
    this.track.stream(this.train.frontS, this.train.tailS);
    this.track.updateJunctions(this.train.frontS, this.train.speedController.speed);
    this.edu.fixedUpdate(dt);
    this.weather.fixedUpdate(dt);
    this.encounters.fixedUpdate();
    this.homeShed.fixedUpdate();
    this.surprises.fixedUpdate(dt);
  }

  /** Aiguillages franchis depuis le début (fin de session : le prochain mène au dépôt). */
  get junctionCount(): number {
    return this.track.junctionsPassed;
  }

  /**
   * Fin de session (GDD §10.3) : la remise du petit train se dresse sur la voie, loin devant
   * (après toute pièce spéciale ou gare), et le train ralentit pour s'arrêter dessous ;
   * `underTrain` : rechargé verrouillé, le train est déjà arrêté dessous.
   */
  goHome(underTrain = false): void {
    this.homeShed.goHome(underTrain);
  }

  /** Fin de session : plus de nouveau moment d'éveil (le petit train est fatigué), ni de pluie. */
  quiet(): void {
    this.edu.quiet(600);
    this.weather.stop();
  }

  /** Le train est arrêté sous le toit de la remise. */
  get homeStopped(): boolean {
    return this.homeShed.stopped;
  }

  /** La loco ferme les yeux et des « Z » s'élèvent (ou elle se réveille). */
  sleep(on: boolean): void {
    this.homeShed.sleep(on);
  }

  /** Nouvelle session : la remise disparaît, le train se réveille et peut repartir. */
  leaveHome(): void {
    this.homeShed.leave();
  }

  /**
   * Coup de sifflet de la loco : les agents à portée réagissent (GDD §6.2), la vache sur la voie
   * s'en va, le wagon bétail répond ; la maison du défi « Où est… ? ».
   */
  whistleAgents(): AgentReaction[] {
    this.edu.whistle();
    return this.events.whistle(this.worldTrain.locoPose);
  }

  /** Le prénom a changé (menu parent) : il se répercute sur les gares déjà posées. */
  renamed(): void {
    this.edu.renamed();
  }

  /** Debug et e2e : lettre ou prénom au fronton des gares vivantes. */
  stationSigns(): { letter: string; name: string }[] {
    return this.edu.stations.signs();
  }

  // ——— Copilote (GDD §11) ———————————————————————————————————————————————————

  /** Fête devant le train (surprise débloquée) : confettis le jour, feux d'artifice la nuit. */
  celebrate(): void {
    this.edu.party(this.night);
  }

  /** Nuit noire (feux d'artifice plutôt que confettis, icônes du HUD copilote). */
  get night(): boolean {
    return this.cycle.nightness > 0.5;
  }

  /** Debug (`?edu=`) : lancer ce moment d'éveil dans `delay` secondes. */
  forceEdu(kind: MomentKind, delay = 3): void {
    this.edu.force(kind, delay);
  }

  /** Debug (`?event=`) : déclencher cet événement dans `delay` secondes. */
  forceEvent(type: ForcedEvent, delay = 3): void {
    this.events.force(type, delay);
  }

  /** Debug (`?off=beam,halo`) : le faisceau du phare ou les halos ne sont plus dessinés. */
  switchOff(parts: readonly OffPart[]): void {
    this.nightLights.switchOff(parts);
  }

  /** Croix ou stick : choisir la branche de l'aiguillage en approche. */
  selectJunction(side: Side): void {
    this.track.select(side);
  }

  /** Branches de l'aiguillage en attente (couleurs et biomes), pour la bulle du HUD. */
  pendingJunction(): Junction | null {
    return this.track.pendingJunction;
  }

  render(alpha: number, frameDt: number): void {
    const s = this.train.interpolatedFrontS(alpha);
    this.train.consist.computePoses(this.path, s, this.worldTrain.poses);
    const loco = this.worldTrain.locoPose;
    if (this.origin.update(loco.x, loco.z)) this.onOriginShift();

    this.worldTrain.view.update(this.worldTrain.poses, s - this.lastRenderS, frameDt);
    this.fx.emit(s - this.lastRenderS, frameDt);
    this.lastRenderS = s;

    const reversing = this.train.speedController.notch === -1;
    const look = LOCO_LOOK[this.worldTrain.config.loco];
    const target = this.cameraView.follow(
      {
        dt: frameDt,
        path: this.path,
        frontS: s,
        tailS: s - this.train.consist.totalLength,
        reversing,
        raised: this.track.cameraRaised,
        loco,
        cab: [look.cab[0], look.cab[1] + TRACK_TOP_Y],
        groundAt: this.groundHeight,
      },
      this.origin,
    );
    this.cameraView.updateDashboard(this.homeShed.viewWeight);
    this.magic.rainbow.update(frameDt, this.origin);
    this.cameraView.updateStationView(frameDt, target, this.origin);
    this.homeShed.updateView(frameDt, target);
    this.weather.render(frameDt);
    this.scenery.decorView.update(frameDt);
    this.nightLights.update(frameDt);
    this.agentView.update(this.crowd, frameDt, this.camera, this.weather.pouring);

    this.biomes.update(s);
    this.scenery.follow(
      frameDt,
      loco,
      this.origin,
      this.camera,
      this.biomes.weights,
      this.cycle,
      this.path,
    );
    this.track.branchView.update(frameDt, s);
    const bell = this.scenery.updateFeatures(
      frameDt,
      s,
      s - this.train.consist.totalLength,
      reversing,
      this.camera.position,
      this.train.speedController.speed,
    );
    if (bell > 0) this.listener.crossingBell(bell);
    this.fx.update(frameDt);
    this.edu.render(frameDt);

    this.chunks.update(frameDt);
  }

  /** Jet de vapeur du sifflet (retour visuel, en plus du son). */
  whistlePuff(): void {
    this.fx.whistlePuff();
  }

  bufferBoing(): void {
    this.scenery.bufferView.boing();
  }

  setControllerLost(lost: boolean): void {
    this.worldTrain.setControllerLost(lost);
  }

  resize(aspect: number): void {
    this.cameraView.resize(aspect);
  }

  stats(): Record<string, number> {
    const loco = this.worldTrain.locoPose;
    return {
      ...this.scenery.stats(this.train.frontS),
      ...this.weather.stats(),
      ...this.cameraView.stats(),
      ...this.edu.stats(this.train.frontS),
      ...this.events.stats(),
      ...this.track.stats(),
      ...this.surprises.stats(),
      ...this.agentView.stats(),
      dayTime: this.cycle.time,
      nightness: this.cycle.nightness,
      headlights: this.headlights.on ? 1 : 0,
      headlightBulb: this.nightLights.headlight.bulbVisible ? 1 : 0,
      agents: this.crowd.count,
      agentMeshes: this.agentView.group.children.length,
      umbrellas: this.agentView.umbrellaCount,
      fireflies: this.nightLights.fireflies.points.visible ? 1 : 0,
      rainbow: this.rainbowShown ? 1 : 0,
      fastForward: this.cycle.fastForwarding ? 1 : 0,
      chunkQueue: this.chunks.queueLength,
      particles: this.fx.smoke.liveCount,
      segments: this.path.segmentCount,
      startS: this.path.startS,
      endS: this.path.endS,
      originX: this.origin.x,
      originZ: this.origin.z,
      // Hauteur du terrain moins hauteur de la voie sous la loco (≈ −0,02 attendu).
      groundGap: this.scenery.field.heightAt(loco.x, loco.z) - loco.y,
    };
  }

  /** Qualité adaptative (plan M4.6) : densité du décor de remplissage, ombre du soleil. */
  setQuality(decor: number, shadows: boolean): void {
    this.scenery.setQuality(decor, shadows);
    this.weather.setDensity(decor);
  }

  /** Pose de la loco (écoute des cris : gauche, droite, distance). */
  get locoPose(): VehiclePose {
    return this.worldTrain.locoPose;
  }

  /** Ambiance sonore sous la loco : biomes mêlés, jour ou nuit (GDD §17.2). */
  ambience(): AmbienceMix {
    return this.weather.ambience(this.biomes.ambience(this.cycle.nightness));
  }

  /** Biome dominant sous la loco (musique, debug). */
  get biome(): BiomeId {
    return this.biomes.dominant;
  }

  /** L'arc-en-ciel (après la pluie ou du copilote) est dans le ciel. */
  get rainbowShown(): boolean {
    return this.magic.rainbow.active;
  }

  /** Lieu remarquable du décor en vue de la loco (autocollant de l'oasis). */
  landmarkInSight(): Landmark | null {
    const { x, z } = this.worldTrain.locoPose;
    return this.scenery.decorView.landmarkNear(x, z, LANDMARK_SIGHT);
  }

  /** Éveil en cours (moment, gare) ou cinématique : rien de neuf ne commence (averse, image). */
  get busy(): boolean {
    return this.edu.busy || this.listener.cinematic();
  }

  dispose(): void {
    this.scenery.dispose();
    this.track.branchView.dispose();
    this.fx.dispose();
    this.cameraView.dispose();
    this.nightLights.dispose();
    this.agentView.dispose();
    this.events.stage.dispose();
    this.edu.dispose();
    this.magic.rainbow.dispose();
    this.weather.dispose();
    this.homeShed.dispose();
    this.worldTrain.dispose();
    this.scene.clear();
  }

  private onOriginShift(): void {
    this.scenery.onOriginShift();
    this.nightLights.onOriginShift();
    this.track.branchView.onOriginShift();
    this.fx.shift(this.origin.lastShiftX, this.origin.lastShiftZ);
    this.homeShed.onOriginShift();
    this.edu.onOriginShift(this.origin.lastShiftX, this.origin.lastShiftZ);
  }
}
