import { beforeEach, describe, expect, it } from 'vitest';
import { lineText, TRACK_LINE, type LineKey } from '../../../src/voice/voiceLines';
import {
  MIN_GAP_MS,
  VoiceService,
  type ClipBackend,
  type Utterance,
  type VoiceBackend,
} from '../../../src/voice/VoiceService';

class FakeBackend implements VoiceBackend {
  available = true;
  spoken: string[] = [];
  cancelled = 0;
  private onEnd: (() => void) | null = null;
  speak(u: Utterance, onEnd: () => void): void {
    this.spoken.push(u.text);
    this.onEnd = onEnd;
  }
  cancel(): void {
    this.cancelled++;
    this.onEnd = null;
  }
  finish(): void {
    const end = this.onEnd;
    this.onEnd = null;
    end?.();
  }
}

let now = 0;
let backend: FakeBackend;
let voice: VoiceService;

beforeEach(() => {
  now = 0;
  backend = new FakeBackend();
  voice = new VoiceService(backend, () => now);
});

describe('VoiceService — une réplique à la fois (GDD §17.3)', () => {
  it('dit la réplique et remplace le prénom', () => {
    expect(voice.say('bravoName', { params: { name: 'Léa' } })).toBe(true);
    expect(backend.spoken).toEqual(['Bravo Léa !']);
  });

  it('une réponse directe à une action coupe la réplique en cours et passe tout de suite', () => {
    voice.say('track_red', { priority: 'direct' });
    now = 300;
    voice.say('track_blue', { priority: 'direct' });
    expect(backend.cancelled).toBe(1);
    expect(backend.spoken).toEqual(['La voie rouge !', 'La voie bleue !']);
  });

  it('une réplique de faible priorité est abandonnée si une autre est en cours', () => {
    voice.say('backForward');
    expect(voice.say('hello', { priority: 'low', params: { name: 'Hugo' } })).toBe(false);
    expect(backend.spoken).toHaveLength(1);
  });

  it('pas plus d’une réplique toutes les 4 s (hors réponse directe) : la suivante attend', () => {
    voice.say('backForward');
    backend.finish();
    now = 1000;
    expect(voice.say('hello', { params: { name: 'Hugo' } })).toBe(true);
    expect(backend.spoken).toHaveLength(1);
    now = MIN_GAP_MS - 1;
    voice.update();
    expect(backend.spoken).toHaveLength(1);
    now = MIN_GAP_MS;
    voice.update();
    expect(backend.spoken).toEqual(['On repart en avant ?', 'Bonjour Hugo !']);
  });

  it('une réplique de faible priorité trop rapprochée est abandonnée', () => {
    voice.say('backForward');
    backend.finish();
    now = 1000;
    expect(voice.say('hello', { priority: 'low', params: { name: 'Hugo' } })).toBe(false);
  });

  it('sans synthèse vocale disponible : silence, sans erreur', () => {
    backend.available = false;
    expect(voice.say('track_red', { priority: 'direct' })).toBe(false);
    expect(backend.spoken).toEqual([]);
  });
});

/** Clips enregistrés : seules les clés de `recorded` existent. */
class FakeClips extends FakeBackend implements ClipBackend {
  keys: string[] = [];
  constructor(private readonly recorded: readonly LineKey[]) {
    super();
  }
  has(key: LineKey): boolean {
    return this.recorded.includes(key);
  }
  override speak(u: Utterance, onEnd: () => void): void {
    this.keys.push(u.key);
    super.speak(u, onEnd);
  }
}

