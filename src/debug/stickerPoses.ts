import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Group,
  type Material,
  type Texture,
} from 'three';
import { createStreakTexture } from '../life/events/ShootingStarEvent';
import { createBalloon, createToyCar } from '../models/eventProps';
import {
  BARRIER_PIVOT_Y,
  CROSSING_POSTS,
  createBarrierArm,
  createBridge,
  createCrossing,
  createCrossingLights,
  createTunnelMound,
  createTunnelPortals,
  createViaduct,
} from '../models/features';
import {
  createPlaneGeometry,
  createPropellerGeometry,
  PROPELLER_PIVOT,
} from '../models/meshes/plane';
import { PALETTE } from '../models/palette';
import { PartsBuilder } from '../models/PartsBuilder';
import {
  createStationArm,
  createStationBuilding,
  createStationFlag,
  createStationMaster,
  MASTER_ARM,
  STATION_LAYOUT,
} from '../models/station';
import { RainbowView } from '../sky/RainbowView';
import { moonFaceTexture } from '../sky/skyFaces';
import { rainTexture, snowTexture, sprinklesTexture } from '../sky/WeatherView';
import type { StickerId } from '../stickers/catalog';
import { FEATURE_LENGTH } from '../track/PieceCatalog';
import { TRACK_TOP_Y } from '../track/trackMesh';
import { PASTELS } from '../world/houseColors';
import { DIORAMA, FACING, friend, Kit, NIGHT, THREE_QUARTER, type StickerPose } from './stickerKit';
import { CANDY_POSES } from './stickerPosesCandy';
import { SEA_POSES } from './stickerPosesSea';

export type { StickerPose } from './stickerKit';

