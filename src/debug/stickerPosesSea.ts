import { BoxGeometry, CylinderGeometry, type BufferGeometry } from 'three';
import { createLighthouse } from '../models/harbour';
import { createDolphin } from '../models/seaLife';
import { PALETTE } from '../models/palette';
import { PartsBuilder } from '../models/PartsBuilder';
import { createSeaBridge } from '../models/seaBridge';
import { DIORAMA, friend, type Kit, type StickerPose } from './stickerKit';

/** La mer des autocollants, et son île : du sable pâle, de l'herbe (dessus à `height` + 0,13). */
const SEA = '#3FA6E0';
const BEACH = '#F3DC92';
function island(radius: number, height = 0.5): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(radius - 0.3, radius, height, 32), BEACH, {
    position: [0, height / 2 - 0.05, 0],
  });
  b.add(new CylinderGeometry(radius - 1, radius - 0.6, 0.18, 32), PALETTE.grass, {
    position: [0, height + 0.04, 0],
  });
  return b.build();
}

/** Un bout de jetée de pierre, vers le phare (le vrai port fait 48 m). */
function jettyStub(length: number): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new BoxGeometry(3.6, 1.6, length), '#D8CDB8', { position: [0, -0.74, -length / 2] });
  return b.build();
}

/** Autocollants de la mer (addendum 0.4, jalons C et D). */
export const SEA_POSES = {
  sea: (k: Kit): StickerPose => ({
    object: k.group(
      k.base(7, SEA),
      k.mesh(island(3.4)),
      k.decor('palm', [-0.6, 0.55, -0.4], 0.4, 0.9),
      k.decor('bush', [1.3, 0.55, 0.9], 0, 0.8),
    ),
    toward: DIORAMA,
  }),
  // Un pont court entre deux îlots (le vrai fait 48 m : trop long pour une vignette).
  seaBridge: (k: Kit): StickerPose => {
    const sea = k.base(12.4, SEA);
    sea.position.y = -1.4;
    return {
      object: k.group(
        sea,
        k.mesh(island(2.9, 1.5), [-9.2, -1.65, 0]),
        k.mesh(island(2.9, 1.5), [9.2, -1.65, 0]),
        k.mesh(createSeaBridge(16, 1.6), [-8, 0, 0]),
        k.track(-11, 11),
      ),
      toward: [0.55, 0.5, -1],
    };
  },
  // Le bateau rouge sur un rond de mer (la coque plonge sous la surface).
  boat: (k: Kit): StickerPose => ({
    object: k.group(k.base(2.4, SEA), friend('boat')(k).object),
    toward: [1, 0.45, -0.9],
  }),
  // La mouette qui plane, vue de trois quarts avant et un peu d'en dessous : ses ailes tendues.
  gull: (k: Kit): StickerPose => ({
    object: friend('gull')(k).object,
    toward: [1, -0.3, -0.55],
    disc: PALETTE.skyBackground,
    fill: 0.85,
  }),
  // Un dauphin en plein saut au-dessus d'un rond de mer, le nez vers le ciel.
  dolphin: (k: Kit): StickerPose => {
    const dolphin = k.mesh(createDolphin(), [0, 1.2, 0], 0, 1.4);
    dolphin.rotation.z = 0.45;
    return { object: k.group(k.base(1.9, SEA), dolphin), toward: [0.75, 0.25, -1] };
  },
  // Le phare au bout de sa jetée, dans la mer.
  harbour: (k: Kit): StickerPose => {
    const sea = k.base(7, SEA);
    sea.position.y = -1.4;
    return {
      object: k.group(sea, k.mesh(jettyStub(5), [0, 0, -2.6]), k.mesh(createLighthouse())),
      toward: [1, 0.35, -0.9],
    };
  },
};
