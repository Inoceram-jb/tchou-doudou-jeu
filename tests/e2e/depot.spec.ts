import { expect, test, type Page } from '@playwright/test';
import { installFakePad, PAD, tapPad } from './support';

/**
 * Critères M3 (GDD §13) : au dépôt, comptage vocal et visuel correct jusqu'à 8 ; après
 * rechargement, même loco et mêmes wagons ; Y fait défiler les 4 vues.
 */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

const state = (page: Page) => page.evaluate(() => window.__tchou!.state());
const trainConfig = (page: Page) => page.evaluate(() => window.__tchou!.trainConfig());

/** Un appui, puis on laisse passer la fenêtre anti-rafale (en temps simulé). */
async function press(page: Page, key: string): Promise<void> {
  const before = await page.evaluate(() => window.__tchou!.actions.length);
  await page.keyboard.press(key);
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.actions.length), { timeout: 10_000 })
    .toBeGreaterThan(before);
  const t0 = (await state(page)).simSeconds!;
  await expect.poll(async () => (await state(page)).simSeconds!).toBeGreaterThan(t0 + 0.3);
}

test('dépôt : écran titre, comptage de 1 à 8, train plein, sortie et sauvegarde', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&timescale=4');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);

  // Écran titre = le dépôt, le gros A pulse.
  expect((await state(page)).depotOpen).toBe(1);
  await expect(page.locator('.hud.show-start')).toHaveCount(1);

  // Étape loco : → montre la loco suivante (diesel), ↑ (= A) la choisit.
  await press(page, 'ArrowRight');
  await press(page, 'ArrowUp');
  await expect(page.locator('.hud.show-start')).toHaveCount(0);

  // On retire les 3 wagons de départ (↓ = B), puis on en attache 8 en comptant.
  for (let i = 0; i < 3; i++) await press(page, 'ArrowDown');
  const count = page.getByTestId('hud-count');
  for (let n = 1; n <= 8; n++) {
    await press(page, 'ArrowUp');
    await expect(count).toHaveText(String(n));
  }
  // Un 9e : le train est plein, il reste à 8.
  await press(page, 'ArrowUp');
  await expect(count).toHaveText('8');

  // Y : en route ! Le dépôt se ferme, le train composé est sur la voie.
  await press(page, 'KeyC');
  await expect.poll(async () => (await state(page)).depotOpen, { timeout: 20_000 }).toBe(0);
  const composed = await trainConfig(page);
  expect(composed.loco).toBe('diesel');
  expect(composed.wagons).toHaveLength(8);

  // Rechargement : même loco, mêmes wagons.
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await trainConfig(page)).toEqual(composed);
  expect(errors).toEqual([]);
});

test('Y fait défiler les vues en boucle', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&nodepot&timescale=4');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect((await state(page)).cameraMode).toBe(0);
  // Indices de CAMERA_MODES : poursuite, latérale G, latérale D, cabine, ciel, cinématique.
  for (const expected of [1, 2, 3, 4, 5, 0]) {
    await page.keyboard.press('KeyC');
    await expect.poll(async () => (await state(page)).cameraMode).toBe(expected);
    // L'icône de la vue s'affiche (1,5 s).
    await expect(page.locator('.hud.show-camera')).toHaveCount(1);
    // Laisse passer la fenêtre anti-rafale de Y (600 ms, en temps simulé).
    const t0 = (await state(page)).simSeconds!;
    await expect.poll(async () => (await state(page)).simSeconds!).toBeGreaterThan(t0 + 0.7);
  }
  expect(errors).toEqual([]);
});

