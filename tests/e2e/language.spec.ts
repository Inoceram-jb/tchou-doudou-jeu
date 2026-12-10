import { expect, test, type Locator, type Page } from '@playwright/test';
import { openGame, openParentMenu, voice, waitSim, watchErrors } from './support';

/**
 * Le jeu en anglais (addendum 1.0 B) : aucun texte d'écran en français, la langue choisie dans le
 * menu parent prend effet au dépôt, menu fermé.
 */
const savedLocale = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').settings?.locale ?? null,
  );

/** Mots témoins du français ; « Français » et « langue » sont les seuls voulus. */
const FRENCH = /[àâéèêëîïôùûç«»]|\b(?:le|la|les|des|un|une|dans|pour|avec|et|ou|du)\b/i;

/** Tout ce qui s'écrit ou se lit à voix haute sous cet élément, caché ou non. */
async function expectNoFrench(el: Locator): Promise<void> {
  const texts = await el.evaluate((root) => {
    const out: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) out.push(walker.currentNode.textContent ?? '');
    for (const e of [root, ...root.querySelectorAll('*')]) {
      for (const a of ['aria-label', 'alt', 'title', 'placeholder']) {
        const value = e.getAttribute(a);
        if (value) out.push(value);
      }
    }
    return out.map((t) => t.trim()).filter((t) => t !== '');
  });
  expect(texts.length).toBeGreaterThan(0);
  const allowed = new Set(['Français', 'Language (langue)']);
  expect(texts.filter((t) => !allowed.has(t) && FRENCH.test(t))).toEqual([]);
}

test('en anglais : invite, menu parent et sous-panneaux sans texte français', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  // Sans `?debug` : l'overlay de debug, vide, reste en français.
  await page.goto('/?seed=3&quality=0&lang=en');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
  await expect(page.getByTestId('parent-hint')).toContainText('Parent menu');
  // Tout le HUD, l'invite et le menu encore fermés compris.
  await expectNoFrench(page.locator('#hud'));

  // Une mauvaise réponse, puis la bonne.
  await page.keyboard.press('Control+KeyP');
  await page.getByTestId('gate-answer').fill('99');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('gate-message')).toHaveText(/not the right answer/);
  await page.getByTestId('gate-close').click();
  await openParentMenu(page);
  const menu = page.getByTestId('parent-menu');
  await expect(menu.getByRole('heading')).toHaveText('Parent menu');
  await expectNoFrench(menu);
  // L'aide de l'heure, qui change avec le mode.
  await page.getByTestId('parent-time').selectOption('night');
  await expect(page.getByTestId('parent-time-help')).toHaveText(/“Always night”/);
  await expectNoFrench(menu);

  const panels = [
    ['parent-bindings', 'bindings-panel', 'bindings-back'],
    ['parent-photos', 'photo-album', 'photo-back'],
    ['parent-album', 'parent-sticker-album', 'sticker-album-back'],
  ] as const;
  for (const [open, panel, back] of panels) {
    await page.getByTestId(open).click();
    await expect(page.getByTestId(panel)).toBeVisible();
    if (panel === 'photo-album') await expect(page.getByTestId('photo-empty')).toBeVisible();
    if (panel === 'bindings-panel') {
      // Capture d'une touche réservée, puis d'une libre : les messages.
      await page.getByTestId('bind-WHISTLE').click();
      await expect(page.getByTestId('bind-WHISTLE')).toHaveText('Press…');
      await page.keyboard.press('F1');
      await expect(page.getByTestId('bindings-status')).toHaveText(/cannot be used/);
      await page.keyboard.press('KeyC');
      await expect(page.getByTestId('bindings-status')).toHaveText(/takes the old key/);
    }
    await expectNoFrench(page.getByTestId(panel));
    await page.getByTestId(back).click();
  }
  // `?lang` vaut pour la partie : rien n'est enregistré.
  expect(await savedLocale(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('menu parent : la langue change au dépôt, menu fermé, et se garde', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=3&quality=0');
  const heading = page.getByTestId('parent-menu').getByRole('heading');
  await openParentMenu(page);
  await expect(heading).toHaveText('Menu parent');
  await expect(page.getByTestId('parent-locale')).toHaveValue('auto');
  await page.getByTestId('parent-locale').selectOption('en');
  await waitSim(page, 0.3);
  // Le menu ouvert ne change pas sous les doigts.
  await expect(heading).toHaveText('Menu parent');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('parent-hint')).toContainText('Parent menu');
  await openParentMenu(page);
  await expect(heading).toHaveText('Parent menu');
  await expect(page.getByTestId('parent-locale')).toHaveValue('en');
  await expect.poll(() => savedLocale(page)).toBe('en');
  // Un sous-panneau, refait lui aussi.
  await page.getByTestId('parent-photos').click();
  await expect(page.getByTestId('photo-empty')).toHaveText('No photos yet.');
  await page.reload();
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(page.getByTestId('parent-hint')).toContainText('Parent menu');
  expect(errors).toEqual([]);
});

/** Remplace la synthèse du navigateur : chaque phrase dite va dans `window.__spoken`. */
async function recordSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { __spoken: spoken });
    window.speechSynthesis.speak = (u) => {
      spoken.push(`${u.lang} ${u.text}`);
      setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 0);
    };
  });
}
const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);

test('la voix : les clips de la langue du jeu, sans synthèse', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const clips: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/audio/voice/')) clips.push(path);
  });
  await recordSpeech(page);
  // Un nouveau prénom dans le menu parent fait dire « Bonjour… » aussitôt.
  const greet = async (lang: string, name: string): Promise<void> => {
    await openGame(page, `seed=3&quality=0&lang=${lang}`);
    await openParentMenu(page);
    await page.getByTestId('parent-name').fill(name);
    await page.getByTestId('parent-ok').click();
    await expect.poll(() => voice(page)).toContain('hello');
  };
  await greet('fr', 'Léa');
  await expect.poll(() => clips).toContain('/audio/voice/helloNoName.mp3');
  expect(await spoken(page)).toEqual([]);

  clips.length = 0;
  await greet('en', 'Zoé');
  await expect.poll(() => clips).toContain('/audio/voice/en/helloNoName.mp3');
  expect(await spoken(page)).toEqual([]);
  expect(clips.filter((c) => !c.startsWith('/audio/voice/en/'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('sur la voie : la langue attend le retour au dépôt', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=3&quality=0&nodepot&timescale=2');
  const heading = page.getByTestId('parent-menu').getByRole('heading');
  await openParentMenu(page);
  await page.getByTestId('parent-locale').selectOption('en');
  await page.keyboard.press('Escape');
  await waitSim(page, 1);
  await openParentMenu(page);
  await expect(heading).toHaveText('Menu parent');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.sessionState()), { timeout: 20_000 })
    .toBe('DEPOT');
  await openParentMenu(page);
  await expect(heading).toHaveText('Parent menu');
  expect(errors).toEqual([]);
});
