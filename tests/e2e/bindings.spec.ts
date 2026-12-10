import { expect, test } from '@playwright/test';
import {
  actionCount,
  bindingCell as cell,
  captureButton,
  closeBindings,
  installFakePad,
  openBindings,
  openGame,
  PAD,
  pressedSince,
  state,
  tapPad,
  waitSim,
  watchErrors,
} from './support';

/**
 * Jalon C2 (addendum 0.2 §7) : le panneau des touches du menu parent. « Changer », puis le
 * prochain appui (manette ou clavier) ; en cas de conflit, les deux actions échangent. La
 * manette inconnue rendue jouable : `bindings-generic.spec.ts`.
 */

test('réattribuer « avancer » : le nouveau bouton fait avancer, les touches s’échangent, le choix tient après F5', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page, 'seed=7&quality=0&nodepot');
  await openBindings(page);
  await expect(cell(page, 'pad', 'ACCELERATE')).toHaveAttribute('data-symbol', 'A');
  await captureButton(page, 'ACCELERATE', PAD.X);
  await expect(cell(page, 'pad', 'ACCELERATE')).toHaveAttribute('data-symbol', 'X');
  await expect(cell(page, 'pad', 'WHISTLE')).toHaveAttribute('data-symbol', 'A');
  await expect(page.getByTestId('bindings-status')).toContainText('Siffler');
  // Au clavier : W avance, Espace siffle toujours.
  await page.getByTestId('bind-ACCELERATE').click();
  await page.keyboard.press('KeyW');
  await expect(cell(page, 'key', 'ACCELERATE')).toHaveAttribute('data-symbol', 'W');
  await closeBindings(page);
  // Le HUD montre X pour avancer.
  await expect(page.locator('.hud-start-a')).toHaveAttribute('data-symbol', 'X');
  // La manette ne bouge pas (retour de test) : la flèche va à gauche, sur X ; le sifflet en bas, sur A.
  const at = async (slot: string) =>
    (await page.locator(`.hud-button-${slot}`).boundingBox()) ?? { x: NaN, y: NaN };
  const [go, whistle, brake] = [await at('a'), await at('x'), await at('b')];
  expect(go.x).toBeLessThan(whistle.x);
  expect(go.x).toBeLessThan(brake.x);
  expect(whistle.y).toBeGreaterThan(go.y);
  await expect(page.locator('.hud-button-a .pastille')).toHaveAttribute('data-symbol', 'X');

  let from = await actionCount(page);
  await tapPad(page, PAD.X);
  await tapPad(page, PAD.A);
  expect(await pressedSince(page, from)).toEqual(['ACCELERATE', 'WHISTLE']);
  expect((await state(page)).notch).toBe(1);

  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  from = await actionCount(page);
  await tapPad(page, PAD.X);
  await page.keyboard.press('KeyW');
  await waitSim(page, 0.5);
  expect(await pressedSince(page, from)).toEqual(['ACCELERATE', 'ACCELERATE']);
  await openBindings(page);
  await expect(cell(page, 'pad', 'ACCELERATE')).toHaveAttribute('data-symbol', 'X');
  await expect(cell(page, 'key', 'ACCELERATE')).toHaveAttribute('data-symbol', 'W');
  // Rétablir : tout revient par défaut.
  await page.getByTestId('bindings-reset').click();
  await expect(cell(page, 'pad', 'ACCELERATE')).toHaveAttribute('data-symbol', 'A');
  await expect(cell(page, 'key', 'ACCELERATE')).toHaveAttribute('data-symbol', '↑');
  expect(errors).toEqual([]);
});

test('symboles : le parent choisit ceux d’une manette mal reconnue', async ({ page }) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page, 'seed=7&quality=0&nodepot');
  await tapPad(page, PAD.X); // La manette devient J1.
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'xbox');
  await openBindings(page);
  await page.getByTestId('bindings-glyphs').selectOption('nintendo');
  await expect(cell(page, 'pad', 'ACCELERATE')).toHaveAttribute('data-symbol', 'B');
  await closeBindings(page);
  await expect(page.locator('.hud')).toHaveAttribute('data-pad', 'nintendo');
  expect(errors).toEqual([]);
});
