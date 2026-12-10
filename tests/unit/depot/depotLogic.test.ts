import { describe, expect, it } from 'vitest';
import type { Action, ActionPhase } from '../../../src/input/actions';
import { BASE_COLORS } from '../../../src/models/palette';
import { LOCO_IDS, MAX_WAGONS, WAGON_KINDS, type TrainConfig } from '../../../src/train/catalog';
import { DepotLogic, type DepotEffect } from '../../../src/depot/DepotLogic';
import type { DriverLook } from '../../../src/save/schema';

const start: TrainConfig = { loco: 'diesel', wagons: [{ kind: 'logs', color: 'apple' }] };

function depot(
  config: TrainConfig = start,
  letters: readonly string[] = [],
  unlocked: readonly string[] = [],
) {
  const logic = new DepotLogic(
    config,
    () => letters,
    (id) => unlocked.includes(id),
  );
  const press = (action: Action, phase: ActionPhase = 'press'): DepotEffect[] =>
    logic.handle(action, phase);
  return { logic, press };
}

describe('Dépôt — ce que le HUD indique (retour de recette M7 : rien ne montrait les bonus)', () => {
  it('chapeaux : indice à l’étape loco une fois débloqués, il invite tant qu’il n’y a pas de chapeau', () => {
    expect(depot().logic.hatHint).toBe('off');
    const { logic, press } = depot(start, [], ['hats']);
    expect(logic.hatHint).toBe('invite');
    press('LIGHTS_ON');
    expect(logic.look.hat).not.toBe('none');
    expect(logic.hatHint).toBe('on');
    press('ACCELERATE');
    expect(logic.step).toBe('wagons');
    expect(logic.hatHint).toBe('off');
  });

  it('X : ce qu’on entendra en appuyant (le canard une fois débloqué, puis le sifflet)', () => {
    expect(depot().logic.nextWhistle).toBe('normal');
    const { logic, press } = depot(start, [], ['duckWhistle']);
    expect(logic.nextWhistle).toBe('duck');
    expect(press('WHISTLE').at(-1)).toMatchObject({ type: 'whistle', variant: 'duck' });
    expect(logic.nextWhistle).toBe('normal');
    expect(press('WHISTLE').at(-1)).toMatchObject({ type: 'whistle', variant: 'normal' });
    expect(logic.nextWhistle).toBe('duck');
  });
});

describe('Dépôt — étape 1 : choix de la locomotive (GDD §8.3)', () => {
  it('commence sur la loco actuelle ; ←/→ font défiler en boucle, chaque loco siffle', () => {
    const { logic, press } = depot();
    expect(logic.step).toBe('loco');
    expect(logic.shownLoco).toBe('diesel');
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'locoShown', loco: 'express' }]);
    press('JUNCTION_LEFT');
    press('JUNCTION_LEFT');
    expect(logic.shownLoco).toBe('steam');
    // La loco Étoile (surprise) n'est pas encore là : on boucle sur la loco de montagne.
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'locoShown', loco: 'mountain' }]);
  });

  it('A valide la loco et passe aux wagons', () => {
    const { logic, press } = depot();
    press('JUNCTION_RIGHT');
    expect(press('ACCELERATE')).toEqual([{ type: 'locoChosen', loco: 'express' }]);
    expect(logic.step).toBe('wagons');
    expect(logic.config.loco).toBe('express');
  });
});