/** Les poses des 32 autocollants. */
const POSES: Readonly<Record<StickerId, (k: Kit) => StickerPose>> = {
  cow: friend('cow'),
  sheep: friend('sheep'),
  chicken: friend('chicken'),
  bird: friend('bird'),
  dog: friend('dog'),
  deer: friend('deer'),
  rabbit: friend('rabbit'),
  marmot: friend('marmot'),
  goat: friend('goat'),
  owl: friend('owl', [1, 0.25, -0.5]),
  pedestrian: friend('pedestrian', [1, 0.2, -0.6]),
  child: friend('child', [1, 0.2, -0.6]),
  farmer: friend('farmer', [1, 0.2, -0.6]),

  countryside: (k) => ({
    object: k.group(
      k.base(9),
      k.decor('barn', [-1.5, 0, -2.5], -0.3),
      k.decor('haystack', [3.5, 0, 1.5]),
      k.decor('roundTree', [-5, 0, 3]),
      k.decor('fence', [2, 0, 5.5], 0.2),
      k.decor('fence', [4.5, 0, 4.8], 0.2),
    ),
    toward: DIORAMA,
  }),
  forest: (k) => ({
    object: k.group(
      k.base(7),
      k.decor('pineTree', [-1.5, 0, -1.5], 0, 1.2),
      k.decor('pineTree', [2.5, 0, -2.5]),
      k.decor('roundTree', [-3.5, 0, 2.5], 0, 0.85),
      k.decor('mushroom', [2.5, 0, 2.5]),
      k.decor('mossRock', [0.5, 0, 3.8]),
    ),
    toward: DIORAMA,
  }),
  mountain: (k) => ({
    object: k.group(
      k.base(9, '#E9F0F2'),
      k.mesh(peak(), [-1, 0, -2]),
      k.decor('snowPine', [4, 0, 2]),
      k.decor('snowPine', [-5, 0, 3.5], 0, 0.8),
      k.decor('chalet', [1, 0, 4], -0.4, 0.8),
    ),
    toward: DIORAMA,
  }),
  city: (k) => ({
    object: k.group(
      k.base(8, '#C9CDD3'),
      k.decor('tallBuilding', [-2, 0, -2.5], 0, 1, PASTELS[1]),
      k.decor('building', [3, 0, -1], 0, 1, PASTELS[0]),
      k.decor('lamppost', [-3, 0, 4]),
      k.decor('lamppost', [3.5, 0, 4.5]),
    ),
    toward: DIORAMA,
  }),
  station: (k) => ({ object: station(k), toward: [0.7, 0.4, 1] }),
  bridge: (k) => ({
    object: k.group(
      k.mesh(createBridge()),
      k.track(-1, FEATURE_LENGTH.bridge + 1),
      k.mesh(water(FEATURE_LENGTH.bridge), [FEATURE_LENGTH.bridge / 2, -2.6, 0]),
    ),
    toward: [0.8, 0.45, -1],
  }),
  viaduct: (k) => ({
    object: k.group(k.mesh(createViaduct()), k.track(-1, FEATURE_LENGTH.viaduct + 1)),
    toward: [0.5, 0.3, -1],
  }),
  tunnel: (k) => ({
    object: k.group(
      k.mesh(createTunnelPortals()),
      k.mesh(createTunnelMound(), [0, 0, 0], 0, 1, mound()),
      k.track(-6, FEATURE_LENGTH.tunnel),
    ),
    toward: [1, 0.4, -0.55],
  }),
  crossing: (k) => ({ object: crossing(k), toward: [0.3, 0.38, -1] }),

  balloon: (k) => ({ object: k.mesh(createBalloon(0)), toward: [1, 0.1, -0.6] }),
  plane: (k) => ({
    object: k.group(
      k.mesh(createPlaneGeometry()),
      k.mesh(createPropellerGeometry(), PROPELLER_PIVOT),
    ),
    toward: [0.6, 0.45, -1],
  }),
  herd: (k) => ({
    object: k.group(
      k.animal('cow', [0.9, 0, 0.7]),
      k.animal('cow', [-0.4, 0, -0.9], 0.3),
      k.animal('cow', [-1.3, 0, 1], -0.25),
    ),
    toward: THREE_QUARTER,
  }),
  convoy: (k) => ({
    object: k.group(
      k.mesh(createToyCar(PALETTE.tomato), [3.2, 0, 0]),
      k.mesh(createToyCar(PALETTE.sky)),
      k.mesh(createToyCar(PALETTE.sun), [-3.2, 0, 0]),
    ),
    toward: [1, 0.5, -1],
  }),
  cowOnTrack: (k) => ({
    object: k.group(k.track(-2.2, 2.2), k.animal('cow', [0, TRACK_TOP_Y, 0], Math.PI / 2)),
    toward: [0.9, 0.5, -1],
  }),
  shootingStar: (k) => ({
    object: k.group(
      k.flat(createStreakTexture(), 9, 1, [0, 0, 0], -0.4),
      k.star(1.05, [4.1, -1.75, 0.1]),
      ...k.stars(
        [
          [-3.6, 2.6, 0],
          [3, 2.8, 0],
          [-2.5, -2.8, 0],
          [3.8, -1, 0],
        ],
        0.16,
      ),
    ),
    toward: FACING,
    disc: NIGHT,
  }),
  night: (k) => ({
    object: k.group(
      k.flat(moonFaceTexture(false), 6, 6, [0, 0, 0]),
      ...k.stars(
        [
          [-3.4, 2.4, 0],
          [3.2, 3, 0],
          [3.6, -1.6, 0],
          [-3, -2.6, 0],
        ],
        0.26,
      ),
    ),
    toward: FACING,
    disc: NIGHT,
  }),
  rain: (k) => ({
    object: shower(k, rainTexture(), '#E6EBF2', 0.75, 1.7),
    toward: FACING,
    disc: '#5F86B8',
  }),
  snow: (k) => ({
    object: shower(k, snowTexture(), '#FFFFFF', 0.85, 0.85),
    toward: FACING,
    disc: '#7FA6D6',
  }),
  rainbow: (k) => ({
    object: rainbow(k),
    toward: FACING,
    disc: PALETTE.skyBackground,
    fill: 0.95,
  }),

  desert: (k) => ({
    object: k.group(
      k.base(7, SAND),
      k.decor('pyramid', [-3.0, 0, 1.4], 0.3, 0.38),
      k.decor('cactus', [0.2, 0, -3.5], 0.2, 1.3),
      k.decor('tent', [1.8, 0, 2.3], 1.15, 0.95),
      k.decor('smallCactus', [2.8, 0, -3.4], 0, 1.15),
    ),
    toward: DIORAMA,
  }),
  camel: friend('camel'),
  fennec: friend('fennec'),
  oasis: (k) => ({
    object: k.group(k.base(6.5, SAND), k.decor('oasis', [0, 0.1, 0], 0.6, 0.85)),
    toward: DIORAMA,
  }),
  ...SEA_POSES,
  ...CANDY_POSES,
  // Les vermicelles tombent d'un nuage rose (Bonbons, addendum 0.4 jalon E).
  sprinkles: (k) => ({
    object: shower(k, sprinklesTexture(), '#FFD3EA', 1.6, 1.6),
    toward: FACING,
    disc: '#F29BCB',
  }),
};

