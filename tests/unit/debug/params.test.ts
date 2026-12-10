import { describe, expect, it } from 'vitest';
import { parseDebugParams } from '../../../src/debug/params';
import { STICKERS } from '../../../src/stickers/catalog';

describe('parseDebugParams (URL)', () => {
  it('valeurs par défaut sans paramètre', () => {
    expect(parseDebugParams('')).toEqual({
      debug: false,
      seed: null,
      timeScale: 1,
      autodrive: false,
      autodriveStation: false,
      biome: null,
      depot: true,
      time: null,
      event: null,
      weather: null,
      quality: null,
      edu: null,
      name: null,
      copilot: null,
      controls: null,
      unlock: [],
      stickers: [],
      wagons: null,
      letters: null,
      session: null,
      view: null,
      freeze: null,
      scene: null,
      hat: null,
      home: false,
      off: [],
    });
  });

  it('lit ?stickers= (autocollants pour la partie, sauvegarde inchangée)', () => {
    expect(parseDebugParams('?stickers=all', false).stickers).toHaveLength(STICKERS.length);
    expect(parseDebugParams('?stickers=rain,cow,nope', false).stickers).toEqual(['cow', 'rain']);
  });

  it('lit ?letters= (lettres du wagon-lettres, pour la partie)', () => {
    expect(parseDebugParams('?letters=all').letters).toHaveLength(26);
    expect(parseDebugParams('?letters=c,A,é').letters).toEqual(['A', 'C']);
    expect(parseDebugParams('?letters=').letters).toBeNull();
  });

  it('lit ?wagons= (composition pour la partie, sauvegarde inchangée, 0.3 §8)', () => {
    // L'ordre et les doublons comptent ; les couleurs vont à tour de rôle.
    expect(parseDebugParams('?wagons=cars,nope,cattle,cars').wagons).toEqual([
      { kind: 'cars', color: 'tomato' },
      { kind: 'cattle', color: 'sky' },
      { kind: 'cars', color: 'sun' },
    ]);
    expect(parseDebugParams(`?wagons=${'cattle,'.repeat(12)}`).wagons).toHaveLength(8);
    expect(parseDebugParams('?wagons=nope').wagons).toBeNull();
    expect(parseDebugParams('?wagons=').wagons).toBeNull();
  });

  it('lit ?edu= (moment d’éveil) et ?name= (prénom de recette)', () => {
    expect(parseDebugParams('?edu=balloon').edu).toBe('balloon');
    expect(parseDebugParams('?edu=color').edu).toBe('color');
    expect(parseDebugParams('?edu=dance').edu).toBeNull();
    expect(parseDebugParams('?name=L%C3%A9a').name).toBe('Léa');
    expect(parseDebugParams('?name=%20%20').name).toBeNull();
  });

  it('lit ?debug et ?autodrive (présence = vrai)', () => {
    const p = parseDebugParams('?debug&autodrive');
    expect(p.debug).toBe(true);
    expect(p.autodrive).toBe(true);
    expect(p.autodriveStation).toBe(false);
  });

  it('?autodrive=station : l’autodrive s’arrête à chaque gare (e2e, captures, 0.3 §9)', () => {
    const p = parseDebugParams('?autodrive=station');
    expect(p.autodrive).toBe(true);
    expect(p.autodriveStation).toBe(true);
    expect(p.depot).toBe(false);
  });

  it('lit une seed entière 32 bits non signée', () => {
    expect(parseDebugParams('?seed=42').seed).toBe(42);
    expect(parseDebugParams('?seed=4294967295').seed).toBe(4294967295);
  });

  it('refuse une seed invalide (repli sur une seed aléatoire)', () => {
    for (const bad of ['abc', '-1', '1.5', '4294967296', '']) {
      expect(parseDebugParams(`?seed=${bad}`).seed).toBeNull();
    }
  });

  it('lit une accélération du temps bornée à [0.1, 32]', () => {
    expect(parseDebugParams('?timescale=8').timeScale).toBe(8);
    expect(parseDebugParams('?timescale=1000').timeScale).toBe(32);
    expect(parseDebugParams('?timescale=0.001').timeScale).toBe(0.1);
    expect(parseDebugParams('?timescale=abc').timeScale).toBe(1);
  });

  it('lit un biome de départ valide (?biome=forest), ignore le reste', () => {
    expect(parseDebugParams('?biome=forest').biome).toBe('forest');
    expect(parseDebugParams('?biome=mountain').biome).toBe('mountain');
    expect(parseDebugParams('?biome=lune').biome).toBeNull();
  });
});

