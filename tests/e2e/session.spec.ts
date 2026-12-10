import { expect, test } from '@playwright/test';
import { openParentMenu } from './support';

/**
 * Minuteur et fin douce (GDD §10.3, plan M7.4, addendum 0.1.1 §P3) : crépuscule et « fatigué »,
 * la remise au prochain aiguillage, la loco s'endort (« Bonne nuit le train ! »), berceuse,
 * écran calme verrouillé : tout appui appelle un adulte. `?session=8` : la session dure 8 s
 * depuis le premier A.
 */
test('fin de session : on rentre, on dort, verrouillé : A appelle un adulte', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug&seed=11&quality=0&nodepot&autodrive&session=8&timescale=4');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const phase = () => page.evaluate(() => window.__tchou!.session());
  // La session commence au premier A (pas au chargement).
  await page.keyboard.press('ArrowUp');
  await expect.poll(phase, { timeout: 60_000 }).toBe('homeward');
  expect(await page.evaluate(() => window.__tchou!.voice)).toContain('tired');
  expect(await page.evaluate(() => window.__tchou!.music())).toBe('lullaby');
  await expect.poll(phase, { timeout: 120_000, intervals: [500] }).toBe('final');
  expect(await page.evaluate(() => window.__tchou!.voice)).toContain('goodnight');
  // Sur l'écran calme, conduire ne fait rien ; A (↑) relance une session au dépôt.
  const asleep = await page.evaluate(() => window.__tchou!.state());
  expect(asleep.speed).toBeLessThan(0.05);
  // La voie finit dans la remise, au heurtoir, juste devant le nez de la loco (addendum, B5).
  expect(asleep.endS! - asleep.frontS!).toBeGreaterThan(1);
  expect(asleep.endS! - asleep.frontS!).toBeLessThan(3);
  // Le train dort : phares éteints, même au crépuscule, et plus d'ampoule devant sa bouche
  // (retours de recette M7).
  expect(asleep.nightness).toBeGreaterThan(0.4);
  expect(asleep.headlights).toBe(0);
  expect(asleep.headlightBulb).toBe(0);
  // Verrouillé : A ne relance rien, la voix appelle un adulte et la grande personne salue.
  const sessionState = () => page.evaluate(() => window.__tchou!.sessionState());
  expect(await sessionState()).toBe('LOCKED');
  await expect(page.locator('.session-hud.locked')).toHaveCount(1);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__tchou!.voice)).toContain('callAdult');
  expect(await sessionState()).toBe('LOCKED');
  expect(await page.evaluate(() => window.__tchou!.screen())).toBe('world');
  // Le parent résout l'addition : le verrou est levé, le menu s'ouvre ; refermé, l'écran calme
  // attend A, qui relance une session au dépôt.
  await openParentMenu(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  expect(await sessionState()).toBe('FINAL');
  await expect(page.locator('.hud.show-start')).toHaveCount(1);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__tchou!.screen())).toBe('depot');
  expect(await phase()).toBe('playing');
  // Nouvelle session : la voie repart du bout de la remise.
  const awake = await page.evaluate(() => window.__tchou!.state());
  expect(awake.endS! - awake.frontS!).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});
