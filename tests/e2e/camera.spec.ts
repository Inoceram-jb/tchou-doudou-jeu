import { expect, test, type Page } from '@playwright/test';
import { installFakePad, openGame, PAD, state, tapPad, waitSim, watchErrors } from './support';

/**
 * Jalon B (addendum 0.2 §5) à la manette simulée, en attendant la recette à la vraie manette :
 * Y fait défiler les 6 vues (CAM4) ; la veille passe en cinématique et se réveille (CAM5).
 * Indices de CAMERA_MODES : poursuite 0, latérale G 1, latérale D 2, cabine 3, ciel 4,
 * cinématique 5.
 */
const mode = async (page: Page) => (await state(page)).cameraMode;

/** Y, puis la fin de sa fenêtre anti-rafale (600 ms, `tapPad` en attend 500). */
async function tapY(page: Page): Promise<void> {
  await tapPad(page, PAD.Y);
  await waitSim(page, 0.2);
}

test('manette : Y fait défiler les 6 vues dans l’ordre, puis revient à la poursuite', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page, 'seed=7&nodepot&timescale=4&quality=0');
  await tapPad(page, PAD.A); // La manette devient J1.
  expect(await mode(page)).toBe(0);
  for (const expected of [1, 2, 3, 4, 5, 0]) {
    await tapY(page);
    await expect.poll(() => mode(page)).toBe(expected);
  }
  expect(errors).toEqual([]);
});

test('veille : 60 s sans appui, la cinématique ; B rend la vue et freine, Y la rend seulement', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await installFakePad(page);
  await openGame(page, 'seed=7&nodepot&timescale=32&quality=0');
  await tapPad(page, PAD.A);
  await tapY(page);
  await tapY(page);
  await expect.poll(() => mode(page)).toBe(2);
  // Le dernier appui de J1, à l'heure où le jeu l'a lu : lire l'heure après coup la retarderait
  // (à ×32, une image lente vaut 8 s simulées), et la veille paraîtrait venir trop tôt.
  const lastPress = await page.evaluate(
    () =>
      Math.max(...window.__tchou!.actions.filter((a) => a.slot === 'P1').map((a) => a.timeMs)) /
      1000,
  );

  await expect.poll(() => mode(page), { timeout: 60_000 }).toBe(5);
  expect((await state(page)).simSeconds! - lastPress).toBeGreaterThanOrEqual(59.5);

  // B : la latérale revient, et le train ralentit (l'appui agit normalement). À ×32, l'appui
  // dure plusieurs répétitions : A a déjà mis le cran au plus haut, on vérifie avec B.
  const notch = (await state(page)).notch!;
  await tapPad(page, PAD.B);
  await expect.poll(() => mode(page)).toBe(2);
  expect((await state(page)).notch).toBeLessThan(notch);

  // Encore 60 s : Y rend la latérale, sans passer à la vue suivante.
  await expect.poll(() => mode(page), { timeout: 60_000 }).toBe(5);
  await tapY(page);
  await expect.poll(() => mode(page)).toBe(2);
  await waitSim(page, 1);
  expect(await mode(page)).toBe(2);
  expect(errors).toEqual([]);
});