describe('Dépôt — étape 2 : les wagons', () => {
  const toWagons = (config?: TrainConfig, letters?: readonly string[]) => {
    const d = depot(config, letters);
    d.press('ACCELERATE');
    return d;
  };

  it('←/→ parcourent l’étagère des 8 wagons en boucle', () => {
    const { logic, press } = toWagons();
    expect(logic.shelfKind).toBe(WAGON_KINDS[0]);
    expect(logic.shelf).toHaveLength(8);
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'shelfMoved', kind: 'caboose' }]);
    press('JUNCTION_RIGHT');
    press('JUNCTION_RIGHT');
    expect(logic.shelfKind).toBe(WAGON_KINDS[1]);
  });

  it('↑/↓ changent la couleur du wagon choisi et la voix la dit', () => {
    const { logic, press } = toWagons();
    const c0 = logic.shelfColor;
    const i = BASE_COLORS.indexOf(c0);
    const next = BASE_COLORS[(i + 1) % BASE_COLORS.length];
    expect(press('LIGHTS_ON')).toEqual([{ type: 'colorChanged', color: next }]);
    expect(press('LIGHTS_OFF')).toEqual([{ type: 'colorChanged', color: c0 }]);
    // Clavier : H fait défiler les couleurs.
    expect(press('LIGHTS_TOGGLE')).toEqual([{ type: 'colorChanged', color: next }]);
  });

  it('A attache le wagon choisi (couleur comprise) et compte', () => {
    const { logic, press } = toWagons();
    press('JUNCTION_RIGHT'); // bétail
    press('LIGHTS_ON');
    const color = logic.shelfColor;
    expect(press('ACCELERATE')).toEqual([
      { type: 'wagonAttached', wagon: { kind: 'cattle', color }, count: 2 },
    ]);
    expect(logic.config.wagons).toEqual([
      { kind: 'logs', color: 'apple' },
      { kind: 'cattle', color },
    ]);
  });

  it('comptage correct de 1 à 8, puis « le train est plein » sans rien refuser sèchement', () => {
    const { logic, press } = toWagons({ loco: 'steam', wagons: [] });
    const counts: number[] = [];
    for (let i = 0; i < MAX_WAGONS; i++) {
      const [effect] = press('ACCELERATE');
      if (effect?.type === 'wagonAttached') counts.push(effect.count);
    }
    expect(counts).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(press('ACCELERATE')).toEqual([{ type: 'trainFull' }]);
    expect(logic.config.wagons).toHaveLength(MAX_WAGONS);
  });

  it('B retire le dernier wagon ; sans wagon, B revient au choix de la loco', () => {
    const { logic, press } = toWagons();
    expect(press('BRAKE')).toEqual([{ type: 'wagonRemoved', count: 0 }]);
    expect(logic.config.wagons).toEqual([]);
    expect(press('BRAKE')).toEqual([{ type: 'backToLoco', loco: 'diesel' }]);
    expect(logic.step).toBe('loco');
  });

  it('wagon-lettres : ↑/↓ font défiler les lettres collectées (couleur si aucune)', () => {
    const letters = toWagons(start, ['D', 'A', 'N']);
    const i = WAGON_KINDS.indexOf('letters');
    for (let k = 0; k < i; k++) letters.press('JUNCTION_RIGHT');
    expect(letters.logic.shelfKind).toBe('letters');
    expect(letters.press('LIGHTS_ON')).toEqual([{ type: 'letterChanged', letter: 'A' }]);
    expect(letters.press('LIGHTS_OFF')).toEqual([{ type: 'letterChanged', letter: 'D' }]);
    const [attached] = letters.press('ACCELERATE');
    expect(attached).toMatchObject({
      type: 'wagonAttached',
      wagon: { kind: 'letters', letter: 'D' },
    });

    const empty = toWagons(start, []);
    for (let k = 0; k < i; k++) empty.press('JUNCTION_RIGHT');
    expect(empty.press('LIGHTS_ON')[0]?.type).toBe('colorChanged');
  });
});

describe('Dépôt — sortie et garde-fous', () => {
  it('Y repart avec le train composé (« En route ! ») ; Menu ouvre l’album (0.3 D)', () => {
    const { press } = depot();
    press('JUNCTION_RIGHT'); // la loco montrée est prise même sans A
    expect(press('CAMERA')).toEqual([
      { type: 'exit', config: { loco: 'express', wagons: [{ kind: 'logs', color: 'apple' }] } },
    ]);
  });

  it('X fait siffler la loco montrée', () => {
    const { press } = depot();
    expect(press('WHISTLE')).toEqual([{ type: 'whistle', loco: 'diesel', variant: 'normal' }]);
  });

  it('un bouton maintenu ne répète pas (un appui = une action)', () => {
    const { logic, press } = depot();
    press('ACCELERATE');
    expect(press('ACCELERATE', 'repeat')).toEqual([]);
    expect(logic.config.wagons).toHaveLength(1);
  });

  it('ne modifie jamais la configuration de départ', () => {
    const config: TrainConfig = { loco: 'tram', wagons: [{ kind: 'toys', color: 'violet' }] };
    const { press } = depot(config);
    press('ACCELERATE');
    press('BRAKE');
    expect(config.wagons).toHaveLength(1);
  });
});

