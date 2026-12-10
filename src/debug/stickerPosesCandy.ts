import { DIORAMA, friend, type Kit, type StickerPose } from './stickerKit';

/** Dessus du socle des dioramas des Bonbons : le rose du damier. */
const PINK = '#FFB0D0';
/** Tournés vers la caméra du diorama : une façade (+X), et le disque d'une sucette (+Z). */
const FRONT_TO_CAMERA = 0.83;
const DISC_TO_CAMERA = 2.41;

/** Autocollants du pays des Bonbons (addendum 0.4, jalon E). */
export const CANDY_POSES = {
  candy: (k: Kit): StickerPose => {
    const bear = k.animal('gummyBear', [1.6, 0, -2.6], FRONT_TO_CAMERA);
    bear.scale.setScalar(1.6);
    return {
      object: k.group(
        k.base(7, PINK),
        k.decor('gingerbread', [-2.2, 0, 1.6], FRONT_TO_CAMERA, 0.8),
        k.decor('swirlLollipop', [2.6, 0, 2.6], DISC_TO_CAMERA, 0.85),
        k.decor('peppermint', [-3.6, 0, -2.4], DISC_TO_CAMERA, 0.6),
        k.decor('gumdrops', [3.8, 0, -0.6], 0, 0.8),
        bear,
      ),
      toward: DIORAMA,
    };
  },
  gummyBear: friend('gummyBear', [1, 0.25, -0.6]),
  caramelPond: (k: Kit): StickerPose => ({
    object: k.group(k.base(6.5, PINK), k.decor('caramelPond', [0, 0.1, 0], 0.65, 0.85)),
    toward: DIORAMA,
  }),
};
