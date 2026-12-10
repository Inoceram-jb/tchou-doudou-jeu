import { expect, test, type Page } from '@playwright/test';
import { album, openGame, openParentMenu, state, voice, waitSim, watchErrors } from './support';

/**
 * Critères M5 (GDD §13) : aucun texte hors chiffres et lettres isolés ; le prénom changé dans
 * le menu parent se répercute partout (voix, gare, album) ; le ballon-lettre remplit l'album.
 * La gare et le critère des 5 minutes sont dans edu-station.spec.ts et edu-5min.spec.ts.
 */
const open = (page: Page, query: string) => openGame(page, `seed=11&quality=0&${query}`);

/** Textes visibles de l'interface de l'enfant (menu parent et overlay de debug exclus). */
function visibleTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      // Le menu parent, son invite et son rappel sont pour l'adulte : le texte y est permis.
      const adult =
        '[data-testid="debug-overlay"], [data-testid="parent-menu"], [data-testid="parent-gate"], [data-testid="parent-hint"]';
      if (!el || el.closest(adult)) continue;
      const text = node.textContent?.trim() ?? '';
      if (text === '' || el.closest('script, style')) continue;
      out.push(text);
    }
    return out;
  });
}

/** Un mot (deux lettres d'affilée) : interdit pour un enfant qui ne sait pas lire. */
const hasWord = (text: string): boolean => /\p{L}\p{L}/u.test(text);

test('aucun texte affiché : seulement des chiffres et des lettres isolés (GDD §2)', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  // Dépôt (écran titre).
  await open(page, '');
  await expect(page.getByTestId('hud-start')).toBeVisible();
  for (const t of await visibleTexts(page)) expect(hasWord(t), t).toBe(false);
  // Sur la voie : album, chiffres des bornes, ballon-lettre, gare…
  await open(page, 'nodepot&autodrive&timescale=4&edu=balloon');
  await waitSim(page, 30, 200_000);
  const texts = await visibleTexts(page);
  expect(texts.join('')).toContain('D');
  for (const t of texts) expect(hasWord(t), t).toBe(false);
  expect(errors).toEqual([]);
});

test('ballon-lettre : on passe dessous, la lettre rejoint l’album (« Z ! Z comme Zoé ! »)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await open(page, `nodepot&autodrive&timescale=4&edu=balloon&name=${encodeURIComponent('Zoé')}`);
  await expect
    .poll(async () => (await state(page)).balloonS!, { timeout: 60_000 })
    .toBeGreaterThan(0);
  await expect.poll(async () => (await album(page)).filled, { timeout: 120_000 }).toBe(1);
  const said = await voice(page);
  expect(said).toContain('letter_Z');
  expect(said).toContain('letter_name_Z');
  await expect(page.locator('.album-name .album-slot').first()).toHaveClass(/filled/);
  // Sauvegardé (écriture différée : on attend qu'elle soit faite).
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').progress?.nameLetters,
      ),
    )
    .toEqual(['Z']);
  expect(errors).toEqual([]);
});

test('prénom changé dans le menu parent : voix, gares et album suivent (GDD §13 M5)', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await open(page, 'nodepot&timescale=4');
  // Nouvelle partie : sans prénom (addendum 0.9).
  await expect.poll(async () => (await album(page)).name.join('')).toBe('');
  await openParentMenu(page);
  // Le jeu est en pause tant que le menu est ouvert.
  const before = (await state(page)).frontS!;
  await page.getByTestId('parent-name').fill('Léa-Rose');
  await page.getByTestId('parent-ok').click();
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  expect((await state(page)).frontS!).toBeCloseTo(before, 1);
  // Album : L-E-A-R-O-S-E, la voix dit bonjour avec le nouveau prénom.
  expect((await album(page)).name.join('')).toBe('LEAROSE');
  await expect(page.locator('.album-name .album-slot')).toHaveText([
    'L',
    'E',
    'A',
    'R',
    'O',
    'S',
    'E',
  ]);
  expect(await voice(page)).toContain('hello');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('petit-train.save')!));
  expect(saved.settings.playerName).toBe('Léa-Rose');
  // Les gares au prénom portent le nouveau prénom ; le prochain ballon est un L.
  const signs = await page.evaluate(() => window.__tchou!.stations());
  for (const s of signs) if (s.name !== '') expect(s.name).toBe('Léa-Rose');
  await open(page, 'nodepot&autodrive&timescale=4&edu=balloon');
  await expect.poll(async () => (await album(page)).filled, { timeout: 120_000 }).toBe(1);
  expect(await voice(page)).toContain('letter_name_L');
  expect(errors).toEqual([]);
});
