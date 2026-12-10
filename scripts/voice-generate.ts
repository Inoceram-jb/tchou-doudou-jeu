// Voix anglaise (addendum 1.0 D) : chaque réplique dite en deux essais par la voix retenue, sur
// fal.ai, et une page pour choisir. Même ordre et mêmes numéros que docs/voice-script-en.md.
//
//   node --experimental-strip-types scripts/voice-generate.ts [--dry-run] [--only clé1,clé2] [--takes 2]
//
// Une réplique dont le clip est dans public/audio/voice/en/ est passée ; un essai déjà là n'est
// pas redemandé (le supprimer pour le refaire). La clé vient de .env.local (FAL_KEY). Sortie
// hors du dépôt : docs/voix/en/ (index.html, manifest.json, bruts/, clips/).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { VOICE_TEXT, type LineKey } from '../src/voice/voiceLines.ts';
import { duration, ffmpeg, loudness } from './lib/ffmpeg.ts';
import { recordingOrder } from './lib/voiceOrder.ts';

const OUT = 'docs/voix/en';
const INSTALLED = 'public/audio/voice/en';
const ENDPOINT = 'elevenlabs/tts/eleven-v4';
/** Voix principale, choisie au casting du 10 décembre 2026. */
const VOICE = '3bMMFnv44fDwVPsFtKwZ';
const TARGET_LUFS = -16;
const PARALLEL = 4;
/** $ par caractère envoyé (relevé du 9 décembre 2026). */
const PRICE = 0.08 / 1000;

/**
 * Le ton, en balise devant le texte : celui de la feuille d'enregistrement (`voiceOrder.ts`).
 * Ni rire ni chuchotement : la voix les joue en plus du texte (casting du 10 décembre).
 */
const TAGS: readonly [RegExp, string][] = [
  [/^(track|color|wagons|passengers|house|building|farm|chalet|cabin)_|^n\d+$/, 'cheerfully'],
  [/^(trainFull$|count_)/, 'proudly'],
  [/^(foundIt_|milestone10$)/, 'excited'],
  [/^letter_name_|^hello/, 'warmly'],
  [/^letter_/, 'slowly and clearly'],
  [/^(album|alphabet)Complete/, 'very proud'],
  [/^allAboard$/, 'calling out'],
  [/^(howMany|almostDone)$/, 'playfully'],
  [/^whereIs_/, 'curious'],
  [/^(backForward|tired)$/, 'gently'],
  [/^cowOnTrack$/, 'surprised'],
  [/^bravo/, 'warm and proud'],
  [/^rainStarts$/, 'amused'],
  [/^stickerNew$/, 'happily'],
  [/^goodnight/, 'softly'],
  [/^callAdult$/, 'calmly'],
  [/^(stationName|surprise|snowStarts|sprinklesStarts|dolphins|rainbowAfterRain)$/, 'amazed'],
];

// Le prénom des clips : une seule source, jamais écrit ici.
const name = /RECORDED_NAME = '([^']+)'/.exec(readFileSync('src/save/constants.ts', 'utf8'))?.[1];
if (!name) throw new Error('prénom introuvable (RECORDED_NAME dans src/save/constants.ts)');

/**
 * Lettres que la voix lit mal (« yé », « zi zi »), écrites comme elles se disent
 * et sans « slowly », qui la fait répéter.
 */
const SPELLED: Partial<Record<LineKey, string>> = {
  letter_Y: '[cheerfully] Why!',
  letter_Z: '[cheerfully] Zee!',
};

/** Le texte envoyé : la balise, la réplique ; la couleur d'une voie appuyée (capitales). */
function promptOf(key: LineKey): string {
  const spelled = SPELLED[key];
  if (spelled) return spelled;
  let text = VOICE_TEXT.en[key].replaceAll('{name}', name as string);
  if (key.startsWith('track_'))
    text = text.replace(/The (\w+)/, (_, c) => `The ${c.toUpperCase()}`);
  if (key === 'cowOnTrack') text = text.replace('Blow', '[urgent] Blow');
  const tag = TAGS.find(([re]) => re.test(key))?.[1];
  if (!tag) throw new Error(`pas de ton pour « ${key} »`);
  return `[${tag}] ${text}`;
}

const args = process.argv.slice(2);
const takeCount = args.includes('--takes') ? Number(args[args.indexOf('--takes') + 1]) : 2;
const TAKES = Array.from({ length: takeCount }, (_, i) => i + 1);
const only = args.includes('--only') ? (args[args.indexOf('--only') + 1] ?? '').split(',') : null;
const lines = recordingOrder(name)
  .filter((l) => !existsSync(join(INSTALLED, `${l.key}.mp3`)))
  .filter((l) => only === null || only.includes(l.key))
  .map((l) => ({ ...l, en: VOICE_TEXT.en[l.key], prompt: promptOf(l.key) }));