describe('Dépôt — surprises (GDD §12) : elles apparaissent une fois débloquées', () => {
  it('la loco Étoile prend sa place sur la plaque tournante', () => {
    const { logic, press } = depot({ loco: 'mountain', wagons: [] }, [], ['starLoco']);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'locoShown', loco: 'star' }]);
    expect(press('JUNCTION_RIGHT')).toEqual([{ type: 'locoShown', loco: 'steam' }]);
    press('JUNCTION_LEFT');
    press('ACCELERATE');
    expect(logic.config.loco).toBe('star');
    expect(LOCO_IDS).toContain('star');
  });

  it('le wagon arc-en-ciel s’ajoute au bout de l’étagère ; ↑/↓ ne lui font rien', () => {
    const { logic, press } = depot({ loco: 'steam', wagons: [] }, [], ['rainbowWagon']);
    press('ACCELERATE');
    expect(logic.shelf.map((s) => s.kind).at(-1)).toBe('rainbow');
    expect(press('JUNCTION_LEFT')).toEqual([{ type: 'shelfMoved', kind: 'rainbow' }]);
    expect(logic.shelfSlot).toBe(8);
    expect(press('LIGHTS_ON')).toEqual([]);
    expect(press('ACCELERATE')).toEqual([
      { type: 'wagonAttached', wagon: { kind: 'rainbow', color: logic.shelfColor }, count: 1 },
    ]);
  });

  it('un train sauvegardé avec une surprise reste tel quel', () => {
    const { logic } = depot({ loco: 'star', wagons: [{ kind: 'rainbow', color: 'sky' }] });
    expect(logic.shownLoco).toBe('star');
    expect(logic.config.wagons).toEqual([{ kind: 'rainbow', color: 'sky' }]);
  });
});

describe('Dépôt — sifflet canard et chapeaux (surprises, GDD §12)', () => {
  const withLook = (
    unlocked: readonly string[],
    look: DriverLook = { whistle: 'normal', hat: 'none' },
  ) =>
    new DepotLogic(
      start,
      () => [],
      (id) => unlocked.includes(id),
      look,
    );

  it('X siffle ; sans le canard débloqué, le sifflet reste celui de la loco', () => {
    const logic = withLook([]);
    expect(logic.handle('WHISTLE', 'press')).toEqual([
      { type: 'whistle', loco: 'diesel', variant: 'normal' },
    ]);
    expect(logic.look.whistle).toBe('normal');
  });

  it('canard débloqué : chaque X passe du sifflet au canard et inversement, et siffle', () => {
    const logic = withLook(['duckWhistle']);
    expect(logic.handle('WHISTLE', 'press')).toEqual([
      { type: 'whistleChanged', variant: 'duck' },
      { type: 'whistle', loco: 'diesel', variant: 'duck' },
    ]);
    expect(logic.look.whistle).toBe('duck');
    expect(logic.handle('WHISTLE', 'press')[0]).toEqual({
      type: 'whistleChanged',
      variant: 'normal',
    });
  });

  it('chapeaux débloqués : ↑/↓ à l’étape loco changent le chapeau du conducteur', () => {
    const logic = withLook(['hats']);
    expect(logic.handle('LIGHTS_ON', 'press')).toEqual([{ type: 'hatChanged', hat: 'topHat' }]);
    expect(logic.handle('LIGHTS_ON', 'press')).toEqual([{ type: 'hatChanged', hat: 'cap' }]);
    expect(logic.handle('LIGHTS_OFF', 'press')).toEqual([{ type: 'hatChanged', hat: 'topHat' }]);
    expect(logic.handle('LIGHTS_OFF', 'press')).toEqual([{ type: 'hatChanged', hat: 'none' }]);
    expect(logic.handle('LIGHTS_OFF', 'press')).toEqual([{ type: 'hatChanged', hat: 'crown' }]);
    expect(logic.look.hat).toBe('crown');
  });

  it('sans les chapeaux, ↑/↓ à l’étape loco ne font rien', () => {
    expect(withLook([]).handle('LIGHTS_ON', 'press')).toEqual([]);
  });

  it('le choix sauvegardé est repris', () => {
    const logic = withLook(['hats', 'duckWhistle'], { whistle: 'duck', hat: 'cap' });
    expect(logic.look).toEqual({ whistle: 'duck', hat: 'cap' });
  });
});
