import {
  DEFAULT_BINDINGS,
  padSettings,
  setKeyboardControl,
  setPadControl,
  setPadGlyphs,
  type BindingsSettings,
} from '../input/bindingSettings';
import type { InputSystem } from '../input/InputSystem';
import type { SaveSync } from '../save/SaveSync';
import type { BindingsHost } from './BindingsPanel';

/** Le panneau des touches branché sur l'entrée et la sauvegarde : chaque choix vaut tout de suite. */
export function bindingsHost(input: InputSystem, save: SaveSync): BindingsHost {
  const current = (): BindingsSettings => save.data.settings.bindings;
  const apply = (next: BindingsSettings): void => {
    save.setBindings(next);
    input.setBindings(save.data.settings.bindings);
  };
  return {
    keyboard: () => input.keyboardBindings,
    pad: () => {
      const pad = input.settingsPad();
      const key = pad === null ? null : input.gamepads.key(pad);
      const detected = pad === null ? null : input.gamepads.family(pad);
      const family = pad === null ? null : input.family(pad);
      if (pad === null || key === null || detected === null || family === null) return null;
      return {
        key,
        name: input.gamepads.name(pad) ?? key,
        detected,
        glyphs: padSettings(current(), key).glyphs,
        family,
        set: input.padBindings(pad),
      };
    },
    setKey: (action, code) => apply(setKeyboardControl(current(), action, code)),
    setPadControl: (key, action, control) => apply(setPadControl(current(), key, action, control)),
    setGlyphs: (key, choice) => apply(setPadGlyphs(current(), key, choice)),
    reset: () => apply(DEFAULT_BINDINGS),
    capturePad: (onPress) =>
      input.capture.start(({ pad, control }) => {
        const key = input.gamepads.key(pad);
        return key !== null && onPress(key, control);
      }),
    cancelCapture: () => input.capture.cancel(),
  };
}
