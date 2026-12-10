import type { WebGLRenderer } from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { CopilotController } from '../copilot/CopilotController';
import type { GameBus } from '../core/events';
import type { InputRouting } from '../core/InputRouting';
import type { DepotController } from '../depot/DepotController';
import type { ActionEvent } from '../input/actions';
import type { InputSystem } from '../input/InputSystem';
import type { Photos } from '../photo/Photos';
import type { SaveSync } from '../save/SaveSync';
import type { SessionStateMachine } from '../session/SessionStateMachine';
import { cachedTextureCount } from '../ui/emojiTexture';
import type { Unlocks } from '../unlocks/Unlocks';
import type { Stickers } from '../stickers/Stickers';
import type { World } from '../world/World';
import type { AdaptiveQuality } from './AdaptiveQuality';
import type { DebugInfo } from './DebugOverlay';
import { installTestHook } from './testHook';

const TEST_LOG_SIZE = 50;

/** Ce que l'overlay de debug et le crochet des e2e lisent du jeu. */
export interface GameDebugSource {
  readonly seed: number;
  readonly timeScale: number;
  readonly bus: GameBus;
  readonly renderer: WebGLRenderer;
  readonly input: InputSystem;
  readonly world: World;
  readonly audio: AudioManager;
  readonly quality: AdaptiveQuality;
  readonly session: SessionStateMachine;
  readonly save: SaveSync;
  readonly copilot: CopilotController;
  readonly photos: Photos;
  readonly depot: DepotController;
  readonly unlocks: Unlocks;
  readonly stickers: Stickers;
  readonly routing: InputRouting;
  /** Répliques demandées (clés), tenues par le jeu. */
  readonly voiceLog: string[];
  simTimeMs(): number;
  musicTrack(): string | null;
  /** Agents ayant réagi au sifflet depuis le début. */
  reactionCount(): number;
}

/** Overlay de debug : seed, rendu, manettes, train, voie, heure, qualité. */
export function debugInfo(g: GameDebugSource): DebugInfo {
  const { render, memory } = g.renderer.info;
  const slots = g.input.slots;
  const connected = [...g.input.gamepads.connected].join(',') || 'aucune';
  const p1 = slots.p1PadIndex ?? (slots.isP1Lost ? 'perdue' : 'non attribuée');
  const p2 =
    slots.copilot === 'off'
      ? 'désactivé'
      : slots.copilot === 'keyboard'
        ? 'pavé num. + souris'
        : (slots.p2PadIndex ?? 'en attente');
  const train = g.world.train;
  const w = g.world.stats();
  return {
    seed: g.seed,
    timeScale: g.timeScale,
    drawCalls: render.calls,
    triangles: render.triangles,
    geometries: memory.geometries,
    textures: memory.textures,
    pads: `branchées : ${connected}   J1 : ${p1}   J2 : ${p2}   commandes ${g.input.controlMode}`,
    extra: [
      `train s ${train.frontS.toFixed(1)} m   v ${train.speedController.speed.toFixed(1)} m/s   cran ${train.speedController.notch}`,
      `voie ${w.segments} segments / ${w.trackBatches} lots   décor ${w.decorInstances}   pièces ${w.features}   fumée ${w.particles}`,
      `biome ${g.world.biome}   chunks ${w.chunks} (+${w.chunkQueue} en file)`,
      `origine ${w.originX}, ${w.originZ}   son ${g.audio.state}   stockage ${g.save.persistence}`,
      `heure ${g.world.cycle.phase} ${Math.floor(g.world.cycle.time)} s / 600   nuit ${g.world.cycle.nightness.toFixed(2)}`,
      `qualité ${g.quality.level} (${g.quality.fps.toFixed(0)} i/s)   agents ${w.agents}`,
    ],
  };
}

