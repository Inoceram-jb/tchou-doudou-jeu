import { expect, test, type Page } from '@playwright/test';
import { openGame, state, voice, watchErrors } from './support';

/**
 * Fête de page (addendum 0.3 §7, jalon D) : le dernier autocollant d'une page est gagné, sa
 * notification passe, puis confettis, fanfare et « Bravo ! » sur la voie, par la file des
 * surprises. Ici, `?stickers=` donne toute la page des lieux sauf la campagne, que le train
 * gagne dès la première seconde.
 */
const PLACES_BUT_COUNTRYSIDE = 'forest,mountain,city,station,bridge,viaduct,tunnel,crossing';
const SCENE = `seed=11&nodepot&quality=0&biome=countryside&time=100&timescale=4&stickers=${PLACES_BUT_COUNTRYSIDE}`;

const toast = (page: Page) => page.evaluate(() => window.__tchou!.stickerToast());
const cinematic = (page: Page) => page.evaluate(() => window.__tchou!.surprise());

test('la page des lieux se complète : notification, puis la fête', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await openGame(page, SCENE);
  await expect.poll(() => toast(page), { timeout: 30_000 }).toBe('countryside');
  // Pas de fête tant que l'autocollant n'a pas fini de se coller.
  expect(await cinematic(page)).toBeNull();
  // Compteur cumulé : en ×4, les confettis (≈ 3 s de jeu) peuvent retomber entre deux relevés.
  const spawned = async () => (await state(page)).confettiSpawned!;
  const before = await spawned();
  await expect.poll(() => cinematic(page), { timeout: 30_000 }).toBe('page:places');
  await expect.poll(spawned).toBeGreaterThan(before);
  await expect.poll(() => voice(page)).toContain('bravo');
  expect(await voice(page)).not.toContain('surprise');
  await expect(page.getByTestId('surprise-card')).toBeHidden();
  await expect.poll(() => cinematic(page), { timeout: 30_000 }).toBeNull();
  expect(errors).toEqual([]);
});
