import { readFileSync } from 'node:fs';
import { expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import type { PadFixture, ProbePosition } from '../../src/debug/padProbe';

/** Un point de l'écran (px CSS). */
export type Point = { x: number; y: number };

/** Un doigt sur le milieu de l'élément (écran tactile : `test.use({ hasTouch: true })`). */
export async function tap(page: Page, el: Locator): Promise<void> {
  const box = (await el.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** Un doigt posé en `from`, glissé jusqu'à `to` (en quelques pas), puis levé. */
export async function drag(cdp: CDPSession, from: Point, to: Point): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let i = 1; i <= 4; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / 4, y: from.y + ((to.y - from.y) * i) / 4 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Ouvre le jeu (`?debug&` + `query`) et attend qu'il soit prêt. */
export async function openGame(page: Page, query: string): Promise<void> {
  await page.goto(`/?debug&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

/** Erreurs de la console et de la page, relevées pendant tout le test. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

export const state = (page: Page) => page.evaluate(() => window.__tchou!.state());
export const voice = (page: Page) => page.evaluate(() => [...window.__tchou!.voice]);
export const album = (page: Page) => page.evaluate(() => window.__tchou!.album());

/** La somme de l'addition affichée par l'invite du parent (addendum 0.1.1 §P3). */
export async function gateSum(page: Page): Promise<number> {
  await expect(page.getByTestId('parent-gate')).toBeVisible();
  const term = async (id: string) => Number(await page.getByTestId(id).textContent());
  return (await term('gate-a')) + (await term('gate-b'));
}

/** Résout l'addition au clavier (le résultat, puis Entrée) : le menu parent s'ouvre. */
export async function solveGate(page: Page): Promise<void> {
  const answer = page.getByTestId('gate-answer');
  await answer.fill(String(await gateSum(page)));
  await answer.press('Enter');
  await expect(page.getByTestId('parent-menu')).toBeVisible();
}

/** Ctrl+P, puis l'addition : le menu parent est ouvert. */
export async function openParentMenu(page: Page): Promise<void> {
  await page.keyboard.press('Control+KeyP');
  await solveGate(page);
}

/** Temps simulé du jeu (s) : il avance dans tous les états (dépôt et menu parent compris). */
export const simSeconds = (page: Page): Promise<number> =>
  page.evaluate(() => window.__tchou!.state().simSeconds ?? 0);

/**
 * Attend que la logique du jeu ait avancé d'au moins `seconds` en temps simulé : remplace les
 * attentes fixes (`waitForTimeout`), trop courtes sans GPU (quelques images/s) et inutilement
 * longues avec. Sert à laisser passer un appui (la manette est lue à chaque pas) ou la fenêtre
 * anti-martèlement d'une action (`RATE_LIMIT_MS`), ou à vérifier que rien ne se passe.
 */
export async function waitSim(page: Page, seconds: number, timeout = 60_000): Promise<void> {
  const target = (await simSeconds(page)) + seconds;
  await expect
    .poll(() => simSeconds(page), { timeout, intervals: [50, 100, 250, 500] })
    .toBeGreaterThanOrEqual(target);
}

/** Boutons de la manette simulée (disposition standard du W3C). */
export const PAD = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
} as const;

/** Manette simulée : ce que la Gamepad API en montre (`id`, `mapping`), ses boutons et ses axes. */
export interface FakePadSpec {
  readonly id: string;
  readonly mapping: string;
  /** Nombre de boutons (17 par défaut). */
  readonly buttons?: number;
  /** Valeur de chaque axe au repos (une croix sur axe « hat » ne repose pas à 0). */
  readonly axes?: readonly number[];
}

/** Manette Xbox (disposition standard ; l'`id` que Chrome donne à une manette XInput). */
export const XBOX_PAD: FakePadSpec = {
  id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  mapping: 'standard',
};

/**
 * Manettes simulées aux positions 0, 1… (la Gamepad API n'est pas pilotable autrement en
 * headless) ; sans argument, une manette Xbox.
 */
export async function installFakePad(page: Page, ...specs: FakePadSpec[]): Promise<void> {
  const pads = (specs.length > 0 ? specs : [XBOX_PAD]).map((s) => ({
    id: s.id,
    mapping: s.mapping,
    buttons: s.buttons ?? 17,
    axes: [...(s.axes ?? [0, 0, 0, 0])],
  }));
  await page.addInitScript((list) => {
    const fakes = list.map((s, index) => ({
      index,
      id: s.id,
      connected: true,
      mapping: s.mapping,
      timestamp: 0,
      buttons: Array.from({ length: s.buttons }, () => ({
        pressed: false,
        touched: false,
        value: 0,
      })),
      axes: [...s.axes],
      rest: [...s.axes],
    }));
    (window as unknown as { __fakePads: typeof fakes }).__fakePads = fakes;
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [0, 1, 2, 3].map((i) => (fakes[i]?.connected ? fakes[i] : null)),
    });
  }, pads);
}

type FakePad = {
  connected: boolean;
  buttons: { pressed: boolean }[];
  axes: number[];
  rest: number[];
};

/** Un appui : des boutons (indices bruts) et des axes poussés (indice → valeur). */
export interface PadPress {
  readonly pressed: readonly number[];
  readonly axes?: Readonly<Record<number, number>>;
}

/** Un bouton (indice brut), le stick gauche poussé à droite, ou un appui quelconque. */
export type PadInput = number | 'stickRight' | PadPress;

const toPress = (input: PadInput): PadPress =>
  typeof input === 'number'
    ? { pressed: [input] }
    : input === 'stickRight'
      ? { pressed: [], axes: { 0: 1 } }
      : input;

/** Enfonce (ou relâche) ces contrôles seulement : les autres restent comme ils sont. */
async function applyPress(page: Page, input: PadInput, down: boolean, pad: number): Promise<void> {
  await page.evaluate(
    ([press, d, i]) => {
      const fake = (window as unknown as { __fakePads: FakePad[] }).__fakePads[i];
      if (!fake) throw new Error(`manette simulée ${i} absente`);
      for (const b of press.pressed) (fake.buttons[b] as { pressed: boolean }).pressed = d;
      for (const [a, v] of Object.entries(press.axes ?? {}))
        fake.axes[Number(a)] = d ? v : (fake.rest[Number(a)] ?? 0);
    },
    [toPress(input), down, pad] as const,
  );
}

/** Tient ces contrôles enfoncés (accord View + Menu…), jusqu'à `releasePad`. */
export const holdPad = (page: Page, input: PadInput, pad = 0) => applyPress(page, input, true, pad);
export const releasePad = (page: Page, input: PadInput, pad = 0) =>
  applyPress(page, input, false, pad);

/** Débranche ou rebranche la manette simulée `pad`. */
export async function setPadConnected(page: Page, connected: boolean, pad = 0): Promise<void> {
  await page.evaluate(
    ([c, i]) => {
      const fake = (window as unknown as { __fakePads: FakePad[] }).__fakePads[i];
      if (fake) fake.connected = c;
    },
    [connected, pad] as const,
  );
}

/** Appui bref (bouton, stick, ou appui relevé), puis attente de la fenêtre anti-rafale. */
export async function tapPad(page: Page, input: PadInput, pad = 0): Promise<void> {
  // Le temps est lu une fois le bouton enfoncé : lu avant, une image lente (0,7 s simulée à
  // 6 i/s ×4) pouvait passer entre les deux, et le bouton était relâché sans avoir été lu.
  await holdPad(page, input, pad);
  const t0 = (await state(page)).simSeconds!;
  await expect.poll(async () => (await state(page)).simSeconds!).toBeGreaterThan(t0 + 0.1);
  await releasePad(page, input, pad);
  await expect.poll(async () => (await state(page)).simSeconds!).toBeGreaterThan(t0 + 0.5);
}

/** Relevé de la sonde (`tests/unit/input/fixtures/pad-<nom>.json`) : une vraie manette de test. */
export function padFixture(name: string): PadFixture {
  const file = new URL(`../unit/input/fixtures/pad-${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')) as PadFixture;
}

/** La manette simulée qui se présente comme celle du relevé (id, mapping, boutons, axes). */
export const fixturePad = (f: PadFixture): FakePadSpec => ({
  id: f.id,
  mapping: f.mapping,
  buttons: f.buttonCount,
  axes: f.rest.axes,
});

/** L'appui relevé pour cette position (« le bouton du bas »…) sur cette manette. */
export function fixturePress(f: PadFixture, position: ProbePosition): PadPress {
  const step = f.steps.find((s) => s.position === position);
  if (!step || step.skipped) throw new Error(`${f.label} : pas de relevé pour ${position}`);
  return {
    pressed: step.buttons,
    axes: Object.fromEntries(step.axes.map((a) => [a.index, a.value])),
  };
}

/** Actions de J1 appuyées depuis le rang `from` du journal (sans les répétitions). */
export const pressedSince = (page: Page, from: number) =>
  page.evaluate(
    (n) =>
      window
        .__tchou!.actions.slice(n)
        .filter((a) => a.slot === 'P1' && a.phase === 'press')
        .map((a) => a.action),
    from,
  );
/** Rang actuel du journal des actions (à passer ensuite à `pressedSince`). */
export const actionCount = (page: Page) => page.evaluate(() => window.__tchou!.actions.length);

/** Menu parent ouvert, puis « Touches… » (addendum 0.2 §7). */
export async function openBindings(page: Page): Promise<void> {
  await openParentMenu(page);
  await page.getByTestId('parent-bindings').click();
  await expect(page.getByTestId('bindings-panel')).toBeVisible();
}

/** Symbole affiché dans une case du panneau des touches (`key` : clavier, `pad` : manette). */
export const bindingCell = (page: Page, device: 'key' | 'pad', action: string) =>
  page.getByTestId(`bind-${device}-${action}`).locator('[data-symbol]');

/** « Changer » sur cette action, puis ce bouton de la manette (indice brut), tenu puis lâché. */
export async function captureButton(page: Page, action: string, button: number): Promise<void> {
  const change = page.getByTestId(`bind-${action}`);
  await change.click();
  await expect(change).toHaveText('Appuyez…');
  await holdPad(page, button);
  await expect(change).toHaveText('Changer');
  await releasePad(page, button);
  await waitSim(page, 0.2);
}

/** Retour du panneau des touches, puis « Fermer » : le jeu reprend. */
export async function closeBindings(page: Page): Promise<void> {
  await page.getByTestId('bindings-back').click();
  await page.getByTestId('parent-close').click();
  await expect(page.getByTestId('parent-menu')).toBeHidden();
}