test('Menu en conduisant : le train s’arrête au dépôt, on repart avec lui', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=7&nodepot&timescale=4');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(page.getByTestId('hud-wagons')).toContainText('× 3');
  await press(page, 'ArrowUp');
  await expect.poll(async () => (await state(page)).speed!).toBeGreaterThan(1);
  // Le monde vivant est affiché (agents d'ambiance, ciel) avant le passage au dépôt.
  const before = await state(page);
  expect(before.agentMeshes).toBeGreaterThan(0);
  await press(page, 'Enter');
  await expect.poll(async () => (await state(page)).depotOpen, { timeout: 20_000 }).toBe(1);
  expect((await state(page)).speed).toBe(0);
  // Un wagon de plus (étape loco → A, puis A), et on repart.
  await press(page, 'ArrowUp');
  await press(page, 'ArrowUp');
  await press(page, 'KeyC');
  await expect.poll(async () => (await state(page)).depotOpen, { timeout: 20_000 }).toBe(0);
  await expect(page.getByTestId('hud-wagons')).toContainText('× 4');
  // Au retour, le monde est intact : seul le train a été recomposé (bug : agents effacés).
  const after = await state(page);
  expect(after.agentMeshes).toBe(before.agentMeshes);
  expect(errors).toEqual([]);
});

const { DPAD_RIGHT } = PAD;

async function freshTitle(page: Page): Promise<void> {
  await page.goto('/?debug&seed=7&timescale=4');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

test('premier lancement : la croix et le stick font tourner la rotonde (recette M3)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await freshTitle(page);
  expect((await state(page)).depotLoco).toBe(0);
  await tapPad(page, DPAD_RIGHT);
  await expect.poll(async () => (await state(page)).depotLoco).toBe(1);
  await tapPad(page, 'stickRight');
  await expect.poll(async () => (await state(page)).depotLoco).toBe(2);
  // Toujours à l'étape loco : ni la croix ni le stick n'ont validé.
  expect((await state(page)).depotStep).toBe(0);
  expect(errors).toEqual([]);
});

test('premier lancement : loco validée au clavier, la croix de la manette parcourt l’étagère', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await installFakePad(page);
  await freshTitle(page);
  await press(page, 'ArrowUp');
  expect((await state(page)).depotStep).toBe(1);
  await tapPad(page, DPAD_RIGHT);
  await expect.poll(async () => (await state(page)).depotShelf).toBe(1);
  await tapPad(page, 'stickRight');
  await expect.poll(async () => (await state(page)).depotShelf).toBe(2);
  expect(errors).toEqual([]);
});

test('le HUD du dépôt montre le départ (Y) et les bonus débloqués (recette M7)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await freshTitle(page);
  const hat = page.getByTestId('hud-hat');
  // Sans surprise : ni chapeau ni canard ; Y montre la loco qui part, pas l'appareil photo.
  await expect(hat).toBeHidden();
  await expect(page.locator('.hud-duck')).toBeHidden();
  await expect(page.locator('.hud-go')).toBeVisible();
  await page.goto('/?debug&seed=7&timescale=4&unlock=hats,duckWhistle');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  // La croix ↑/↓ et le chapeau invitent à essayer ; X montre le canard.
  await expect(hat).toBeVisible();
  await expect(page.locator('.hud.invite-hat')).toHaveCount(1);
  await expect(page.locator('.hud-duck')).toBeVisible();
  await press(page, 'KeyH');
  await expect(page.locator('.hud.invite-hat')).toHaveCount(0);
  await expect(hat).toBeVisible();
  // Après le canard, X annonce le retour au sifflet.
  await press(page, 'Space');
  await expect(page.locator('.hud-duck')).toBeHidden();
  // Étape wagons : ↑/↓ changent la couleur, plus le chapeau.
  await press(page, 'ArrowUp');
  await expect(hat).toBeHidden();
  // Sur la voie, Y redevient la vue : l'appareil photo.
  await press(page, 'KeyC');
  await expect.poll(async () => (await state(page)).depotOpen, { timeout: 30_000 }).toBe(0);
  await expect(page.locator('.hud-go')).toBeHidden();
  expect(errors).toEqual([]);
});
