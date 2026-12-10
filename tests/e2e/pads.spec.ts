import { expect, test, type Page } from '@playwright/test';
import type { ProbePosition } from '../../src/debug/padProbe';
import {
  fixturePad,
  fixturePress,
  installFakePad,
  openGame,
  PAD,
  padFixture,
  state,
  tapPad,
  waitSim,
  watchErrors,
} from './support';

/**
 * Jalon C1 (addendum 0.2 §6) : les manettes de test, simulées d'après les relevés de la sonde
 * (id, mapping, nombre de boutons et d'axes, appui de chaque position). Le critère « conduire
 * une partie avec chacune de ces manettes » passe à la recette.
 */

/** Actions de J1 appuyées (sans les répétitions d'un bouton tenu). */
const pressed = (page: Page) =>
  page.evaluate(() =>
    window
      .__tchou!.actions.filter((a) => a.slot === 'P1' && a.phase === 'press')
      .map((a) => a.action),
  );

/** Chaque position que l'enfant utilise, et l'action qu'elle donne (GDD §3.1). */
const DRIVE: readonly (readonly [ProbePosition, string])[] = [
  ['bottom', 'ACCELERATE'],
  ['right', 'BRAKE'],
  ['left', 'WHISTLE'],
  ['top', 'CAMERA'],
  ['dpadLeft', 'JUNCTION_LEFT'],
  ['dpadRight', 'JUNCTION_RIGHT'],
  ['dpadUp', 'LIGHTS_ON'],
  ['dpadDown', 'LIGHTS_OFF'],
];

/** Symbole affiché à chaque position du panneau des touches : bas, droite, gauche, haut. */
const panelSymbols = (page: Page) =>
  Promise.all(
    ['A', 'B', 'X', 'Y'].map((p) =>
      page.getByTestId('hud-buttons').locator(`[data-position="${p}"]`).getAttribute('data-symbol'),
    ),
  );

test('DualShock 3 en J1 : le HUD montre ✕ ○ □ △ à leur place, et ✕ pour partir', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const fixture = padFixture('ps3-gamepad');
  await installFakePad(page, fixturePad(fixture));
  await openGame(page, 'seed=7&quality=0&nodepot');
  await tapPad(page, fixturePress(fixture, 'right')); // B : la manette devient J1, sans partir.
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'playstation');
  expect(await panelSymbols(page)).toEqual(['✕', '○', '□', '△']);
  await expect(page.locator('.hud-start-a')).toHaveAttribute('data-symbol', '✕');
  expect(errors).toEqual([]);
});

test('sans manette : le panneau des touches du clavier reste affiché, puis la manette prend la main', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page, 'seed=7&quality=0&nodepot');
  const panel = page.getByTestId('hud-buttons');
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'keyboard');
  expect(await panelSymbols(page)).toEqual(['↑', '↓', '⎵', 'C']);
  // Toujours affiché, même après une action au clavier (les rappels, eux, s'effacent alors en
  // 0,6 s, `reminder.ts`).
  await page.keyboard.press('ArrowUp');
  await waitSim(page, 1);
  await expect(panel).toHaveCSS('opacity', '1');
  // Une manette devient J1 : rendu manette.
  await tapPad(page, PAD.B);
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'xbox');
  expect(await panelSymbols(page)).toEqual(['A', 'B', 'X', 'Y']);
  expect(errors).toEqual([]);
});

for (const [name, label] of [
  ['ps3-gamepad', 'la DualShock 3 (disposition non standard)'],
  ['usb-gamepad-standard', 'la manette USB façon Super Nintendo (sans axe)'],
  ['sf30-android', 'la SF30 Pro en mode Android (non standard, croix sur l’axe « hat »)'],
] as const) {
  test(`${label} conduit : chaque bouton à sa place`, async ({ page }) => {
    const errors = watchErrors(page);
    const fixture = padFixture(name);
    await installFakePad(page, fixturePad(fixture));
    await openGame(page, 'seed=7&quality=0&nodepot');
    for (const [position] of DRIVE) await tapPad(page, fixturePress(fixture, position));
    expect(await pressed(page)).toEqual(DRIVE.map(([, action]) => action));
    expect((await state(page)).notch).toBe(0); // Un cran (bas), puis freiné (droite).
    expect(errors).toEqual([]);
  });
}