describe('Dépôt au démarrage (écran titre, GDD §14)', () => {
  it('par défaut, la partie commence au dépôt', () => {
    expect(parseDebugParams('').depot).toBe(true);
  });
  it('?nodepot ou ?autodrive commencent directement sur la voie', () => {
    expect(parseDebugParams('?nodepot').depot).toBe(false);
    expect(parseDebugParams('?autodrive').depot).toBe(false);
  });
});

describe('Heure de départ (?time=, recette du jour/nuit)', () => {
  it('lit une heure du cycle en secondes, bornée à [0, 600[', () => {
    expect(parseDebugParams('?time=500').time).toBe(500);
    expect(parseDebugParams('?time=0').time).toBe(0);
    expect(parseDebugParams('?time=900').time).toBeNull();
    expect(parseDebugParams('?time=nuit').time).toBeNull();
    expect(parseDebugParams('').time).toBeNull();
  });
});

describe('Événement forcé (?event=, recette des événements spontanés)', () => {
  it('lit un type d’événement connu, ignore le reste', () => {
    expect(parseDebugParams('?event=cowOnTrack').event).toBe('cowOnTrack');
    expect(parseDebugParams('?event=plane').event).toBe('plane');
    expect(parseDebugParams('?event=dragon').event).toBeNull();
    expect(parseDebugParams('').event).toBeNull();
  });
});

describe('Météo forcée (?weather=, addendum 0.3 §4)', () => {
  it('lit rain, snow et clear, ignore le reste', () => {
    expect(parseDebugParams('?weather=rain').weather).toBe('rain');
    expect(parseDebugParams('?weather=snow').weather).toBe('snow');
    expect(parseDebugParams('?weather=clear').weather).toBe('clear');
    expect(parseDebugParams('?weather=storm').weather).toBeNull();
    expect(parseDebugParams('').weather).toBeNull();
  });
});

describe('Qualité imposée (?quality=, plan M4.6)', () => {
  it('niveau 0 à 4 figé ; sinon adaptative', () => {
    expect(parseDebugParams('?quality=0').quality).toBe(0);
    expect(parseDebugParams('?quality=4').quality).toBe(4);
    expect(parseDebugParams('?quality=9').quality).toBeNull();
    expect(parseDebugParams('?quality=haute').quality).toBeNull();
    expect(parseDebugParams('').quality).toBeNull();
  });
});

describe('Copilote imposé (?copilot=, recette M6)', () => {
  it('manette 2, clavier + souris ou désactivé ; sinon la sauvegarde décide', () => {
    expect(parseDebugParams('?copilot=pad2').copilot).toBe('pad2');
    expect(parseDebugParams('?copilot=keyboard').copilot).toBe('keyboard');
    expect(parseDebugParams('?copilot=off').copilot).toBe('off');
    expect(parseDebugParams('?copilot=souris').copilot).toBeNull();
  });
});

describe('Commandes imposées (?controls=, 0.8)', () => {
  it('tactile ou manette-clavier ; sinon la sauvegarde décide', () => {
    expect(parseDebugParams('?controls=touch').controls).toBe('touch');
    expect(parseDebugParams('?controls=classic').controls).toBe('classic');
    expect(parseDebugParams('?controls=auto').controls).toBeNull();
    expect(parseDebugParams('?controls=souris').controls).toBeNull();
  });
});

describe('Rendu coupé (?off=, taches du halo sur l’iPad, 0.8.1)', () => {
  it('le faisceau, le halo, l’anticrénelage, seuls ou ensemble ; rien par défaut', () => {
    expect(parseDebugParams('?off=beam').off).toEqual(['beam']);
    expect(parseDebugParams('?off=halo').off).toEqual(['halo']);
    expect(parseDebugParams('?off=aa').off).toEqual(['aa']);
    expect(parseDebugParams('?off=beam,halo,aa').off).toEqual(['beam', 'halo', 'aa']);
    expect(parseDebugParams('?off=halo,phare,halo').off).toEqual(['halo']);
    expect(parseDebugParams('?off=').off).toEqual([]);
  });

  it('lu aussi hors développement : la préversion de l’iPad est un build', () => {
    expect(parseDebugParams('?off=aa', false).off).toEqual(['aa']);
  });
});

