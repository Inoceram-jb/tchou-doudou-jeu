import { Timer, type BufferGeometry, type WebGLRenderer } from 'three';
import type { DepotController } from '../depot/DepotController';
import { createDepot } from '../depot/createDepot';
import { DepotScene } from '../depot/DepotScene';
import { RollingStock } from '../models/RollingStock';
import { disposeToyMaterials, setNightGlow, toyMaterials } from '../models/toyMaterials';
import { createWheelGeometry } from '../models/vehicles';
import { browserStorage, SaveStore } from '../save/SaveStore';
import { SaveSync } from '../save/SaveSync';
import type { TrainConfig } from '../train/catalog';
import type { Notch } from '../train/SpeedController';
import { StationAutodrive } from '../debug/autodrive';
import { newAmbienceMix } from '../audio/ambience';
import { AudioManager } from '../audio/AudioManager';
import { GameSound } from '../audio/GameSound';
import { musicUrl } from '../audio/musicFiles';
import { Surprises } from '../unlocks/Surprises';
import type { StickerPage } from '../stickers/catalog';
import { Stickers } from '../stickers/Stickers';
import { SessionStateMachine, type Screen } from '../session/SessionStateMachine';
import { SessionEnding } from '../session/SessionEnding';
import { ParentalControl, sessionClock } from '../session/ParentalControl';
import { FpsBadge } from '../ui/FpsBadge';
import { AdaptiveQuality, targetFps } from '../debug/AdaptiveQuality';
import { DebugOverlay } from '../debug/DebugOverlay';
import { debugInfo, installGameTestHook, type GameDebugSource } from '../debug/gameDebug';
import { saveOverrides, type DebugParams } from '../debug/params';
import { GameLanguage } from '../i18n/game/GameLanguage';
import { browserLocale } from '../i18n/locale';
import { InputSystem } from '../input/InputSystem';
import { isTouchScreen } from '../input/InputMode';
import { PlayerControls } from './PlayerControls';
import { disposeRainbowStripes, tickRainbowStripes } from '../models/rainbowStripes';
import { disposeDriverGeometries } from '../models/hats';
import { Hud } from '../ui/Hud';
import { AdditionGate } from '../ui/additionGate';
import { ParentGate } from '../ui/ParentGate';
import { parentMenuHost } from '../ui/parentMenuHost';
import type { Collected } from '../edu/LetterAlbum';
import { remindersVisible } from '../ui/reminder';
import { GameVoice } from '../voice/GameVoice';
import type { LineKey } from '../voice/voiceLines';
import { Copilot } from '../copilot/Copilot';
import { Photos } from '../photo/Photos';
import type { Priority } from '../voice/VoiceService';
import { World } from '../world/World';
import { EventBus } from './EventBus';
import type { GameBus, GameEvents } from './events';
import { FixedStepClock } from './FixedStepClock';
import { createRenderer } from './Renderer';
import { InputRouting } from './InputRouting';
import { createRng, randomSeed, type Rng } from './Rng';
import { worldListener } from './worldListener';

/** Pas logique (GDD §15 : logique à 60 Hz, rendu en requestAnimationFrame). */
export const STEP_SECONDS = 1 / 60;
const MAX_FRAME_SECONDS = 0.25;