/** Dessus du socle des dioramas du désert. */
const SAND = '#F0B45E';

/** Le sujet de cet autocollant, prêt à photographier. */
export function stickerPose(id: StickerId, wood: Material): StickerPose {
  return POSES[id](new Kit(wood));
}

/** Pic enneigé de la page « lieux » (le jeu n'a pas de montagne isolée). */
function peak(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new ConeGeometry(5, 8, 7), '#8E98A6', { position: [0, 4, 0] });
  b.add(new ConeGeometry(2.25, 3.4, 7), PALETTE.white, { position: [0, 6.35, 0] });
  return b.build();
}

/** La rivière sous le pont. */
function water(length: number): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(1, 1, 0.2, 32), '#5AA9E6', { scale: [length / 2, 1, 2.2] });
  return b.build();
}

/** La butte du tunnel a son matériau (couleurs de sommets, facettes). */
function mound(): Material {
  return new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
}

/** La gare : le bâtiment, le chef de gare au drapeau levé. */
function station(k: Kit): Group {
  const L = STATION_LAYOUT;
  const master = k.mesh(createStationMaster(), [2.6, 0, L.buildingFront + 1.4], -Math.PI / 2);
  const arm = k.mesh(createStationArm(), MASTER_ARM.shoulder);
  arm.rotation.x = -2.3;
  arm.add(k.mesh(createStationFlag(), [0, -MASTER_ARM.length, 0]));
  master.add(arm);
  return k.group(k.mesh(createStationBuilding(false, PALETTE.tomato)), master);
}

/** Le passage à niveau : barrières baissées, feux rouges allumés. */
function crossing(k: Kit): Group {
  const L = FEATURE_LENGTH.crossing;
  const road = new PartsBuilder();
  road.add(new BoxGeometry(4.8, 0.1, 9), '#8D9099', { position: [L / 2, 0.02, 0] });
  const group = k.group(
    k.mesh(road.build()),
    k.mesh(createCrossing()),
    k.track(0, L),
    k.mesh(createCrossingLights(), [0, 0, 0], 0, 1, new MeshBasicMaterial({ color: '#FF3B30' })),
  );
  CROSSING_POSTS.forEach(([x, z], i) => {
    const pivot = k.group(k.mesh(createBarrierArm()));
    pivot.position.set(x, BARRIER_PIVOT_Y, z);
    pivot.rotation.y = i === 0 ? 0 : Math.PI;
    group.add(pivot);
  });
  return group;
}

/** Nuage d'averse et ses gouttes (ou ses flocons). */
function shower(k: Kit, drop: Texture, tint: string, w: number, h: number): Group {
  const group = k.group(k.cloud(8, [0, 0.4, 0], tint));
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - (row % 2); i++) {
      const x = -2.7 + i * 1.8 + (row % 2) * 0.9;
      group.add(k.sprite(drop, w, h, [x, -0.6 - row * 1.3, 0.2]));
    }
  }
  return group;
}

/** L'arche du copilote, un petit nuage à chaque pied. */
function rainbow(k: Kit): Group {
  const arch = new RainbowView().mesh;
  arch.material.opacity = 1;
  arch.visible = true;
  arch.scale.setScalar(4);
  return k.group(arch, k.cloud(2.2, [-3.4, -0.3, 0.3]), k.cloud(2.2, [3.4, -0.3, 0.3]));
}