const takeId = (key: string, take: number) => `${key}-${take}`;
const rawPath = (id: string) => join(OUT, 'bruts', `${id}.mp3`);
const jobs = lines
  .flatMap((l) => TAKES.map((take) => ({ id: takeId(l.key, take), prompt: l.prompt })))
  .filter((j) => !existsSync(rawPath(j.id)));
const cost = jobs.reduce((n, j) => n + j.prompt.length * PRICE, 0);
console.log(`${lines.length} répliques, ${jobs.length} essais à générer, ≈ ${cost.toFixed(2)} $`);
if (args.includes('--dry-run')) process.exit(0);

try {
  process.loadEnvFile('.env.local');
} catch {
  /* la variable peut venir de l'environnement */
}
const key = process.env.FAL_KEY;
if (!key) {
  console.error('FAL_KEY manquante : la mettre dans .env.local (voir .env.example).');
  process.exit(1);
}
for (const dir of ['bruts', 'clips']) mkdirSync(join(OUT, dir), { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const manifest: object[] = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as object[])
  : [];

async function generate({ id, prompt }: { id: string; prompt: string }): Promise<void> {
  const body = { text: prompt, voice: VOICE, language_code: 'en', stability: 0.5 };
  const res = await fetch(`https://fal.run/${ENDPOINT}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const url = ((await res.json()) as { audio?: { url?: string } }).audio?.url;
  if (!url) throw new Error('réponse sans audio');
  const audio = await fetch(url);
  if (!audio.ok) throw new Error(`téléchargement : HTTP ${audio.status}`);
  writeFileSync(rawPath(id), Buffer.from(await audio.arrayBuffer()));
  manifest.push({ id, endpoint: ENDPOINT, body, date: new Date().toISOString(), url });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

const queue = [...jobs];
let failed = 0;
async function worker(): Promise<void> {
  for (let job = queue.shift(); job; job = queue.shift()) {
    try {
      await generate(job);
    } catch (e) {
      failed++;
      console.error(`  ÉCHEC ${job.id} : ${(e as Error).message}`);
      // Dix refus : clé, crédit ou service en cause, inutile d'insister.
      if (failed >= 10) queue.length = 0;
    }
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));

/** Le clip : blancs retirés, −16 LUFS, mono 44,1 kHz ; rend sa durée. */
function finish(id: string): number {
  const file = join(OUT, 'clips', `${id}.mp3`);
  const wav = join(OUT, 'tmp.wav');
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03';
  const pcm = ['-ac', '1', '-ar', '44100', '-c:a', 'pcm_f32le'];
  ffmpeg(['-y', '-i', rawPath(id), '-af', `${trim},areverse,${trim},areverse`, ...pcm, wav]);
  const db = TARGET_LUFS - loudness(wav, duration(wav)).integrated;
  const level = `volume=${db.toFixed(2)}dB,alimiter=limit=0.891:level=0:latency=1`;
  ffmpeg(['-y', '-i', wav, '-af', level, '-c:a', 'libmp3lame', '-q:a', '3', file]);
  return duration(file);
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
let odd = 0;
const rows = lines.map((l) => {
  const takes = TAKES.map((take) => {
    const id = takeId(l.key, take);
    if (!existsSync(rawPath(id))) return '<span class="none">manque</span>';
    const s = finish(id);
    // Durée attendue, à la louche : 0,4 s plus 0,07 s par lettre.
    const expected = 0.4 + l.en.length * 0.07;
    const strange = s < expected / 2.5 || s > expected * 2;
    if (strange) odd++;
    return `<button class="play" data-src="clips/${esc(id)}.mp3">▶ ${take}</button>${strange ? `<small title="durée inhabituelle">⚠ ${s.toFixed(1)} s</small>` : ''}`;
  });
  const picks = [...TAKES.map(String), 'refaire']
    .map((v) => `<button class="pick" data-pick="${v}">${v}</button>`)
    .join('');
  return `<tr data-n="${l.n}"><td>${l.n}</td><td><b>${esc(l.en)}</b><small>${esc(l.text)} · ${esc(l.key)}</small></td><td>${takes.join(' ')}</td><td>${picks}</td></tr>`;
});
rmSync(join(OUT, 'tmp.wav'), { force: true });

const STYLE = `
:root { color-scheme: light dark; --bg:#fbf7ef; --ink:#2b2620; --muted:#6f6556; --line:#ddd4c2; --btn:#fff; --hl:#fff1c2; }
@media (prefers-color-scheme: dark) { :root { --bg:#1d1b18; --ink:#ece6da; --muted:#a59a88; --line:#3a352d; --btn:#2b2824; --hl:#4a3f17; } }
body { margin:0 auto; max-width:1000px; padding:16px; background:var(--bg); color:var(--ink); font:16px/1.4 system-ui,sans-serif; }
.bar { position:sticky; top:0; background:var(--bg); padding:10px 0; border-bottom:1px solid var(--line); z-index:1; }
table { border-collapse:collapse; width:100%; } td { border-bottom:1px solid var(--line); padding:8px; }
tr.now { background:var(--hl); } small { display:block; color:var(--muted); font-size:12px; }
button { font:inherit; border:1px solid var(--line); background:var(--btn); color:var(--ink); border-radius:8px; padding:4px 12px; margin:2px; cursor:pointer; }
.playing { outline:3px solid #e0a100; } .pick.on { background:#2f7d32; color:#fff; } .pick.on[data-pick=refaire] { background:#b3261e; }
textarea { width:100%; box-sizing:border-box; height:110px; font:13px ui-monospace,monospace; background:var(--btn); color:var(--ink); border:1px solid var(--line); border-radius:8px; }`;

const SCRIPT = `
const KEY = 'voix-en-${Date.now()}', rows = [...document.querySelectorAll('tr[data-n]')], audio = new Audio();
let picks = {}; try { picks = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let now = -1, chain = 0;
const clear = () => document.querySelectorAll('.playing').forEach((b) => b.classList.remove('playing'));
function play(b) {
  clear(); audio.src = b.dataset.src; b.classList.add('playing');
  return new Promise((done) => { audio.onended = () => { clear(); done(); }; audio.play().catch(done); });
}
async function go(i) {
  const mine = ++chain; audio.pause(); clear(); rows[now]?.classList.remove('now');
  if (i < 0 || i >= rows.length) { now = -1; return; }
  now = i; rows[i].classList.add('now'); rows[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
  for (const b of rows[i].querySelectorAll('.play')) { await play(b); if (mine !== chain) return; await new Promise((r) => setTimeout(r, 250)); if (mine !== chain) return; }
}
const ranges = (ns) => { const out = []; for (let i = 0; i < ns.length; i++) { const a = ns[i]; while (ns[i + 1] === ns[i] + 1) i++; out.push(ns[i] === a ? a : a + '-' + ns[i]); } return out.join(', '); };
function show() {
  const by = { ${TAKES.map((t) => `${t}: []`).join(', ')}, refaire: [], 'pas choisi': [] };
  for (const r of rows) {
    const n = +r.dataset.n, v = picks[n];
    r.querySelectorAll('.pick').forEach((b) => b.classList.toggle('on', b.dataset.pick === v));
    by[v || 'pas choisi'].push(n);
  }
  const note = document.getElementById('note').value.trim();
  document.getElementById('left').textContent = by['pas choisi'].length + ' à choisir';
  document.getElementById('result').value = Object.entries(by).filter(([, l]) => l.length).map(([k, l]) => (k.length === 1 ? 'essai ' + k : k) + ' : ' + ranges(l)).join('\\n') + (note ? '\\nRemarques : ' + note : '');
}
function pick(row, v) { const n = row.dataset.n; if (picks[n] === v) delete picks[n]; else picks[n] = v; try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {} show(); }
const nextFree = () => { const i = rows.findIndex((r) => !picks[r.dataset.n]); go(i); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('play')) { chain++; play(b); }
  else if (b.dataset.pick) pick(b.closest('tr'), b.dataset.pick);
  else if (b.id === 'start') nextFree();
  else if (b.id === 'copy') { const r = document.getElementById('result'); r.select(); navigator.clipboard?.writeText(r.value); }
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea') || e.ctrlKey || e.altKey || now < 0) return;
  const v = { ${TAKES.map((t) => `${t}: '${t}'`).join(', ')}, 0: 'refaire' }[e.key];
  if (v) { if (picks[rows[now].dataset.n] !== v) pick(rows[now], v); go(now + 1); }
  else if (e.key === ' ') go(now); else if (e.key === 'ArrowDown') go(now + 1); else if (e.key === 'ArrowUp') go(now - 1); else return;
  e.preventDefault();
});
document.getElementById('note').oninput = show; show();`;

const page = join(OUT, 'index.html');
writeFileSync(
  page,
  `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>La voix anglaise</title><style>${STYLE}</style><h1>La voix anglaise</h1>
<div class="bar"><button id="start">▶ Écouter à la suite</button> <b id="left"></b><small>Touches : <b>1</b> à <b>${takeCount}</b> choisit l’essai et passe au suivant, <b>0</b> à refaire, <b>espace</b> réécoute, <b>↑ ↓</b> change de ligne. Les choix restent dans ce navigateur.</small></div>
<table><tbody>${rows.join('\n')}</tbody></table>
<h2>Résultat à coller dans la conversation</h2>
<p><label>Remarques <input id="note" size="60"></label> <button id="copy">Copier</button></p>
<textarea id="result" readonly></textarea><script>${SCRIPT}</script></html>`,
);
console.log(`${failed} échec(s), ${odd} durée(s) inhabituelle(s) : ${resolve(page)}`);
