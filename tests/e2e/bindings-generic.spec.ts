import { expect, test } from '@playwright/test';
import {
  actionCount,
  captureButton,
  closeBindings,
  installFakePad,
  openBindings,
  openGame,
  pressedSince,
  state,
  tapPad,
  watchErrors,
  type FakePadSpec,
} from './support';

/**
 * Jalon C2 (addendum 0.2 §7), critère : une manette générique inconnue devient jouable par la
 * seule configuration. Celle-ci est non standard (vendor:product jamais relevé) et sans axe
 * « hat » : le jeu suppose l'ordre DirectInput (0 haut, 1 droite, 2 bas, 3 gauche) et lit la
 * croix sur les axes 0 et 1. Or ses boutons de face sont dans l'ordre standard et sa croix en
 * boutons 12 à 15 (que la disposition supposée ne nomme pas : BTN12…) ; sans réglage, le bouton
 * du bas change de vue et la croix ne fait rien.
 */
const UNKNOWN_PAD: FakePadSpec = {
  id: 'Manette USB inconnue (Vendor: 1234 Product: 5678)',
  mapping: '',
  buttons: 16,
  axes: [0, 0, 0, 0],
};
const DRIVE: readonly (readonly [string, number])[] = [
  ['ACCELERATE', 0],
  ['BRAKE', 1],
  ['WHISTLE', 2],
  ['CAMERA', 3],
  ['JUNCTION_LEFT', 14],
  ['JUNCTION_RIGHT', 15],
  ['LIGHTS_ON', 12],
  ['LIGHTS_OFF', 13],
];

test('une manette générique inconnue devient jouable par la seule configuration', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page, UNKNOWN_PAD);
  await openGame(page, 'seed=7&quality=0&nodepot');
  let from = await actionCount(page);
  await tapPad(page, 0); // Le bouton du bas : supposé « haut », il change de vue.
  await tapPad(page, 14); // La croix, à gauche : rien.
  expect(await pressedSince(page, from)).toEqual(['CAMERA']);
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'generic');

  await openBindings(page);
  for (const [action, button] of DRIVE) await captureButton(page, action, button);
  await closeBindings(page);
  from = await actionCount(page);
  for (const [, button] of DRIVE) await tapPad(page, button);
  expect(await pressedSince(page, from)).toEqual(DRIVE.map(([action]) => action));
  expect((await state(page)).notch).toBe(0); // Un cran, puis freiné.
  expect(errors).toEqual([]);
});
