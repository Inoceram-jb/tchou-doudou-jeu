/**
 * Ce qui est écrit sur une touche lettre (`event.key`) pour son `event.code`, qui est une position
 * QWERTY : sur un clavier AZERTY, KeyQ porte un A. Appris de la disposition du clavier (Chrome,
 * `navigator.keyboard.getLayoutMap`) et de chaque appui ; sinon, la lettre du code.
 */
const labels = new Map<string, string>();
let version = 0;

const LETTER_CODE = /^Key[A-Z]$/;

export function learnKeyLabel(code: string, key: string): void {
  if (!LETTER_CODE.test(code) || key.length !== 1) return;
  const label = key.toUpperCase();
  if (labels.get(code) === label) return;
  labels.set(code, label);
  version++;
}

/** L'inscription de la touche, si on la connaît. */
export const keyLabel = (code: string): string | undefined => labels.get(code);

/** Change quand une inscription est apprise (le HUD se redessine). */
export const keyLabelsVersion = (): number => version;

interface LayoutKeyboard {
  getLayoutMap?(): Promise<ReadonlyMap<string, string>>;
}

/** Une fois au démarrage ; sans cette API (Firefox, tests), rien. */
export function loadKeyboardLayout(): void {
  try {
    const keyboard = (globalThis.navigator as { keyboard?: LayoutKeyboard } | undefined)?.keyboard;
    void keyboard
      ?.getLayoutMap?.()
      .then((map) => map.forEach((key, code) => learnKeyLabel(code, key)))
      .catch(() => undefined);
  } catch {
    // Pas de disposition connue : les lettres des codes.
  }
}
