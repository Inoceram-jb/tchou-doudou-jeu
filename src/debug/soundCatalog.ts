import type { AmbienceLayer } from '../audio/ambience';
import type { EduSynth } from '../audio/eduSounds';
import {
  BOING_SAMPLE,
  RAIL_SAMPLE,
  SHUTTER_SAMPLE,
  TAC_SAMPLE,
  whistleSample,
} from '../audio/soundFiles';
import type { AnimalSound } from '../life/agentKinds';
import type { WhistleVariant } from '../save/schema';
import type { LocoId } from '../train/catalog';
import type { HornVoice } from '../wagons/WagonEvents';

/**
 * Inventaire des sons du jeu (addendum 0.6 §5, jalon A) : chaque bruitage, cri et ambiance,
 * ce qu'il signale, le fichier qui le remplacerait, et comment `?scene=sounds` le joue avec
 * le vrai `AudioManager`. Un test compare la liste aux sons du code, pour ne rien oublier.
 */
export type SoundPlay =
  | { kind: 'animal'; sound: AnimalSound }
  | { kind: 'edu'; name: EduSynth }
  | { kind: 'whistle'; loco: LocoId; variant: WhistleVariant }
  /** Trois « ta-dam » : lent, moyen, rapide (force et écart du rythme des rails). */
  | { kind: 'taDam' }
  | { kind: 'click' }
  | { kind: 'shutter' }
  | { kind: 'clack' }
  | { kind: 'tacs'; couplings: number }
  | { kind: 'boing' }
  /** Quatre coups, toutes les 0,45 s, comme au passage à niveau. */
  | { kind: 'crossing' }
  | { kind: 'horn'; voice: HornVoice }
  | { kind: 'spray'; seconds: number }
  | { kind: 'sleighBells' }
  | { kind: 'ambience'; layer: AmbienceLayer };

export type SoundFamily = 'Cris' | 'Éveil' | 'Sifflets' | 'Train et dépôt' | 'Monde' | 'Ambiances';

/** Méthode de `AudioManager` appelée (le test vérifie qu'aucune n'est oubliée). */
export type SoundMethod =
  | 'playAnimal'
  | 'playEdu'
  | 'playWhistle'
  | 'playTaDam'
  | 'playClick'
  | 'playShutter'
  | 'playClack'
  | 'playCouplingTacs'
  | 'playBoing'
  | 'playCrossingBell'
  | 'playHorn'
  | 'playSpray'
  | 'playSleighBells'
  | 'updateAmbience';

export interface SoundEntry {
  readonly id: string;
  readonly family: SoundFamily;
  readonly label: string;
  /** Ce que le son signale dans le jeu. */
  readonly meaning: string;
  /** Nom du fichier qui remplace la synthèse (`public/audio/<dossier>/<nom>.mp3`) ; `null` : synthèse seule (son gardé, inventaire 0.6). */
  readonly file: string | null;
  readonly folder: 'sfx' | 'ambience';
  readonly method: SoundMethod;
  readonly play: SoundPlay;
}

export type Verdict = 'garder' | 'revoir' | 'refaire';
export const VERDICTS: readonly Verdict[] = ['garder', 'revoir', 'refaire'];
export type AudioFiles = Readonly<Record<'sfx' | 'ambience', readonly string[]>>;

const animal = (sound: AnimalSound, label: string, meaning: string): SoundEntry => ({
  id: sound,
  family: 'Cris',
  label,
  meaning,
  file: sound,
  folder: 'sfx',
  method: 'playAnimal',
  play: { kind: 'animal', sound },
});
const edu = (name: EduSynth, label: string, meaning: string): SoundEntry => ({
  id: name,
  family: 'Éveil',
  label,
  meaning,
  file: name,
  folder: 'sfx',
  method: 'playEdu',
  play: { kind: 'edu', name },
});
const whistle = (loco: LocoId, label: string, meaning: string): SoundEntry => ({
  id: `whistle-${loco}`,
  family: 'Sifflets',
  label,
  meaning,
  file: whistleSample(loco, 'normal'),
  folder: 'sfx',
  method: 'playWhistle',
  play: { kind: 'whistle', loco, variant: 'normal' },
});
const ambience = (layer: AmbienceLayer, label: string, meaning: string): SoundEntry => ({
  id: layer,
  family: 'Ambiances',
  label,
  meaning,
  file: layer,
  folder: 'ambience',
  method: 'updateAmbience',
  play: { kind: 'ambience', layer },
});
const other = (
  family: SoundFamily,
  id: string,
  label: string,
  meaning: string,
  file: string | null,
  method: SoundMethod,
  play: SoundPlay,
): SoundEntry => ({ id, family, label, meaning, file, folder: 'sfx', method, play });

