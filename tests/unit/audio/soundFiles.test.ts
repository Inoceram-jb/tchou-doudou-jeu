import { describe, expect, it } from 'vitest';
import { sampleName } from '../../../src/audio/sampleNames';
import {
  RAIL_SAMPLE,
  SHUTTER_SAMPLE,
  TAC_SAMPLE,
  railHits,
  tacHits,
  whistleSample,
} from '../../../src/audio/soundFiles';
import { LOCO_IDS } from '../../../src/train/catalog';

describe('soundFiles : fichiers qui remplacent les sons encore synthétisés (0.6 C)', () => {
  it('donne à chaque sifflet son propre fichier, et un seul au canard', () => {
    const names = LOCO_IDS.map((id) => whistleSample(id, 'normal'));
    expect(names).toContain('whistle-steam');
    expect(new Set(names).size).toBe(LOCO_IDS.length);
    for (const id of LOCO_IDS) expect(whistleSample(id, 'duck')).toBe('whistle-duck');
  });

  it('choisit des noms que la banque de sons reconnaît tels quels', () => {
    const names = [
      ...LOCO_IDS.map((id) => whistleSample(id, 'normal')),
      whistleSample('steam', 'duck'),
      RAIL_SAMPLE,
      TAC_SAMPLE,
      SHUTTER_SAMPLE,
    ];
    for (const name of names) {
      expect(sampleName(`${name}.mp3`)).toBe(name);
      expect(sampleName(`${name}-2.mp3`)).toBe(name);
    }
  });

  it('frappe le « ta » puis le « dam » un écart plus tard, plus doux et plus grave', () => {
    const [ta, dam] = railHits(0.5, 0.2);
    expect(ta.at).toBe(0);
    expect(dam.at).toBe(0.2);
    expect(dam.level).toBeLessThan(ta.level);
    expect(dam.pitch).toBeLessThan(ta.pitch);
  });

  it('frappe plus fort quand le train va plus vite, sans dépasser le fichier', () => {
    const slow = railHits(0.25, 0.4)[0].level;
    const fast = railHits(1, 0.08)[0].level;
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBe(1);
  });

  it('frappe un « tac » par attelage, de la loco vers la queue', () => {
    expect(tacHits(0)).toEqual([]);
    const hits = tacHits(3);
    expect(hits.map((h) => h.at)).toEqual([0, 0.09, 0.18]);
    expect(hits[2]!.pitch).toBeLessThan(hits[0]!.pitch);
  });
});
