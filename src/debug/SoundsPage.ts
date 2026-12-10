import files from 'virtual:audio-files';
import { AudioManager } from '../audio/AudioManager';
import { newAmbienceMix, type AmbienceLayer } from '../audio/ambience';
import { mixLevels } from '../audio/music';
import {
  SOUND_CATALOG,
  VERDICTS,
  fileLabel,
  inventoryMarkdown,
  soundSource,
  type SoundEntry,
  type Verdict,
} from './soundCatalog';

/** Volumes par défaut d'une sauvegarde neuve (`save/schema`), pour entendre le jeu tel quel. */
const DEFAULT_VOLUMES = { master: 0.8, music: 0.6, sfx: 0.9, voice: 1 };
const STORE_KEY = 'tchou.soundInventory';
/** Durée d'écoute d'une ambiance (s) avant de passer à la suivante en lecture enchaînée. */
const AMBIENCE_SECONDS = 8;

/**
 * Inventaire des sons (`?scene=sounds`, dev seulement ; addendum 0.6 §5) : chaque son joué par
 * le vrai `AudioManager` (synthèse, ou le fichier s'il existe), et le verdict à l'oreille (garder,
 * à revoir, à refaire), gardé dans le navigateur puis exporté pour `docs/audio/inventaire.md`.
 */
export function startSoundsPage(root: HTMLElement): void {
  const audio = new AudioManager(() => '');
  audio.setMix(mixLevels(DEFAULT_VOLUMES, false));
  const verdicts = loadVerdicts();
  let ambience: AmbienceLayer | null = null;
  let ambienceEnd = 0;
  let timers: number[] = [];
  let chain = -1;

  root.style.cssText =
    'pointer-events:auto;overflow:auto;background:#fbf7ef;color:#2b2620;font:15px/1.4 system-ui,sans-serif';
  root.innerHTML = page();
  const rows = [...root.querySelectorAll<HTMLTableRowElement>('tr[data-id]')];
  const summary = root.querySelector<HTMLElement>('[data-testid="sounds-summary"]');
  const output = root.querySelector<HTMLTextAreaElement>('[data-testid="sounds-export"]');

  const stopAll = (): void => {
    for (const t of timers) clearTimeout(t);
    timers = [];
    ambience = null;
    rows.forEach((r) => r.classList.remove('playing'));
  };
  const later = (seconds: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, seconds * 1000));
  };

  /** Joue le son ; renvoie sa durée d'écoute (s), pour la lecture enchaînée. */
  const play = (e: SoundEntry): number => {
    audio.unlock();
    const p = e.play;
    switch (p.kind) {
      case 'animal':
        audio.playAnimal({ sound: p.sound, delay: 0, gain: 1, pan: 0 });
        return 2;
      case 'edu':
        audio.playEdu(p.name);
        return 2.5;
      case 'whistle':
        audio.playWhistle(p.loco, 1, p.variant);
        return 2.5;
      case 'taDam':
        // Rythme des rails : force v/13 (0,25 à 1), écart 0,08 à 0,4 s (`RailRhythm`).
        audio.playTaDam(0.25, 0.4);
        later(1.2, () => audio.playTaDam(0.6, 0.2));
        later(2.2, () => audio.playTaDam(1, 0.08));
        return 3;
      case 'click':
        audio.playClick();
        return 1;
      case 'shutter':
        audio.playShutter();
        return 1;
      case 'clack':
        audio.playClack();
        return 1;
      case 'tacs':
        audio.playCouplingTacs(p.couplings);
        return 1.5;
      case 'boing':
        audio.playBoing();
        return 1;
      case 'crossing':
        for (let i = 0; i < 4; i++) later(i * 0.45, () => audio.playCrossingBell(1));
        return 2.5;
      case 'horn':
        audio.playHorn(p.voice);
        return 1.5;
      case 'spray':
        audio.playSpray(p.seconds);
        return p.seconds + 0.5;
      case 'sleighBells':
        audio.playSleighBells();
        return 4.5;
      case 'ambience':
        ambience = p.layer;
        ambienceEnd = performance.now() + AMBIENCE_SECONDS * 1000;
        return AMBIENCE_SECONDS;
    }
  };

  const playRow = (i: number, chained: boolean): void => {
    stopAll();
    const row = rows[i];
    const entry = SOUND_CATALOG[i];
    if (!row || !entry) {
      chain = -1;
      return;
    }
    chain = chained ? i : -1;
    row.classList.add('playing');
    if (chained) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const seconds = play(entry);
    later(seconds, () => {
      row.classList.remove('playing');
      if (chain === i) later(0.4, () => playRow(i + 1, true));
    });
  };

  const refresh = (): void => {
    for (const row of rows) {
      const v = verdicts[row.dataset.id ?? ''];
      row.querySelectorAll<HTMLButtonElement>('button[data-verdict]').forEach((b) => {
        b.classList.toggle('on', b.dataset.verdict === v);
      });
    }
    const counts = VERDICTS.map(
      (v) => `${Object.values(verdicts).filter((x) => x === v).length} ${v}`,
    );
    if (summary) {
      summary.textContent = `${Object.keys(verdicts).length} / ${SOUND_CATALOG.length} notés : ${counts.join(', ')}`;
    }
  };

  root.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!target) return;
    const row = target.closest<HTMLTableRowElement>('tr[data-id]');
    const i = row ? rows.indexOf(row) : -1;
    const command = target.dataset.command;
    if (command === 'play' && i >= 0) playRow(i, false);
    else if (command === 'all') {
      if (chain >= 0) {
        chain = -1;
        stopAll();
      } else playRow(0, true);
    } else if (command === 'export') exportInventory();
    else if (target.dataset.verdict && row?.dataset.id) {
      const v = target.dataset.verdict as Verdict;
      if (verdicts[row.dataset.id] === v) delete verdicts[row.dataset.id];
      else verdicts[row.dataset.id] = v;
      saveVerdicts(verdicts);
      refresh();
    }
  });

  const exportInventory = (): void => {
    const text = `${inventoryMarkdown(verdicts, files)}\n\n\`\`\`json\n${JSON.stringify(verdicts, null, 2)}\n\`\`\`\n`;
    if (output) {
      output.value = text;
      output.hidden = false;
    }
    navigator.clipboard?.writeText(text).catch(() => undefined);
  };

  // Les ambiances veulent une mise à jour à chaque image (fondus, sons programmés).
  const mix = newAmbienceMix();
  const tick = (): void => {
    if (ambience && performance.now() > ambienceEnd) ambience = null;
    for (const layer of Object.keys(mix) as AmbienceLayer[])
      mix[layer] = layer === ambience ? 1 : 0;
    audio.updateAmbience(mix);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  refresh();
}