export const SOUND_CATALOG: readonly SoundEntry[] = [
  animal('moo', 'Meuh', 'Vache (campagne)'),
  animal('baa', 'Bêê', 'Mouton (campagne)'),
  animal('cluck', 'Cot cot', 'Poule (campagne)'),
  animal('tweet', 'Cui-cui', 'Oiseau'),
  animal('woof', 'Ouaf', 'Chien'),
  animal('yay', 'Youpi', 'Enfant qui salue le train'),
  animal('hello', 'Coucou', 'Passant qui salue ; aussi le « coucou » des passagers en gare'),
  animal('marmot', 'Sifflement', 'Marmotte (montagne)'),
  animal('bleat', 'Bêê aigu', 'Chèvre (montagne)'),
  animal('hoot', 'Hou hou', 'Hibou (la nuit)'),
  animal('grumble', 'Grognement', 'Chameau (désert)'),
  animal('yip', 'Jappement', 'Fennec (désert)'),
  animal('toot', 'Corne', 'Bateau (mer)'),
  animal('gull', 'Cri de mouette', 'Mouette (mer)'),
  animal('dolphin', 'Clic-clic', 'Dauphins qui sautent (événement)'),
  animal('boing', 'Boing', 'Ourson en gélatine (pays des Bonbons)'),
  edu('pop', 'Pop', 'Ballon éclaté ; autocollant posé dans l’album'),
  edu('cheer', 'Bravo !', 'Fin d’un moment d’éveil, fête, gare'),
  edu('fanfare', 'Fanfare', 'Tous les passagers sont à bord, en gare'),
  edu('stationWhistle', 'Sifflet du chef de gare', 'Départ de la gare'),
  edu('firework', 'Feu d’artifice', 'Fête de nuit, borne kilométrique'),
  edu('ding', 'Ding', 'Lettre ramassée, bonne réponse, voyageur compté'),
  edu('magic', 'Magie', 'Bouton magique du copilote'),
  whistle('steam', 'Sifflet vapeur', 'Loco à vapeur (bouton du sifflet)'),
  whistle('diesel', 'Corne diesel', 'Loco diesel'),
  whistle('express', 'Corne express', 'Loco express'),
  whistle('tram', 'Cloche du tram', 'Tram'),
  whistle('mountain', 'Sifflet montagne', 'Loco de montagne'),
  whistle('star', 'Sifflet étoile', 'Loco étoile (déblocage)'),
  other(
    'Sifflets',
    'whistle-duck',
    'Coin-coin',
    'Sifflet canard (surprise)',
    whistleSample('steam', 'duck'),
    'playWhistle',
    { kind: 'whistle', loco: 'steam', variant: 'duck' },
  ),
  other(
    'Train et dépôt',
    'taDam',
    'Ta-dam',
    'Roues sur les rails (lent, moyen, rapide) ; le fichier est un seul choc, joué deux fois',
    RAIL_SAMPLE,
    'playTaDam',
    {
      kind: 'taDam',
    },
  ),
  other(
    'Train et dépôt',
    'tacs',
    'Tacs',
    'Démarrage : un « tac » par attelage (3 wagons) ; le fichier est un seul « tac »',
    TAC_SAMPLE,
    'playCouplingTacs',
    {
      kind: 'tacs',
      couplings: 3,
    },
  ),
  other('Train et dépôt', 'clack', 'Clac', 'Wagon attaché au dépôt', null, 'playClack', {
    kind: 'clack',
  }),
  other('Train et dépôt', 'click', 'Clic', 'Phares allumés ou éteints', null, 'playClick', {
    kind: 'click',
  }),
  other('Train et dépôt', 'shutter', 'Déclic', 'Photo-souvenir', SHUTTER_SAMPLE, 'playShutter', {
    kind: 'shutter',
  }),
  other(
    'Monde',
    'touchBoing',
    'Boing',
    'Objet du monde touché (copilote), heurtoir ; boings de l’ourson sans les aigus',
    BOING_SAMPLE,
    'playBoing',
    {
      kind: 'boing',
    },
  ),
  other(
    'Monde',
    'crossing',
    'Cloche',
    'Passage à niveau (un coup, répété toutes les 0,45 s)',
    'crossing',
    'playCrossingBell',
    {
      kind: 'crossing',
    },
  ),
  other(
    'Monde',
    'carhorn',
    'Pouet',
    'Voitures qui attendent au passage à niveau',
    'carhorn',
    'playHorn',
    {
      kind: 'horn',
      voice: 'crossing',
    },
  ),
  other(
    'Monde',
    'wagonhorn',
    'Pouet-pouet',
    'Petites voitures du wagon porte-autos',
    'wagonhorn',
    'playHorn',
    {
      kind: 'horn',
      voice: 'wagon',
    },
  ),
  other('Monde', 'spray', 'Pschhh', 'Jet de la citerne (≈ 3,5 s)', 'spray', 'playSpray', {
    kind: 'spray',
    seconds: 3.5,
  }),
  other(
    'Monde',
    'sleighbells',
    'Grelots',
    'Traîneau du Père Noël (nuit, du 7 décembre au 7 janvier)',
    'sleighbells',
    'playSleighBells',
    { kind: 'sleighBells' },
  ),
  ambience('birds', 'Oiseaux', 'Campagne, le jour'),
  ambience('wind', 'Vent', 'Campagne, montagne'),
  ambience('leaves', 'Feuillage', 'Forêt'),
  ambience('stream', 'Ruisseau', 'Forêt'),
  ambience('bells', 'Cloches lointaines', 'Montagne'),
  ambience('city', 'Rumeur douce', 'Ville'),
  ambience('chimes', 'Carillons', 'Ville'),
  ambience('crickets', 'Grillons', 'La nuit'),
  ambience('rain', 'Pluie', 'Averse (tous les biomes)'),
  ambience('waves', 'Ressac', 'Mer'),
  ambience('gulls', 'Mouettes', 'Mer'),
];