describe('VoiceService — clips enregistrés, synthèse en repli (GDD §17.3)', () => {
  let clips: FakeClips;
  beforeEach(() => {
    clips = new FakeClips(['track_red', 'bravoName', 'n1']);
    voice = new VoiceService(backend, () => now, clips, 'Hugo');
  });

  it('un clip enregistré est joué ; sinon la voix de synthèse', () => {
    voice.say('track_red', { priority: 'direct' });
    voice.say('track_blue', { priority: 'direct' });
    expect(clips.keys).toEqual(['track_red']);
    expect(backend.spoken).toEqual(['La voie bleue !']);
  });

  it('une réplique avec le prénom ne prend le clip que pour le prénom enregistré', () => {
    voice.say('bravoName', { priority: 'direct', params: { name: 'hugo ' } });
    expect(clips.keys).toEqual(['bravoName']);
    voice.say('bravoName', { priority: 'direct', params: { name: 'Léa' } });
    expect(clips.keys).toEqual(['bravoName']);
    expect(backend.spoken).toEqual(['Bravo Léa !']);
  });

  it('un autre prénom : le clip sans prénom s’il existe (addendum 0.6 Q5), sinon la synthèse', () => {
    const recorded = new FakeClips(['bravo', 'helloNoName', 'albumCompleteNoName', 'hello']);
    voice = new VoiceService(backend, () => now, recorded, 'Hugo');
    for (const key of ['hello', 'albumComplete', 'bravoName', 'alphabetComplete'] as const) {
      voice.say(key, { priority: 'direct', params: { name: 'Léa' } });
    }
    expect(recorded.keys).toEqual(['helloNoName', 'albumCompleteNoName', 'bravo']);
    expect(backend.spoken).toEqual(['Bravo Léa ! Tout l’alphabet !']);
    // Le prénom des clips : le clip avec le prénom, comme avant.
    voice.say('hello', { priority: 'direct', params: { name: 'Hugo' } });
    expect(recorded.keys.at(-1)).toBe('hello');
  });

  it('sans prénom (0.9) : les clips sans prénom, sinon la synthèse sans « {name} »', () => {
    const recorded = new FakeClips(['helloNoName', 'goodnightNoName', 'hello', 'goodnight']);
    voice = new VoiceService(backend, () => now, recorded, 'Hugo');
    voice.say('hello', { priority: 'direct', params: { name: '' } });
    voice.say('goodnight', { priority: 'direct', params: { name: '' } });
    expect(recorded.keys).toEqual(['helloNoName', 'goodnightNoName']);
    const before = new FakeClips(['helloNoName', 'goodnight']);
    voice = new VoiceService(backend, () => now, before, 'Hugo');
    voice.say('goodnight', { priority: 'direct', params: { name: '' } });
    expect(before.keys).toEqual([]);
    expect(backend.spoken).toEqual(['Bonne nuit le train ! À demain !']);
  });

  it('clips pas encore autorisés par le navigateur : synthèse', () => {
    clips.available = false;
    voice.say('n1', { priority: 'direct' });
    expect(backend.spoken).toEqual(['Un !']);
  });
});

describe('VoiceService — enchaînements (« H ! H comme Hugo ! »)', () => {
  it('les répliques d’une suite s’enchaînent sans attendre 4 s, comme une seule', () => {
    voice.say(['letter_H', 'letter_name_H'], { params: { name: 'Hugo' } });
    expect(backend.spoken).toEqual(['H !']);
    now = 600;
    backend.finish();
    expect(backend.spoken).toEqual(['H !', 'H comme Hugo !']);
    backend.finish();
    // Puis l'espacement normal reprend.
    now = 1000;
    voice.say('backForward');
    voice.update();
    expect(backend.spoken).toHaveLength(2);
  });

  it('une réponse directe coupe toute la suite en cours', () => {
    voice.say(['letter_H', 'letter_name_H'], { params: { name: 'Hugo' } });
    voice.say('track_red', { priority: 'direct' });
    backend.finish();
    expect(backend.spoken).toEqual(['H !', 'La voie rouge !']);
  });
});

describe('Répliques', () => {
  it('chaque couleur de voie a sa réplique « La voie … ! »', () => {
    expect(lineText(TRACK_LINE.tomato, {})).toBe('La voie rouge !');
    expect(lineText(TRACK_LINE.sky, {})).toBe('La voie bleue !');
    expect(lineText(TRACK_LINE.sun, {})).toBe('La voie jaune !');
    expect(lineText(TRACK_LINE.apple, {})).toBe('La voie verte !');
    expect(lineText(TRACK_LINE.orange, {})).toBe('La voie orange !');
    expect(lineText(TRACK_LINE.violet, {})).toBe('La voie violette !');
  });

  it('le prénom n’est jamais codé en dur', () => {
    expect(lineText('hello', { name: 'Sami' })).toBe('Bonjour Sami !');
    expect(lineText('hello', {})).toBe('Bonjour !');
  });
});
