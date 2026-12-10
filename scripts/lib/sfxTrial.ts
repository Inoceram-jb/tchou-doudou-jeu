// Page d'écoute de l'essai des modèles (addendum 0.6, jalon B) : pour chaque son test, les
// candidats de chaque modèle, à l'aveugle (lettres dans un ordre propre à chaque son), au même
// volume perçu ; on note chaque extrait (bon, moyen, mauvais), révèle les noms et exporte le
// total par modèle.
import { findModel, MODELS, type SfxModel, type SfxPrompt } from './falSfx.ts';

export interface TrialEntry {
  readonly name: string;
  /** Voix du prompt (`grave`, `aigu`…), quand le son en a plusieurs. */
  readonly voice?: string;
  /** Identifiant fal du modèle. */
  readonly model: string;
  readonly file: string;
  readonly date: string;
}

export interface TrialSound<F = TrialEntry> {
  readonly name: string;
  readonly models: readonly { readonly model: SfxModel; readonly files: readonly F[] }[];
}

/**
 * Candidats du journal rangés par son (ordre des prompts), par modèle (ordre de `MODELS`), puis
 * par voix (ordre des prompts ; une voix inconnue passe à la fin).
 */
export function groupTrial(
  entries: readonly TrialEntry[],
  prompts: readonly Pick<SfxPrompt, 'name' | 'voice'>[],
  since?: string,
): TrialSound[] {
  const kept = entries.filter((e) => !since || e.date >= since);
  const rank = (e: TrialEntry) => {
    const i = prompts.findIndex((p) => p.name === e.name && p.voice === e.voice);
    return i < 0 ? prompts.length : i;
  };
  const names = [...new Set(prompts.map((p) => p.name))];
  return names.flatMap((name) => {
    const mine = kept.filter((e) => e.name === name);
    const models = MODELS.flatMap((model) => {
      const files = mine
        .filter((e) => findModel(e.model) === model)
        .sort((a, b) => rank(a) - rank(b));
      return files.length ? [{ model, files }] : [];
    });
    return models.length ? [{ name, models }] : [];
  });
}

