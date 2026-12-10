import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { setNightGlow, toyMaterials } from '../models/toyMaterials';
import { isStickerId, STICKERS, type StickerId } from '../stickers/catalog';
import { frameToward } from './galleryShots';
import { dieCut } from './stickerCut';
import { stickerPose } from './stickerPoses';

/** Ce que le script `npm run stickers` pilote (`window.__stickerStudio`). */
export interface StickerStudioHook {
  readonly ids: readonly StickerId[];
  /**
   * Photographie le sujet et le découpe : une image WebP (data URL) de `size` px de côté.
   * `toward` remplace l'angle de la pose (vue de face d'un animal : `[1, 0.15, 0]`).
   */
  render(id: string, size: number, toward?: readonly [number, number, number]): string;
}

declare global {
  interface Window {
    __stickerStudio?: StickerStudioHook;
  }
}

/** Rendu sur-échantillonné, réduit ensuite à la taille de l'autocollant. */
const RENDER_SIZE = 768;

function dispose(object: Object3D): void {
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
  });
}

/**
 * Studio de pose des autocollants (`?scene=stickers`, en développement seulement) : chaque
 * sujet est un vrai modèle du jeu, photographié en lumière de jour sur fond transparent, puis
 * découpé (`stickerCut`). Les images sont écrites dans `public/stickers/` par le script.
 */
export function startStickerStudio(canvas: HTMLCanvasElement): void {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(RENDER_SIZE, RENDER_SIZE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 2000);
  const sky = new HemisphereLight('#FFF4DC', '#9C8F80', 2.1);
  const sun = new DirectionalLight('#FFE7C2', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sky, sun, sun.target);
  setNightGlow(0);
  const wood = toyMaterials().paintedWood;

  window.__stickerStudio = {
    ids: STICKERS,
    render(id, size, toward) {
      if (!isStickerId(id)) throw new Error(`studio : autocollant inconnu « ${id} »`);
      const pose = stickerPose(id, wood);
      scene.add(pose.object);
      const box = new Box3().setFromObject(pose.object);
      frameToward(box, toward ?? pose.toward, camera);
      // Le soleil suit le sujet (ombre portée sur le socle, quelle que soit sa taille).
      const radius = box.getSize(sun.position).length() / 2;
      box.getCenter(sun.target.position);
      sun.position
        .set(0.6, 1, -0.5)
        .multiplyScalar(radius * 2)
        .add(sun.target.position);
      Object.assign(sun.shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        far: radius * 5,
      });
      sun.shadow.camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const { disc, fill } = pose;
      const cut = dieCut(canvas, {
        size,
        ...(disc ? { disc } : {}),
        ...(fill ? { fill } : {}),
      });
      scene.remove(pose.object);
      dispose(pose.object);
      return cut.toDataURL('image/webp', 0.9);
    },
  };
}
