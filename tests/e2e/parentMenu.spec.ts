import { expect, test, type Page } from '@playwright/test';
import { cycleTimeAtHour } from '../../src/sky/DayNightCycle';
import { openParentMenu } from './support';

/**
 * Menu parent complet (GDD §3.5, plan M7.3) : prénom, volumes, minuteur, copilote, heure du
 * jour, voie arc-en-ciel (une fois débloquée), FPS, réinitialisation avec confirmation ; au
 * clavier, après l'addition de l'invite. La manette et l'invite : parentGate.spec.ts.
 */
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}'));

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test('au clavier : volumes, minuteur, heure du jour, FPS ; Échap ferme', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=3&quality=0&nodepot&timescale=2');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await openParentMenu(page);
  const menu = page.getByTestId('parent-menu');
  // Sans la surprise, pas de ligne « voie arc-en-ciel ».
  await expect(page.getByTestId('parent-rainbow')).toBeHidden();
  await page.getByTestId('parent-volume-music').fill('30');
  await page.getByTestId('parent-timer').selectOption('15');
  await page.getByTestId('parent-time').selectOption('day');
  await page.getByTestId('parent-fps').check();
  await expect
    .poll(async () => {
      const s = (await saved(page)).settings;
      return s && [s.volumes.music, s.sessionMinutes, s.timeMode];
    })
    .toEqual([0.3, 15, 'day']);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.getByTestId('fps-badge')).toBeVisible();
  await expect(page.getByTestId('fps-badge')).toHaveText(/\d+ fps/);
  expect(errors).toEqual([]);
});

test('avancer l’heure : le bouton dit ce qu’il fait, le ciel change tout de suite', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  const state = () => page.evaluate(() => window.__tchou!.state());
  await page.goto('/?debug&seed=3&quality=0&nodepot&timescale=2');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await openParentMenu(page);
  const button = page.getByTestId('parent-advance');
  const now = page.getByTestId('parent-time-now');
  await expect(now).toHaveText(/le jour/);
  await expect(button).toHaveText('Passer à la nuit');
  await button.click();
  // Le menu se ferme, et le ciel se met à changer aussitôt (plein jour sauté).
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  await expect.poll(async () => (await state()).nightness!, { timeout: 8_000 }).toBeGreaterThan(0);
  // La nuit à l'horloge (21 h), pas un seuil d'obscurité : `nightness` passe 0,9 au crépuscule,
  // et sous charge le menu s'ouvrait avant la nuit (« le crépuscule », gate du jalon 0.3 C).
  await expect
    .poll(async () => (await state()).dayTime!, { timeout: 30_000 })
    .toBeGreaterThanOrEqual(cycleTimeAtHour(21));
  await openParentMenu(page);
  await expect(now).toHaveText(/la nuit/);
  await expect(button).toHaveText('Passer au matin');
  // « Toujours le jour » : le bouton est grisé et l'explique.
  await page.getByTestId('parent-time').selectOption('day');
  await expect(button).toBeDisabled();
  await expect(page.getByTestId('parent-time-help')).toHaveText(/Toujours le jour/);
  // « Toujours la nuit » : pareil, et l'heure se fige en pleine nuit (addendum 0.4.1 A1).
  await page.getByTestId('parent-time').selectOption('night');
  await expect(button).toBeDisabled();
  await expect(page.getByTestId('parent-time-help')).toHaveText(/Toujours la nuit/);
  expect((await state()).dayTime).toBe(495);
  await page.getByTestId('parent-time').selectOption('cycle');
  await expect(button).toBeEnabled();
  expect(errors).toEqual([]);
});

test('avancer l’heure au dépôt : c’est immédiat, le menu reste ouvert et le montre', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=3&quality=0');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await openParentMenu(page);
  await page.getByTestId('parent-advance').click();
  await expect(page.getByTestId('parent-menu')).toBeVisible();
  await expect(page.getByTestId('parent-time-now')).toHaveText(/la nuit/);
  await expect(page.getByTestId('parent-advance')).toHaveText('Passer au matin');
  const state = await page.evaluate(() => window.__tchou!.state());
  expect(state.nightness).toBeGreaterThan(0.9);
  expect(errors).toEqual([]);
});

test('voie arc-en-ciel : la ligne apparaît une fois débloquée et la coupe', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&seed=3&quality=0&nodepot&unlock=rainbowTrack');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect
    .poll(async () => (await page.evaluate(() => window.__tchou!.state())).rainbowTrack)
    .toBe(1);
  await openParentMenu(page);
  const box = page.getByTestId('parent-rainbow');
  await expect(box).toBeVisible();
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect
    .poll(async () => (await page.evaluate(() => window.__tchou!.state())).rainbowTrack)
    .toBe(0);
  expect(errors).toEqual([]);
});

test('réinitialiser : il faut confirmer ; « oui » efface tout', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ settings: { playerName: 'Léon' }, progress: { stations: 7 } }),
    );
  });
  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await openParentMenu(page);
  await expect(page.getByTestId('parent-name')).toHaveValue('Léon');
  await page.getByTestId('parent-reset').click();
  await expect(page.getByTestId('parent-confirm')).toBeVisible();
  await page.getByTestId('parent-reset-no').click();
  await expect(page.getByTestId('parent-confirm')).toBeHidden();
  expect((await saved(page)).settings.playerName).toBe('Léon');
  await page.getByTestId('parent-reset').click();
  await page.getByTestId('parent-reset-yes').click();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  // Tout effacé : sans prénom (addendum 0.9).
  await expect.poll(async () => (await saved(page)).settings?.playerName ?? '').toBe('');
  await openParentMenu(page);
  await expect(page.getByTestId('parent-name')).toHaveValue('');
  expect(errors).toEqual([]);
});