function loadVerdicts(): Record<string, Verdict> {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Verdict>) : {};
  } catch {
    return {};
  }
}

function saveVerdicts(v: Record<string, Verdict>): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(v));
  } catch {
    /* navigation privée : tant pis, l'export reste possible */
  }
}

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

function page(): string {
  let family = '';
  const body = SOUND_CATALOG.map((e) => {
    const head =
      e.family === family
        ? ''
        : `<tr class="fam"><th colspan="6">${esc((family = e.family))}</th></tr>`;
    const source = soundSource(e, files);
    const file = fileLabel(e);
    const buttons = VERDICTS.map(
      (v) => `<button type="button" data-verdict="${v}" class="v-${v}">${v}</button>`,
    ).join('');
    return `${head}<tr data-id="${e.id}">
<td><button type="button" data-command="play" data-testid="play-${e.id}">▶</button></td>
<td class="say">${esc(e.label)}<div class="id">${e.id}</div></td>
<td>${esc(e.meaning)}</td>
<td class="${source === 'fichier' ? 'file' : ''}">${source}</td>
<td class="id">${esc(file)}</td>
<td class="verdicts">${buttons}</td></tr>`;
  }).join('\n');
  return `<style>${STYLE}</style>
<main class="sounds">
<h1>Inventaire des sons — Tchou-Doudou</h1>
<p>Chaque ▶ joue le son <b>avec le code du jeu</b> (volumes par défaut). Pour chacun : <b>garder</b> tel quel,
<b>revoir</b> (à améliorer si possible), <b>refaire</b> (absolument). Les verdicts restent dans ce navigateur ;
« Exporter » les copie (tableau Markdown) pour <code>docs/audio/inventaire.md</code>.</p>
<div class="bar"><button type="button" data-command="all" data-testid="sounds-all">▶ Tout écouter / arrêter</button>
<button type="button" data-command="export" data-testid="sounds-export-button">Exporter</button>
<span data-testid="sounds-summary"></span></div>
<textarea data-testid="sounds-export" hidden rows="12"></textarea>
<table><thead><tr><th></th><th>Son</th><th>Dans le jeu</th><th>Source</th><th>Fichier</th><th>Verdict</th></tr></thead>
<tbody>${body}</tbody></table></main>`;
}

const STYLE = `
.sounds { margin: 0 auto; max-width: 1200px; padding: 16px; }
.sounds h1 { font-size: 22px; }
.sounds table { width: 100%; border-collapse: collapse; }
.sounds th, .sounds td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e3dccd; vertical-align: middle; }
.sounds th { font-size: 13px; color: #7a6f60; font-weight: 600; }
.sounds tr.fam th { font-size: 16px; color: #2b2620; padding-top: 24px; }
.sounds .say { font-weight: 600; } .sounds .id { font-size: 12px; color: #7a6f60; font-family: ui-monospace, monospace; }
.sounds .file { color: #2f7d32; font-weight: 700; }
.sounds tr.playing { background: #fff1c2; }
.sounds button { font: inherit; padding: 4px 10px; border-radius: 8px; border: 1px solid #e3dccd; background: #fff; color: #2b2620; cursor: pointer; }
.sounds .verdicts { white-space: nowrap; } .sounds .verdicts button { margin-right: 4px; }
.sounds button.on.v-garder { background: #2f7d32; color: #fff; }
.sounds button.on.v-revoir { background: #e0a100; color: #fff; }
.sounds button.on.v-refaire { background: #b3261e; color: #fff; }
.sounds .bar { position: sticky; top: 0; background: #fbf7ef; padding: 8px 0; border-bottom: 1px solid #e3dccd;
  display: flex; gap: 12px; align-items: center; flex-wrap: wrap; z-index: 1; }
.sounds textarea { width: 100%; font: 12px ui-monospace, monospace; margin: 8px 0; }
`;