/** `window.__tchou` (dev ou `?debug`) ; renvoie de quoi se désabonner du bus. */
export function installGameTestHook(g: GameDebugSource): () => void {
  const actions: ActionEvent[] = [];
  const off = g.bus.on('action', (e) => {
    actions.push(e);
    if (actions.length > TEST_LOG_SIZE) actions.shift();
  });
  installTestHook({
    ready: true,
    seed: g.seed,
    actions,
    sampleDistinctColors: () => sampleDistinctColors(g),
    trainConfig: () => g.world.trainConfig,
    voice: g.voiceLog,
    touches: g.routing.touchLog,
    copilot: () => ({
      device: g.save.copilotDevice,
      present: g.input.slots.p2Present,
      p2Pad: g.input.slots.p2PadIndex,
      status: g.copilot.status(g.simTimeMs() / 1000).map((s) => ({ ...s })),
    }),
    photos: () => ({
      taken: g.photos.taken,
      stored: g.photos.store.count,
      persistent: g.photos.store.persistent,
    }),
    lastPhoto: async () => {
      const [newest] = await g.photos.store.list();
      return newest ? base64(newest.blob) : null;
    },
    music: () => g.musicTrack(),
    audio: () => g.audio.state,
    unlocked: () => g.unlocks.list(),
    surprise: () => g.unlocks.showing,
    stickers: () => g.stickers.book.list(),
    stickerToast: () => g.stickers.showing,
    session: () => g.session.phase,
    screen: () => g.session.screen,
    sessionState: () => g.session.state,
    screenTarget: (kind) =>
      g.world.worldTouch.debugScreenTarget(kind, (x, y) => {
        // Pas sous une pastille du HUD copilote (elle prendrait le clic).
        const canvas = g.renderer.domElement;
        const r = canvas.getBoundingClientRect();
        const cx = r.left + ((x + 1) / 2) * r.width;
        const cy = r.top + ((1 - y) / 2) * r.height;
        return document.elementFromPoint(cx, cy) === canvas;
      }),
    depotPoint: (target) => g.depot.debugPoint(target),
    stations: () => g.world.stationSigns(),
    album: () => ({
      name: [...g.save.album.nameSlots],
      filled: g.save.album.nameFilled,
      rest: g.save.album.save().alphabet,
    }),
    state: () => {
      const train = g.world.train;
      const { memory, render } = g.renderer.info;
      return {
        ...g.world.stats(),
        depotOpen: g.session.screen === 'depot' ? 1 : 0,
        depotStep: g.depot.debugState.step,
        depotLoco: g.depot.debugState.loco,
        depotShelf: g.depot.debugState.shelf,
        depotAlbum: g.depot.debugState.album,
        depotWagons: g.depot.debugState.wagons,
        frontS: train.frontS,
        tailS: train.tailS,
        speed: train.speedController.speed,
        notch: train.speedController.notch,
        simSeconds: g.simTimeMs() / 1000,
        // Mesures sur les appareils (addendum 0.8, `scripts/android.ts`).
        soundRunning: g.audio.state === 'running' ? 1 : 0,
        storagePersisted: g.save.persistence === 'persisted' ? 1 : 0,
        touchMode: g.input.controlMode === 'touch' ? 1 : 0,
        geometries: memory.geometries,
        textures: memory.textures,
        // Lettres et emojis en cache (ajoutés à leur premier usage, bornés par l'alphabet).
        cachedTextures: cachedTextureCount(),
        drawCalls: render.calls,
        triangles: render.triangles,
        quality: g.quality.level,
        reactions: g.reactionCount(),
      };
    },
  });
  return off;
}

/** Contenu d'un fichier en base64 (pour le sortir de la page : `scripts/capture.ts --photo`). */
async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text);
}

/** Couleurs distinctes sur une grille de 7 × 7 points de l'image de la voie (e2e). */
function sampleDistinctColors(g: GameDebugSource): number {
  g.renderer.render(g.world.scene, g.world.camera);
  const gl = g.renderer.getContext();
  const pixel = new Uint8Array(4);
  const colors = new Set<string>();
  for (let i = 1; i < 8; i++) {
    for (let j = 1; j < 8; j++) {
      const x = Math.floor((gl.drawingBufferWidth * i) / 8);
      const y = Math.floor((gl.drawingBufferHeight * j) / 8);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      colors.add(`${pixel[0]},${pixel[1]},${pixel[2]}`);
    }
  }
  return colors.size;
}