/** Orchestrateur : possède le renderer, la boucle, le bus et les systèmes. */
export class Game {
  readonly bus: GameBus = new EventBus<GameEvents>();
  readonly seed: number;
  readonly rng: Rng;
  private readonly renderer: WebGLRenderer;
  private readonly world: World;
  private readonly input: InputSystem;
  private readonly audio = new AudioManager(musicUrl);
  private readonly voice = new GameVoice(
    () => this.audio.voiceOutput(),
    () => this.save.playerName,
  );
  /** Surprises (GDD §12) : déblocages, cinématique de 5 s. */
  private readonly surprises: Surprises;
  /** Autocollants (addendum 0.3 §6) : gagnés à la première rencontre, notification du coin. */
  private readonly stickers: Stickers;
  private readonly fpsBadge: FpsBadge;
  /** États de la partie : écran, fondu, menu parent, minuteur et fin douce (GDD §10.3). */
  private readonly session: SessionStateMachine;
  /** Fin douce : crépuscule, remise, sommeil, écran calme ; A relance. */
  private readonly ending: SessionEnding;
  /** Disque du minuteur, sortie du dépôt à l'échéance, écran verrouillé. */
  private readonly parental: ParentalControl;
  private readonly hud: Hud;
  private readonly parentGate: ParentGate;
  private readonly overlay: DebugOverlay;
  private readonly clock: FixedStepClock;
  private readonly timer = new Timer();
  /** Musique et mixage, rythme des rails, cris des animaux. */
  private readonly sound = new GameSound(this.audio, this.voice.volumes, () =>
    this.timer.getElapsed(),
  );
  /** Qualité adaptative (plan M4.6), figée par `?quality=`. */
  private readonly quality: AdaptiveQuality;
  /** Agents ayant réagi au sifflet depuis le début (e2e). */
  private reactionCount = 0;
  /** Ambiance coupée (dépôt). */
  private readonly silence = newAmbienceMix();
  private simTimeMs = 0;
  /** `?autodrive=station` : l'autodrive s'arrête à chaque gare (e2e, captures). */
  private readonly stationDrive = new StationAutodrive();
  /** Les entrées vers le jeu (menu parent, dépôt, conduite, copilote), la bulle d'aiguillage. */
  private readonly routing: InputRouting;
  /** Ce que lisent l'overlay de debug et le crochet des e2e. */
  private readonly debug: GameDebugSource;
  private readonly offs: (() => void)[] = [];
  /** La sauvegarde : prénom, album, copilote du moment ; toute écriture passe par elle. */
  private readonly save: SaveSync;
  /** Langue des textes (addendum 1.0) : celle du lancement, puis celle choisie, au dépôt. */
  private readonly language: GameLanguage;
  private readonly stock = new RollingStock();
  private readonly depotWheels: BufferGeometry;
  private readonly depotScene: DepotScene;
  private readonly depot: DepotController;
  /** Copilote (GDD §11) : recharges, HUD discret, clics sur le monde. */
  private readonly copilot: Copilot;
  /** Photo-souvenir (addendum 0.2 §8) : prise par le copilote, gardée pour le menu parent. */
  private readonly photos: Photos;
  /** Commandes de l'enfant : au doigt ou à la manette (addendum 0.8). */
  private readonly controls: PlayerControls;

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly params: DebugParams,
    playerName: string | null = null,
  ) {
    this.seed = params.seed ?? randomSeed();
    this.rng = createRng(this.seed);
    this.renderer = createRenderer(canvas, !params.off.includes('aa'));
    const store = new SaveStore(browserStorage());
    this.offs.push(store.attach(document, window));
    this.save = new SaveSync(store, saveOverrides(params, window.location.search));
    this.language = new GameLanguage(() => this.save.locale ?? browserLocale());
    void this.save.protect(navigator.storage);
    // Prénom saisi sur la page d'accueil (addendum 0.5 A2) : enregistré comme au menu parent.
    if (playerName !== null) this.save.setPlayerName(playerName);
    const aspect = window.innerWidth / window.innerHeight;
    this.world = new World(
      this.rng,
      aspect,
      worldListener({
        bus: this.bus,
        audio: this.audio,
        save: this.save,
        say: (keys, priority) => this.say(keys, priority),
        cinematic: () => this.surprises.unlocks.showing !== null,
        ending: () => this.session.ending,
        letterCollected: (...letter) => this.onLetterCollected(...letter),
        brakeHint: (on) => this.hud.setBrakeHint(on),
      }),
      params.biome ?? 'countryside',
      this.save.train,
      this.stock,
    );
    // Heure du jour : mode du menu parent ; une nuit entière vécue compte (surprise, GDD §12).
    this.world.cycle.mode = this.save.data.settings.timeMode;
    if (params.time !== null) this.world.cycle.setTime(params.time);
    if (params.event !== null) this.world.forceEvent(params.event);
    this.world.switchOff(params.off);
    if (params.weather === 'clear') this.world.weather.disable();
    else if (params.weather !== null) this.world.weather.force(params.weather);
    if (params.edu !== null) this.world.forceEdu(params.edu);
    if (params.home) this.world.goHome();
    this.quality = new AdaptiveQuality(params.quality, () => targetFps(this.input.controlMode));
    this.applyQuality();
    this.world.cycle.onNightComplete = () => this.save.countNight();
    this.depotWheels = createWheelGeometry();
    this.depotScene = new DepotScene(
      this.stock,
      this.depotWheels,
      toyMaterials().paintedWood,
      toyMaterials().dressedWood,
      aspect,
    );
    this.depotScene.resize(aspect);
    this.input = new InputSystem(this.bus, this.save.data.settings.bindings, {
      world: canvas,
      controls: this.save.controls,
      touchScreen: isTouchScreen((query) => window.matchMedia(query)),
    });
    this.clock = new FixedStepClock(STEP_SECONDS, 5 * Math.ceil(params.timeScale));

    this.hud = new Hud(uiRoot, () => this.audio.unlock());
    this.language.follow((text, locale) => {
      this.hud.setText(text, locale);
      this.voice.setLocale(locale);
    });
    this.photos = new Photos(uiRoot, {
      canvas,
      render: () => this.renderer.render(this.world.scene, this.world.camera),
      shutter: () => this.audio.playShutter(),
      dateText: (d) => this.language.text.photos.date(d),
    });
    this.copilot = new Copilot(canvas, uiRoot, this.world, this.save, this.input, this.photos);
    this.controls = new PlayerControls(uiRoot, this.input, this.hud, this.world, this.copilot);
    this.session = new SessionStateMachine(
      sessionClock(this.save, params.session),
      () => this.parentGate.open,
    );
    // Récompenses : surprises (cinématique) et autocollants (notification du coin).
    const rewards = {
      bus: this.bus,
      save: this.save,
      world: this.world,
      audio: this.audio,
      say: (key: LineKey, priority: Priority) => this.say(key, priority),
    };
    this.surprises = new Surprises(uiRoot, rewards, params.unlock);
    const party = (page: StickerPage): void => this.surprises.unlocks.celebratePage(page);
    this.stickers = new Stickers(uiRoot, { ...rewards, party }, params.stickers);
    this.fpsBadge = new FpsBadge(uiRoot);
    // Le menu parent, derrière l'addition (qui lève aussi le verrou d'après la session).
    this.parentGate = new ParentGate(
      uiRoot,
      parentMenuHost({
        language: this.language,
        save: this.save,
        input: this.input,
        session: this.session,
        world: this.world,
        audio: this.audio,
        surprises: this.surprises,
        fpsBadge: this.fpsBadge,
        photos: this.photos.store,
        stickers: this.stickers.book,
        setPlayerName: (name) => this.setPlayerName(name),
        setCopilot: (device) => this.copilot.setDevice(device),
      }),
      new AdditionGate(this.rng.fork('parentGate'), () => Date.now()),
      () => this.session.clock.unlock(),
    );
    this.sound.listenMusic(this.save.data.progress.heardMusic, (key) => this.save.musicHeard(key));
    this.depot = createDepot({
      view: this.depotScene,
      uiRoot,
      save: this.save,
      world: this.world,
      audio: this.audio,
      sound: this.sound,
      hud: this.hud,
      surprises: this.surprises,
      stickers: this.stickers.book,
      say: (key) => this.say(key, 'direct'),
      done: (config) => this.leaveDepot(config),
    });
    this.world.setHat(this.save.data.look.hat);
    this.hud.setAlbum(this.save.album);
    // Masqué au départ, en dev aussi (addendum 0.4.1 A2) ; scène figée (captures) : jamais, il
    // change à chaque image.
    this.overlay = new DebugOverlay(
      uiRoot,
      () => debugInfo(this.debug),
      params.debug && !params.freeze,
    );
    this.ending = new SessionEnding({
      session: this.session,
      world: this.world,
      hud: this.hud,
      audio: this.audio,
      save: this.save,
      say: (key, priority) => this.say(key, priority),
      openDepot: (fade) => this.openDepot(fade),
    });
    this.parental = new ParentalControl(uiRoot, {
      language: this.language,
      session: this.session,
      world: this.world,
      hud: this.hud,
      depot: this.depot,
      say: (key, priority) => this.say(key, priority),
    });
    this.routing = new InputRouting(
      {
        bus: this.bus,
        session: this.session,
        world: this.world,
        hud: this.hud,
        copilotHud: this.copilot.hud,
        parentGate: this.parentGate,
        depot: this.depot,
        copilot: this.copilot.controller,
        mouse: this.copilot.mouse,
        touch: this.input.touch,
        audio: this.audio,
        overlay: this.overlay,
        simTimeMs: () => this.simTimeMs,
        copilotDevice: () => this.copilot.device,
        say: (keys, priority) => this.say(keys, priority),
        openDepot: (fade) => this.openDepot(fade),
        newSession: () => this.ending.restart(),
        callAdult: (timeMs) => this.parental.callAdult(timeMs),
      },
      params.autodrive,
    );
    this.debug = {
      seed: this.seed,
      timeScale: params.timeScale,
      bus: this.bus,
      renderer: this.renderer,
      input: this.input,
      world: this.world,
      audio: this.audio,
      quality: this.quality,
      session: this.session,
      save: this.save,
      copilot: this.copilot.controller,
      photos: this.photos,
      depot: this.depot,
      unlocks: this.surprises.unlocks,
      stickers: this.stickers,
      routing: this.routing,
      voiceLog: this.voice.log,
      simTimeMs: () => this.simTimeMs,
      musicTrack: () => this.sound.track,
      reactionCount: () => this.reactionCount,
    };

    this.offs.push(
      this.bus.on('action', (e) => this.routing.onAction(e)),
      // Manette de J1 perdue : `PlayerControls` (le copilote débranché n'arrête pas le train).
      this.bus.on('controller', (c) => this.overlay.pushController(c)),
      this.bus.on('whistle', (e) => {
        // 50 coups de sifflet cumulés : le sifflet canard (GDD §12).
        this.save.countWhistle();
        this.audio.playWhistle(this.world.trainConfig.loco, e.pitch, this.save.data.look.whistle);
        this.world.whistlePuff();
        const reactions = this.world.whistleAgents();
        this.reactionCount += reactions.length;
        if (reactions.length > 0) this.bus.emit('agentsReacted', { reactions });
      }),
      ...this.sound.listen(this.bus, () => this.world.locoPose),
      this.bus.on('junction', (n) => this.routing.onJunction(n)),
      this.bus.on('bufferStop', () => {
        this.audio.playBoing();
        this.world.bufferBoing();
        this.routing.bufferStop();
      }),
    );

    // Verrouillé (F5, PWA relancée) : l'écran du soir ; sinon le dépôt est l'écran titre.
    if (!this.parental.restoreLocked() && params.depot) this.openDepot(false);
    if (params.view) this.world.cameraView.show(params.view);
    if (params.freeze) this.advanceFrozen(params.freeze.advance);
    if (params.debug || import.meta.env.DEV) this.offs.push(installGameTestHook(this.debug));
    window.addEventListener('resize', this.onResize);
    this.timer.connect(document);
  }

  start(): void {
    // Lancé par « Jouer » (addendum 0.5) : le clic sur la page vaut activation, le son démarre.
    this.audio.unlock();
    this.renderer.setAnimationLoop(this.frame);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.onResize);
    for (const off of this.offs) off();
    this.input.dispose();
    this.controls.dispose();
    this.copilot.dispose();
    this.photos.dispose();
    this.surprises.dispose();
    this.stickers.dispose();
    this.fpsBadge.dispose();
    this.audio.dispose();
    this.voice.dispose();
    this.hud.dispose();
    this.parental.dispose();
    this.parentGate.dispose();
    this.overlay.dispose();
    this.save.flush();
    this.world.dispose();
    this.depotScene.dispose();
    this.depotWheels.dispose();
    this.stock.dispose();
    disposeToyMaterials();
    disposeRainbowStripes();
    disposeDriverGeometries();
    this.timer.dispose();
    this.renderer.dispose();
  }

  /**
   * Ouvre le dépôt (GDD §8.3) : le train s'arrête, on compose son train. Au démarrage, c'est
   * l'écran titre (sans fondu).
   */
  private openDepot(fade: boolean): void {
    this.goTo('depot', fade, () => {
      const speed = this.world.train.speedController;
      speed.stop();
      speed.forceNotch(0);
      this.world.weather.stop();
      this.hud.hideJunction();
      this.depot.open(this.world.trainConfig);
      this.hud.setDepot(true);
    });
  }

  /** Le train est sorti du hangar : on le sauvegarde et on repart avec lui sur la voie. */
  private leaveDepot(config: TrainConfig): void {
    this.save.saveTrain(config);
    this.goTo('world', true, () => {
      this.world.setTrain(config);
      this.world.cameraView.reset();
      this.quality.restart();
      this.routing.resetStarted();
      this.hud.setDepot(false);
    });
  }

  /** Change d'écran ; avec fondu crème, `run` quand l'écran est couvert, puis retour. */
  private goTo(screen: Screen, fade: boolean, run: () => void): void {
    if (fade) this.hud.setFaded(true);
    this.session.goTo(screen, fade, run);
  }

  private readonly frame = (timestamp: number): void => {
    this.timer.update(timestamp);
    // Scène figée (`?freeze=1`, captures) : plus rien n'avance, l'image est redessinée telle quelle.
    this.tick(this.params.freeze ? 0 : Math.min(this.timer.getDelta(), MAX_FRAME_SECONDS));
  };

  /**
   * Scène figée : la logique et les vues avancent de `seconds` en pas fixes, sans dessin. Même
   * nombre de pas sur toute machine, donc même image (référence visuelle, addendum 0.1.1 §A3).
   */
  private advanceFrozen(seconds: number): void {
    const frames = Math.round(seconds / STEP_SECONDS);
    for (let i = 0; i < frames; i++) this.tick(STEP_SECONDS, false);
  }

  /** Une image : pas logiques dus, vues, son, HUD ; puis le dessin (`draw`). */
  private tick(realDt: number, draw = true): void {
    const steps = this.clock.advance(realDt * this.params.timeScale);
    tickRainbowStripes(realDt);
    for (let i = 0; i < steps; i++) this.fixedUpdate();
    // Le clic vise ce que montrait l'image précédente : avant le rendu de celle-ci.
    this.routing.processClicks();
    this.updateSwitch(realDt);
    if (this.session.screen === 'depot') {
      // Le dépôt est éclairé de jour : pas de lueur de nuit aux fenêtres.
      setNightGlow(0);
      this.depot.update(realDt);
      if (draw) this.renderer.render(this.depotScene.scene, this.depotScene.camera);
    } else {
      // Menu parent ouvert : le monde est figé (pause).
      this.world.render(
        this.clock.alpha,
        this.parentGate.open ? 0 : realDt * this.params.timeScale,
      );
      if (draw) this.renderer.render(this.world.scene, this.world.camera);
    }
    // On ne mesure que sur la voie (le dépôt est une petite scène, le fondu un instant à part),
    // et jamais une scène figée (sa qualité est celle de `?quality=` ou du départ).
    const measuring = this.session.interactive && !this.params.freeze;
    if (measuring && this.quality.frame(realDt)) {
      this.applyQuality();
    }
    this.audio.updateAmbience(
      this.session.screen === 'depot' ? this.silence : this.world.ambience(),
    );
    this.voice.update();
    this.updateMusic(realDt);
    // Surprises : cinématique sur la voie seulement, de préférence quand la voix est libre.
    this.surprises.update(
      realDt,
      this.session.screen === 'world',
      !this.voice.busy,
      this.session.interactive,
    );
    this.stickers.update(realDt, this.session.interactive);
    this.updateHud();
    this.overlay.frame(realDt);
    this.fpsBadge.frame(realDt);
  }

  /** Dit une réplique (ou une suite) avec le prénom réglé dans le menu parent. */
  private say(keys: LineKey | readonly LineKey[], priority: Priority = 'normal'): boolean {
    return this.voice.say(keys, priority);
  }

  /**
   * Nouveau prénom (menu parent) : sauvegardé, puis l'album est recalculé ; la voix le dit
   * tout de suite, et les prochaines gares le porteront (GDD §13 M5).
   */
  private setPlayerName(name: string): void {
    this.save.setPlayerName(name);
    this.hud.setAlbum(this.save.album);
    this.world.renamed();
    this.say('hello', 'direct');
  }

  /** Ballon-lettre attrapé : sauvegarde, album du HUD, lettre qui vole jusqu'à sa case. */
  private onLetterCollected(
    letter: string,
    collected: Collected | null,
    sx: number,
    sy: number,
  ): void {
    if (collected) this.save.saveLetters();
    this.hud.setAlbum(this.save.album);
    this.hud.flyLetter(letter, sx, sy, collected, () => this.audio.playEdu('ding'));
  }

  /** Applique le niveau de qualité : résolution, densité du décor, ombre. */
  private applyQuality(): void {
    const q = this.quality.settings;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    this.world.setQuality(q.decor, q.shadows);
  }

  private updateSwitch(dt: number): void {
    if (this.session.updateFade(dt)) this.hud.setFaded(false);
  }

  /** `?autodrive` : cran 3 ; `=station` : arrêt à chaque gare (les stats : debug seulement). */
  private autoNotch(): Notch {
    if (!this.params.autodriveStation) return 3;
    const aheadS = this.world.stats().stationAheadS ?? -1;
    const visits = this.save.data.progress.stations;
    return this.stationDrive.notch(this.world.train.frontS, aheadS, visits);
  }

  private fixedUpdate(): void {
    this.input.update(this.simTimeMs);
    this.simTimeMs += STEP_SECONDS * 1000;
    this.parental.update();
    if (this.session.worldPaused) return;
    if (this.params.autodrive) this.world.train.speedController.forceNotch(this.autoNotch());
    const wasStopped = this.world.train.speedController.speed === 0;
    this.world.fixedUpdate(STEP_SECONDS);
    this.routing.step(STEP_SECONDS);
    this.ending.update(STEP_SECONDS);
    this.sound.trainStep(wasStopped, this.world.train, this.world.trainConfig.wagons.length);
  }

  /** Musique du moment et mixage (volumes du menu parent, musique baissée sous la voix). */
  private updateMusic(dt: number): void {
    this.sound.update(
      dt,
      this.session.screen === 'depot' ? 'depot' : this.session.ending ? 'sleep' : 'world',
      this.world.biome,
      this.world.cycle.nightness > 0.5,
      this.save.data.settings.volumes,
      this.voice.busy,
    );
  }

  private updateHud(): void {
    this.hud.setNotch(this.world.train.speedController.notch);
    this.hud.setWagonCount(this.world.trainConfig.wagons.length);
    this.hud.setStartVisible(
      this.session.startVisible(this.depot.choosingLoco, this.routing.started),
    );
    this.parental.updateHud();
    this.hud.setRemindersVisible(remindersVisible(this.simTimeMs, this.routing.lastActionMs));
    this.routing.updateIdle(this.session.idleAllowed);
    this.hud.setAccelerateHint(this.routing.bufferHint);
    // Bonus (retour de recette) : ↑/↓ pour le chapeau au dépôt, X = ce qu'on entendra.
    const inDepot = this.session.screen === 'depot';
    this.language.update(inDepot && !this.parentGate.open);
    this.hud.setHatHint(inDepot ? this.depot.hatHint : 'off');
    this.hud.setWhistleIcon(inDepot ? this.depot.nextWhistle : this.save.data.look.whistle);
    this.hud.setSoundLocked(this.audio.state !== 'running');
    this.controls.update(this.simTimeMs, this.session, this.routing.started, this.depot);
    this.copilot.updateHud(inDepot, this.simTimeMs / 1000);
  }

  private readonly onResize = (): void => {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.world.resize(window.innerWidth / window.innerHeight);
    this.depotScene.resize(window.innerWidth / window.innerHeight);
  };
}