/** « fichier » si un fichier du dossier porte son nom (variantes comprises), sinon « synthèse ». */
export function soundSource(entry: SoundEntry, files: AudioFiles): 'fichier' | 'synthèse' {
  if (!entry.file) return 'synthèse';
  const re = new RegExp(`^${entry.file}(?:[-_]\\d+)?\\.(?:mp3|ogg|m4a|wav)$`, 'i');
  return files[entry.folder].some((f) => re.test(f)) ? 'fichier' : 'synthèse';
}

/** Fichier qui remplacerait le son (`sfx/rail`), tel que l'affichent la page et l'inventaire. */
export function fileLabel(entry: SoundEntry): string {
  return entry.file ? `${entry.folder}/${entry.file}` : '— (synthèse seule)';
}

/** Tableau de `docs/audio/inventaire.md`, dans l'ordre du catalogue. */
export function inventoryMarkdown(
  verdicts: Readonly<Record<string, Verdict>>,
  files: AudioFiles,
): string {
  const rows = SOUND_CATALOG.map(
    (e) =>
      `| ${e.id} | ${e.family} | ${e.label} | ${e.meaning} | ${soundSource(e, files)} | ${fileLabel(e)} | ${verdicts[e.id] ?? '—'} |`,
  );
  return [
    '| Son | Famille | Nom | Dans le jeu | Source | Fichier | Verdict |',
    '|---|---|---|---|---|---|---|',
    ...rows,
  ].join('\n');
}