/** Mélange déterministe propre à chaque son (FNV-1a puis Fisher-Yates), sans `Math.random`. */
export function blindOrder<T>(name: string, items: readonly T[]): T[] {
  let h = 0x811c9dc5;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  const next = () => {
    h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return h / 2 ** 32;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Filtre ffmpeg qui rejoue un extrait `times` fois toutes les `interval` secondes, en se
 * chevauchant comme en jeu (cloche du passage à niveau : un coup toutes les 0,45 s).
 */
export function repeatFilter(interval: number, times: number): string {
  const ids = Array.from({ length: times }, (_, i) => i);
  const delays = ids
    .slice(1)
    .map((i) => `[r${i}]adelay=${Math.round(i * interval * 1000)}:all=1[d${i}]`);
  const inputs = ids.map((i) => (i === 0 ? '[r0]' : `[d${i}]`)).join('');
  return [
    `asplit=${times}${ids.map((i) => `[r${i}]`).join('')}`,
    ...delays,
    `${inputs}amix=inputs=${times}:normalize=0:duration=longest`,
  ].join(';');
}

/** Volume perçu commun des copies d'écoute : un modèle ne gagne pas parce qu'il sonne plus fort. */
export const LISTEN_LUFS = -20;

export interface TrialClip {
  /** Copie d'écoute à `LISTEN_LUFS`, chemin relatif à la page. */
  readonly src: string;
  readonly seconds: number;
  /** Volume perçu du fichier généré, avant la copie. */
  readonly lufs: number;
  readonly voice?: string;
  /** Prompt de cette voix, en français (bulle sur la voix). */
  readonly fr?: string;
}

export interface TrialPageSound extends TrialSound<TrialClip> {
  readonly fr: string;
  readonly loop: boolean;
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const num = (x: number) => (Number.isFinite(x) ? x.toFixed(1).replace('.', ',') : '—');

/** Vote sur chaque extrait (comme les verdicts de l'inventaire) ; le modèle se déduit du total. */
const VOTES = ['bon', 'moyen', 'mauvais'] as const;

function clipLine(s: TrialPageSound, model: SfxModel, letter: string, c: TrialClip, k: number) {
  const id = `${letter}${k + 1}`;
  const file = esc(
    c.src
      .split('/')
      .at(-1)!
      .replace(/\.mp3$/, ''),
  );
  // Vote rattaché au fichier : un lot suivant ne reprend pas les votes d'un autre.
  const voice = esc(c.voice ?? '');
  const votes = VOTES.map(
    (v) =>
      `<label class="vote ${v}"><input type="radio" name="${file}" value="${v}" data-sound="${esc(s.name)}" data-clip="${id}" data-voice="${voice}" data-file="${file}" data-model="${esc(model.label)}">${v}</label>`,
  ).join('');
  return `<div class="clip"><span class="k">${id}</span><span class="voice" title="${esc(c.fr ?? '')}">${voice}</span><audio controls preload="none"${s.loop ? ' loop' : ''} src="${esc(c.src)}"></audio><span class="meta">${num(c.seconds)} s<span class="real">généré à ${num(c.lufs)} LUFS</span></span><span class="votes">${votes}</span></div>`;
}

function soundSection(s: TrialPageSound): string {
  const rows = blindOrder(s.name, s.models).map((m, i) => {
    const letter = String.fromCharCode(65 + i);
    const clips = m.files.map((c, k) => clipLine(s, m.model, letter, c, k)).join('');
    return `<tr><td class="letter">${letter}<span class="real">${esc(m.model.label)}${m.model.loops ? '' : s.loop ? ' (ne sait pas boucler)' : ''}</span></td>
<td>${clips}</td></tr>`;
  });
  return `<section data-sound="${esc(s.name)}">
<h2><code>${esc(s.name)}</code>${s.loop ? ' <small>(boucle : chaque extrait se rejoue, pour entendre le raccord)</small>' : ''}</h2>
<p class="fr">${esc(s.fr)}</p>
<table><tbody>${rows.join('\n')}
</tbody></table>
<input class="note" data-sound="${esc(s.name)}" placeholder="Remarque (facultatif)">
</section>`;
}

const STYLE = `
:root { color-scheme: light dark; --bg: #fbf7ef; --ink: #2b2620; --muted: #7a6f60; --line: #e3dccd; --hl: #fff1c2; }
@media (prefers-color-scheme: dark) { :root { --bg: #1d1b18; --ink: #ece6da; --muted: #a59a88; --line: #3a352d; --hl: #4a3f17; } }
body { margin: 0 auto; max-width: 1100px; padding: 16px; background: var(--bg); color: var(--ink); font: 15px/1.4 system-ui, sans-serif; }
h1 { font-size: 22px; } h2 { font-size: 18px; margin: 32px 0 4px; } small, .fr, .meta { color: var(--muted); font-size: 13px; }
table { width: 100%; border-collapse: collapse; } td { padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: middle; }
.letter { font-size: 22px; font-weight: 700; width: 220px; } .real { display: none; font-size: 13px; font-weight: 400; margin-left: 10px; }
body.revealed .real { display: inline; }
.clip { display: flex; gap: 8px; align-items: center; margin: 2px 0; } .k { color: var(--muted); width: 24px; }
.voice { width: 56px; font-size: 13px; font-weight: 600; } audio { height: 32px; width: 240px; }
.meta { width: 40px; } body.revealed .meta { width: auto; }
.votes { display: flex; gap: 4px; margin-left: auto; }
.vote { border: 1px solid var(--line); border-radius: 14px; padding: 2px 10px; font-size: 13px; cursor: pointer; user-select: none; }
.vote input { display: none; }
.vote.bon:has(input:checked) { background: #2f7d32; color: #fff; }
.vote.moyen:has(input:checked) { background: #c98a00; color: #fff; }
.vote.mauvais:has(input:checked) { background: #b3261e; color: #fff; }
.note { box-sizing: border-box; width: 100%; margin-top: 6px; font: inherit; padding: 4px 8px; }
.bar { position: sticky; top: 0; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; gap: 12px; z-index: 1; }
button { font: inherit; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--hl); color: var(--ink); cursor: pointer; }
pre { white-space: pre-wrap; background: var(--hl); padding: 8px; }
`;

const SCRIPT = `
const KEY = 'tchou-sfx-votes';
const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
const audios = [...document.querySelectorAll('audio')];
audios.forEach((a) => { a.addEventListener('play', () => audios.forEach((b) => b !== a && b.pause())); });
for (const [name, v] of Object.entries(saved.pick || {})) { const r = document.querySelector('input[name="' + name + '"][value="' + v + '"]'); if (r) r.checked = true; }
document.querySelectorAll('.note').forEach((n) => { n.value = (saved.note || {})[n.dataset.sound] || ''; });
function save() {
  const pick = {}, note = {};
  document.querySelectorAll('input[type=radio]:checked').forEach((r) => (pick[r.name] = r.value));
  document.querySelectorAll('.note').forEach((n) => n.value && (note[n.dataset.sound] = n.value));
  localStorage.setItem(KEY, JSON.stringify({ pick, note }));
}
document.addEventListener('change', save); document.addEventListener('input', save);
document.getElementById('reveal').onclick = () => document.body.classList.toggle('revealed');
document.getElementById('export').onclick = () => {
  const lines = ['| Son | Extrait | Voix | Fichier | Modèle | Vote |', '|---|---|---|---|---|---|'], tally = {};
  const clips = {};
  document.querySelectorAll('.vote input').forEach((r) => (clips[r.name] = clips[r.name] || r));
  Object.values(clips).forEach((first) => {
    const r = document.querySelector('input[name="' + first.name + '"]:checked'), vote = r ? r.value : 'non noté';
    const t = (tally[first.dataset.model] = tally[first.dataset.model] || { bon: 0, moyen: 0, mauvais: 0, 'non noté': 0 });
    t[vote]++;
    lines.push('| ' + [first.dataset.sound, first.dataset.clip, first.dataset.voice || '—', first.dataset.file, first.dataset.model, vote].join(' | ') + ' |');
  });
  lines.push('', '| Modèle | Bons | Moyens | Mauvais | Non notés |', '|---|---|---|---|---|');
  Object.entries(tally).forEach(([m, t]) => lines.push('| ' + [m, t.bon, t.moyen, t.mauvais, t['non noté']].join(' | ') + ' |'));
  const notes = [...document.querySelectorAll('.note')].filter((n) => n.value);
  if (notes.length) lines.push('', ...notes.map((n) => '- ' + n.dataset.sound + ' : ' + n.value));
  const text = lines.join('\\n');
  document.getElementById('out').textContent = text;
  navigator.clipboard?.writeText(text).catch(() => {});
};
`;

export function trialPage(sounds: readonly TrialPageSound[]): string {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Écoute des bruitages candidats</title><style>${STYLE}</style></head>
<body>
<h1>Écoute des bruitages candidats — Tchou-Doudou (0.6)</h1>
<p>Pour chaque son, les modèles sont cachés derrière des lettres, dans un ordre différent à chaque son ; un cri a plusieurs voix (grave, moyen, aigu…), qui deviendront des variantes jouées à tour de rôle.
Tous les extraits sont des copies ramenées au même volume perçu (${LISTEN_LUFS} LUFS, crêtes à −1 dBFS ; le volume d’origine s’affiche avec les modèles) : un modèle ne gagne pas parce qu’il sonne plus fort, et le bruit de fond d’un extrait très faible s’entend comme il s’entendra en jeu, une fois normalisé.
Noter chaque extrait (<b>bon</b>, <b>moyen</b>, <b>mauvais</b>) : un même modèle peut réussir un extrait et rater l’autre, le total par modèle tranchera. Puis <b>Révéler</b> et <b>Exporter</b> (copié dans le presse-papiers).
La synthèse actuelle s’écoute dans le jeu : <code>npm run dev</code>, puis <code>?scene=sounds</code>.</p>
<div class="bar"><button id="reveal" type="button">Révéler les modèles</button><button id="export" type="button">Exporter</button></div>
${sounds.map(soundSection).join('\n')}
<pre id="out"></pre>
<script>${SCRIPT}</script>
</body></html>
`;
}
