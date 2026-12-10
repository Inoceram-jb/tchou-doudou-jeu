import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { createRenderer } from '../core/Renderer';
import { FloatingOrigin } from '../core/FloatingOrigin';
import { createAnimalGeometry } from '../models/animals';
import { createCakeMound } from '../models/cakeMound';
import { createDecorGeometry } from '../models/decor';
import { CANDY_DECOR_KINDS } from '../models/decorCandy';
import { RollingStock } from '../models/RollingStock';
import { createSantaSleigh } from '../models/santaSleigh';
import { createDolphin } from '../models/seaLife';
import { createWheelGeometry, type EyeSpot } from '../models/vehicles';
import { setNightGlow, toyMaterials } from '../models/toyMaterials';
import { TOY_BALLOON_RADIUS } from '../models/wagonProps';
import type { HatId } from '../save/schema';
import { HEADLIGHT_MOUNT, HeadlightView } from '../sky/HeadlightView';
import { TRACK_TOP_Y } from '../track/trackMesh';
import { DEFAULT_WAGON_COLOR, LOCO_IDS, WAGON_KINDS } from '../train/catalog';
import { newVehiclePose } from '../train/Consist';
import { TrainView } from '../train/TrainView';
import { createUmbrellaCarrier } from './galleryPeople';
import { GALLERY_SHOTS, frameShot, shotSubject, type GalleryShot } from './galleryShots';

/** Ce que l'outil de capture lit et pilote (`window.__gallery`). */
export interface GalleryHook {
  readonly items: readonly string[];
  readonly shots: readonly GalleryShot[];
  /** Montre un modèle sous une prise ; l'image suivante le dessine. */
  show(item: string, shot: GalleryShot): void;
}

declare global {
  interface Window {
    __gallery?: GalleryHook;
  }
}

interface Entry {
  readonly id: string;
  /** Ce qu'on montre, et la boîte à cadrer (repère du monde). */
  readonly object: Object3D;
  readonly box: Box3;
  /** Les yeux d'une loco (gros plan de la face). */
  readonly eyes: EyeSpot | undefined;
  readonly headlight: HeadlightView | null;
}

/**
 * Galerie des modèles (`?scene=gallery`, en développement seulement) : chaque loco, chaque
 * wagon, puis le piéton et l'enfant sous leur parapluie (addendum 0.3 §5), sur fond neutre, en
 * lumière de jour, posés au centre (repère du modèle = repère du monde). Le phare des locos est placé comme sur la voie (V0.1 : l'ampoule cachait la bouche).
 * `hat` (`?hat=`) : les locos ont leur conducteur, avec ce chapeau.
 */
export function startGallery(canvas: HTMLCanvasElement, hat: HatId | null = null): void {
  const renderer = createRenderer(canvas);
  const scene = new Scene();
  scene.background = new Color('#DDE1E6');
  const camera = new PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 200);

  const sky = new HemisphereLight('#FFF4DC', '#9C8F80', 2.1);
  const sun = new DirectionalLight('#FFE7C2', 2.4);
  sun.position.set(8, 14, -10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, far: 40 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sky, sun);
  setNightGlow(0);

  const stock = new RollingStock();
  const wheels = createWheelGeometry();
  const material = toyMaterials().paintedWood;
  const dressed = toyMaterials().dressedWood;
  const origin = new FloatingOrigin();
  const pose = newVehiclePose();
  // Caisse posée à l'origine : son repère local est celui du monde (cadrage sur sa boîte).
  pose.y = -TRACK_TOP_Y;
  const nose = new Vector3();

  const vehicles: Entry[] = [
    ...LOCO_IDS.map((id) => ({ id: `loco-${id}`, model: stock.loco(id), letter: undefined })),
    ...WAGON_KINDS.map((kind) => ({
      id: `wagon-${kind}`,
      model: stock.wagon(kind, DEFAULT_WAGON_COLOR),
      letter: kind === 'letters' ? 'A' : undefined,
    })),
  ].map(({ id, model, letter }) => {
    const view = new TrainView([model], [letter], wheels, material, origin, dressed);
    view.update([pose], 0, 0);
    view.group.visible = false;
    scene.add(view.group);
    let headlight: HeadlightView | null = null;
    if (id.startsWith('loco-')) {
      if (hat) view.setHat(hat);
      headlight = new HeadlightView();
      view.locoPoint(model.length / 2 + HEADLIGHT_MOUNT.ahead, HEADLIGHT_MOUNT.height, 0, nose);
      headlight.group.position.copy(nose);
      headlight.update(false, true, 0);
      headlight.group.visible = false;
      scene.add(headlight.group);
    }
    model.geometry.computeBoundingBox();
    const box = (model.geometry.boundingBox as Box3).clone();
    // Les ballons du wagon de jouets, à part de la carrosserie : dans le cadre aussi.
    const top = TOY_BALLOON_RADIUS * 1.15;
    for (const b of model.balloons ?? []) box.expandByPoint(new Vector3(b.x, b.y + top, b.z));
    return { id, object: view.group, box, eyes: model.eyes, headlight };
  });
  // Après les véhicules (la référence visuelle montre le premier) : les porteurs de parapluie.
  const people: Entry[] = (['pedestrian', 'child'] as const).map((kind) => {
    const { group, box } = createUmbrellaCarrier(kind, material, toyMaterials().dressedWood);
    group.visible = false;
    scene.add(group);
    return { id: `umbrella-${kind}`, object: group, box, eyes: undefined, headlight: null };
  });
  // Puis les habitants de la mer (addendum 0.4, jalon D), le décor et le gâteau des Bonbons
  // (jalon E) : leurs vues de face.
  const models: readonly (readonly [string, BufferGeometry])[] = [
    ['sea-boat', createAnimalGeometry('boat')],
    ['sea-gull', createAnimalGeometry('gull')],
    ['sea-dolphin', createDolphin()],
    ...CANDY_DECOR_KINDS.map((kind) => [`candy-${kind}`, createDecorGeometry(kind)] as const),
    ['candy-cake', createCakeMound()],
    ['candy-gummyBear', createAnimalGeometry('gummyBear')],
    // Le Père Noël (addendum 0.8.1, B) : la silhouette du ciel de nuit, vue en lumière de jour.
    ['sky-santa', createSantaSleigh()],
  ];
  const props: Entry[] = models.map(([id, geometry]) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    geometry.computeBoundingBox();
    const box = (geometry.boundingBox as Box3).clone();
    return { id, object: mesh, box, eyes: undefined, headlight: null };
  });
  const entries = [...vehicles, ...people, ...props];

  window.__gallery = {
    items: entries.map((e) => e.id),
    shots: GALLERY_SHOTS,
    show(item, shot) {
      const shown = entries.find((e) => e.id === item);
      if (!shown) throw new Error(`galerie : modèle inconnu « ${item} »`);
      for (const e of entries) {
        e.object.visible = e === shown;
        if (e.headlight) e.headlight.group.visible = e === shown;
      }
      frameShot(shotSubject(shown.box, shown.eyes, shot), shot, camera);
    },
  };
  window.__gallery.show(entries[0]!.id, 'front');

  const resize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  renderer.setAnimationLoop(() => renderer.render(scene, camera));
}
