import { expect, test, type Page } from '@playwright/test';
import { installFakePad, PAD, solveGate, tapPad, waitSim, watchErrors } from './support';

/**
 * Le parent au clavier (addendum 0.4.1 A4, A5) : ouverts par Ctrl+P, l'addition et le menu
 * ignorent la manette ; le menu se règle entièrement au clavier.
 */
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}'));

/** Tab (ou Maj+Tab) jusqu'à l'élément `testId` : il doit être atteint en moins de 60 appuis. */
async function tabTo(page: Page, testId: string, key = 'Tab'): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const at = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    if (at === testId) return;
    await page.keyboard.press(key);
  }
  throw new Error(`${testId} jamais atteint avec ${key}`);
}

test('menu parent au clavier : Tab, Maj+Tab, Entrée et Espace sur les boutons, flèches', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const menu = page.getByTestId('parent-menu');
  await page.keyboard.press('Control+KeyP');
  // L'aide de l'addition se lit (elle a déjà été masquée par le rappel « Ctrl + P »).
  await expect(page.getByTestId('parent-gate').getByText('Au clavier : le résultat')).toBeVisible();
  await solveGate(page);
  await expect(menu.getByText('pour ouvrir et fermer ce menu')).toBeVisible();
  // Flèches dans une liste : « Heure du jour » passe au suivant.
  await tabTo(page, 'parent-time');
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await saved(page)).settings?.timeMode).toBe('day');
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await saved(page)).settings?.timeMode).toBe('cycle');
  // Entrée sur un bouton : « Passer à la nuit » (le menu se ferme, l'heure avance).
  await tabTo(page, 'parent-advance');
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.state().nightness!), { timeout: 20_000 })
    .toBeGreaterThan(0);
  // Cette Entrée était pour le menu : le jeu ne l'a pas prise pour « dépôt ».
  await waitSim(page, 1);
  expect(await page.evaluate(() => window.__tchou!.sessionState())).toBe('PLAYING');
  // Espace sur un bouton, atteint à rebours : « Fermer ».
  await page.keyboard.press('Control+KeyP');
  await solveGate(page);
  await tabTo(page, 'parent-close', 'Shift+Tab');
  await page.keyboard.press('Space');
  await expect(menu).toBeHidden();
  expect(errors).toEqual([]);
});

test('ouverte au clavier : la manette est ignorée, dans l’addition comme dans le menu', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await installFakePad(page);
  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await tapPad(page, PAD.A);
  await page.keyboard.press('Control+KeyP');
  const gate = page.getByTestId('parent-gate');
  await expect(gate).toBeVisible();
  // A puis B à la manette : ni erreur, ni fermeture, ni roue.
  await tapPad(page, PAD.A);
  await tapPad(page, PAD.B);
  await waitSim(page, 0.3);
  await expect(gate).toBeVisible();
  await expect(page.getByTestId('gate-message')).toHaveText('');
  await expect(page.getByTestId('gate-answer')).toBeVisible();
  await solveGate(page);
  // Dans le menu : → et B ne font rien.
  const before = (await saved(page)).settings?.volumes?.master ?? 1;
  await tapPad(page, PAD.DPAD_RIGHT);
  await tapPad(page, PAD.DPAD_LEFT);
  await tapPad(page, PAD.B);
  await waitSim(page, 0.3);
  await expect(page.getByTestId('parent-menu')).toBeVisible();
  expect((await saved(page)).settings?.volumes?.master ?? 1).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  expect(errors).toEqual([]);
});