describe('Surprises débloquées pour la partie (?unlock=, raccourci debug M7)', () => {
  it('all, ou une liste ; rien par défaut', () => {
    expect(parseDebugParams('?unlock=all').unlock).toHaveLength(7);
    expect(parseDebugParams('?unlock=candyLand').unlock).toEqual(['candyLand']);
    expect(parseDebugParams('?unlock=hats').unlock).toEqual(['hats']);
    expect(parseDebugParams('').unlock).toEqual([]);
  });
});

describe('Scène déterministe pour les captures (addendum 0.1.1 §A2, développement seulement)', () => {
  const dev = (search: string) => parseDebugParams(search, true);

  it('?hour= (0 à 24) donne l’heure du cycle : jour de 6 h à 18 h centré sur midi, nuit à minuit', () => {
    expect(dev('?hour=6').time).toBe(0);
    expect(dev('?hour=12').time).toBe(180);
    expect(dev('?hour=18').time).toBe(360);
    expect(dev('?hour=21').time).toBe(450);
    expect(dev('?hour=24').time).toBe(495);
    expect(dev('?hour=0').time).toBe(495);
    expect(dev('?hour=5').time).toBe(570);
    expect(dev('?hour=5.5').time).toBe(585);
    expect(dev('?hour=25').time).toBeNull();
    expect(dev('?hour=midi').time).toBeNull();
  });

  it('?time= garde la priorité sur ?hour=', () => {
    expect(dev('?time=100&hour=12').time).toBe(100);
  });

  it('lit ?view=, ?freeze=1 (avec ?advance= en secondes) et ?scene=gallery', () => {
    const p = dev('?view=cab&freeze=1&advance=12.5&scene=gallery');
    expect(p.view).toBe('cab');
    expect(p.freeze).toEqual({ advance: 12.5 });
    expect(p.scene).toBe('gallery');
    expect(dev('?view=drone').view).toBeNull();
    expect(dev('?freeze=1').freeze).toEqual({ advance: 0 });
    expect(dev('?freeze=1&advance=-3').freeze).toEqual({ advance: 0 });
    expect(dev('?freeze=1&advance=9999').freeze).toEqual({ advance: 0 });
    expect(dev('?advance=10').freeze).toBeNull();
    expect(dev('?scene=atelier').scene).toBeNull();
    expect(dev('?scene=padprobe').scene).toBe('padprobe');
  });

  it('hors développement, ils sont ignorés', () => {
    expect(parseDebugParams('?scene=padprobe').scene).toBeNull();
    expect(parseDebugParams('?hour=12&view=cab&freeze=1&scene=gallery')).toMatchObject({
      time: null,
      view: null,
      freeze: null,
      scene: null,
      hat: null,
      home: false,
    });
  });

  it('?hat= : le chapeau du conducteur dans la galerie (captures), en développement', () => {
    expect(dev('?scene=gallery&hat=crown').hat).toBe('crown');
    expect(dev('?hat=none').hat).toBeNull();
    expect(dev('?hat=beret').hat).toBeNull();
    expect(parseDebugParams('?hat=cap').hat).toBeNull();
  });

  it('?home=1 : la remise de fin de session tout de suite (captures), en développement', () => {
    expect(dev('?home=1').home).toBe(true);
    expect(dev('').home).toBe(false);
    expect(parseDebugParams('?home=1').home).toBe(false);
  });
});

describe('Minuteur de session en secondes (?session=, recette de la fin douce M7)', () => {
  it('5 à 3600 s ; sinon le menu parent décide', () => {
    expect(parseDebugParams('?session=30').session).toBe(30);
    expect(parseDebugParams('?session=2').session).toBeNull();
    expect(parseDebugParams('?session=abc').session).toBeNull();
    expect(parseDebugParams('').session).toBeNull();
  });
});
