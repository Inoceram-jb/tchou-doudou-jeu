import type { Action } from './actions';
import { P1_KEYBOARD, P1_PAD, type Binding, type BindingSet } from './bindings';
import { PAD_BUTTONS, vendorProduct } from './padProfiles';

/**
 * Configuration des touches de J1 (addendum 0.2 §7, logique pure). Le parent choisit, action
 * par action, le contrôle qui remplace le **premier** de ses contrôles par défaut (`bindings.ts`) ;
 * les suivants (stick gauche à l'aiguillage, Entrée du pavé au dépôt) restent, sauf s'ils sont
 * repris par une autre action. En cas de conflit, les deux actions échangent leurs contrôles.
 * Fixes : le menu parent (Ctrl+P, View + Menu 3 s) ; View et Guide ne se prennent pas.
 */

/** Choix du parent : action → contrôle (manette : nom de `PadReader` ; clavier : `event.code`). */
export type ControlMap = Readonly<Partial<Record<Action, string>>>;

/** Un appareil de J1 : sa table par défaut et les contrôles qu'on peut y choisir. */
export interface DeviceDefaults {
  readonly set: BindingSet;
  accepts(control: string): boolean;
}

/** Actions qui ne se règlent pas. */
const FIXED_ACTIONS: ReadonlySet<Action> = new Set(['PARENT_MENU']);

/** View : accord du menu parent ; Guide : ouvre la barre de jeu de Windows. */
const RESERVED_PAD: ReadonlySet<string> = new Set(['VIEW', 'GUIDE']);
const PAD_CONTROLS: ReadonlySet<string> = new Set([
  ...PAD_BUTTONS.filter((b) => !RESERVED_PAD.has(b)),
  'DPAD_UP',
  'DPAD_DOWN',
  'DPAD_LEFT',
  'DPAD_RIGHT',
  'STICK_LEFT',
  'STICK_RIGHT',
]);
/** Bouton brut qu'aucune position ne nomme (`PadReader`), jusqu'à l'indice 31. */
const RAW_BUTTON = /^BTN([0-9]|[12][0-9]|3[01])$/;
/**
 * Touches qu'on peut choisir : lettres, chiffres, flèches, Espace, Entrée, Retour arrière. Le pavé
 * numérique est au copilote ; Échap, Tab, les touches F et les modificateurs restent au navigateur.
 */
const KEY_CODE = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Backspace)$/;

export const PAD_DEFAULTS: DeviceDefaults = {
  set: P1_PAD,
  accepts: (c) => PAD_CONTROLS.has(c) || RAW_BUTTON.test(c),
};
export const KEYBOARD_DEFAULTS: DeviceDefaults = {
  set: P1_KEYBOARD,
  accepts: (c) => KEY_CODE.test(c),
};

/** Actions réglables sur cet appareil, dans l'ordre de sa table. */
export function bindableActions(device: DeviceDefaults): Action[] {
  const out: Action[] = [];
  for (const b of device.set.bindings) {
    if (!FIXED_ACTIONS.has(b.action) && !out.includes(b.action)) out.push(b.action);
  }
  return out;
}

const defaultPrimary = (device: DeviceDefaults, action: Action): string | undefined =>
  device.set.bindings.find((b) => b.action === action)?.control;

/** Le contrôle principal de l'action : celui du parent, sinon le premier par défaut. */
export function primaryControl(
  device: DeviceDefaults,
  map: ControlMap,
  action: Action,
): string | undefined {
  return map[action] ?? defaultPrimary(device, action);
}

/**
 * L'action prend ce contrôle ; celle qui l'avait en principal reçoit l'ancien contrôle de
 * l'action (échange). Un choix égal au défaut est effacé. Sans effet : action fixe ou absente de
 * l'appareil, contrôle refusé, ou déjà le sien.
 */
export function assignControl(
  device: DeviceDefaults,
  map: ControlMap,
  action: Action,
  control: string,
): ControlMap {
  const actions = bindableActions(device);
  if (!actions.includes(action) || !device.accepts(control)) return map;
  const current = primaryControl(device, map, action);
  if (current === undefined || current === control) return map;
  const next: Partial<Record<Action, string>> = { ...map, [action]: control };
  for (const other of actions) {
    if (other !== action && primaryControl(device, map, other) === control) next[other] = current;
  }
  for (const a of actions) if (next[a] === defaultPrimary(device, a)) delete next[a];
  return next;
}

/**
 * Table de l'appareil avec les choix du parent (avant `InputMapper`). Menu ne compte pas quand
 * View est tenu, quelle que soit son action : View + Menu ouvre le menu parent.
 */
export function mergeBindings(device: DeviceDefaults, map: ControlMap): BindingSet {
  if (Object.keys(map).length === 0) return device.set;
  const taken = new Set(Object.values(map));
  const bound = new Set<string>();
  const firsts = new Set<Action>();
  const out: Binding[] = [];
  for (const b of device.set.bindings) {
    if (FIXED_ACTIONS.has(b.action)) {
      out.push(b);
      continue;
    }
    const chosen = firsts.has(b.action) ? undefined : map[b.action];
    firsts.add(b.action);
    const control = chosen ?? b.control;
    if ((chosen === undefined && taken.has(control)) || bound.has(control)) continue;
    bound.add(control);
    out.push(
      control === 'MENU'
        ? { control, action: b.action, unlessDown: 'VIEW' }
        : { control, action: b.action },
    );
  }
  return { bindings: out, chords: device.set.chords };
}

const MAX_KEY_LENGTH = 80;

/**
 * Clé d'une manette dans la sauvegarde : `vendor:product` quand Chrome le donne, sinon son nom
 * (une manette X-input n'en a pas : toutes les manettes X-input partagent donc leurs réglages).
 */
export function padKey(id: string): string {
  const vp = vendorProduct(id);
  if (vp) return `${vp.vendor}:${vp.product}`;
  const name = id.trim().slice(0, MAX_KEY_LENGTH);
  return name === '' ? '?' : name;
}
