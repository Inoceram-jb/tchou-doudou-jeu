// Casting de la voix anglaise (addendum 1.0 D) : les mêmes répliques, au même ton, par plusieurs
// voix de fal.ai ; écho ajouté par ffmpeg ; page d'écoute où chaque extrait se note.
//
//   node --experimental-strip-types scripts/voice-casting.ts [--round-2] [--dry-run]
//
// Un extrait déjà là n'est pas redemandé (le supprimer pour le refaire). La clé vient de
// .env.local (FAL_KEY). Sortie hors du dépôt : docs/voix/casting/ (index.html, manifest.json).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { VOICE_TEXT, type LineKey } from '../src/voice/voiceLines.ts';
import { duration, ffmpeg, loudness } from './lib/ffmpeg.ts';

const OUT = 'docs/voix/casting';
const TARGET_LUFS = -16;

type Model = 'eleven' | 'gemini';
interface Voice {
  readonly model: Model;
  readonly id: string;
  readonly label: string;
  /** Balise devant le texte, à la place de celle de la réplique (deuxième tour). */
  readonly tag?: string;
  readonly slug?: string;
}
interface Line {
  readonly key: LineKey;
  /** Ton en balises dans le texte (Eleven). */
  readonly tagged: string;
  /** Le même ton, en consigne à part (Gemini). */
  readonly tone: string;
  readonly echo?: true;
}
interface Role {
  readonly title: string;
  /** Le personnage, pour Gemini (Eleven : c'est la voix elle-même). */
  readonly persona: string;
  readonly voices: readonly Voice[];
  readonly lines: readonly Line[];
}

const eleven = (id: string, name?: string): Voice => ({
  model: 'eleven',
  id,
  label: `Eleven · ${name ?? id.slice(0, 5)}`,
});
const gemini = (id: string): Voice => ({ model: 'gemini', id, label: `Gemini · ${id}` });

const ROUND_1: readonly Role[] = [
  {
    title: 'Voix principale',
    persona:
      'A warm, cheerful woman playing with a four-year-old child. Clear American English, a little slower than usual.',
    voices: [
      ...['Leda', 'Sulafat', 'Achernar', 'Kore'].map(gemini),
      ...[
        'XfNU2rGpBa01ckF309OY',
        'hpp4J3VqNfWAUOO0d1Us',
        'EXAVITQu4vr4xnSDxMaL',
        '3bMMFnv44fDwVPsFtKwZ',
      ].map((id) => eleven(id)),
    ],
    lines: [
      { key: 'letsgo', tagged: "[excited] Let's go!", tone: 'Rousing, the train is leaving.' },
      {
        key: 'track_red',
        tagged: '[cheerfully] The RED track!',
        tone: 'A joyful announcement, stressing the colour.',
      },
      {
        key: 'count_sheep_3',
        tagged: '[proudly] Three sheep!',
        tone: 'Proud: we have just counted them together.',
      },
      {
        key: 'letter_D',
        tagged: '[slowly and clearly] D!',
        tone: 'Say the name of the letter, slow and very clear.',
      },
      { key: 'bravo', tagged: '[warm and proud] Bravo!', tone: 'Proud and warm.' },
      {
        key: 'moonGoodnight',
        tagged: '[whispering softly] Good night!',
        tone: 'Soft, almost whispered, like a bedtime lullaby.',
        echo: true,
      },
    ],
  },
  {
    title: 'Père Noël',
    persona: 'Santa Claus: a jolly old man with a very deep, warm, booming voice.',
    voices: [
      gemini('Algenib'),
      gemini('Charon'),
      eleven('MDLAMJ0jxkpYkjXbmG4t', 'Santa'),
      eleven('uDsPstFWFBUXjIBimV7s', 'Mr. Claus'),
    ],
    lines: [
      {
        key: 'santaMerryChristmas',
        tagged: '[deep jolly belly laugh] Ho! Ho! Ho! [warmly] Merry Christmas!',
        tone: 'A hearty belly laugh, then a warm, joyful greeting.',
        echo: true,
      },
      {
        key: 'santaHoHoHo',
        tagged: '[deep jolly belly laugh] Ho! Ho! Ho!',
        tone: 'A hearty, slow belly laugh.',
        echo: true,
      },
    ],
  },
];

/** Un essai d'une voix retenue : sa balise devant le texte, et son numéro. */
const tries = (id: string, tags: readonly string[]): Voice[] =>
  tags.flatMap((tag) =>
    [1, 2].map((n) => ({
      model: 'eleven' as const,
      id,
      tag,
      slug: `${tag.replace(/\W/g, '') || 'nue'}${n}`,
      label: `${tag.trim() || 'sans balise'} · essai ${n}`,
    })),
  );

/**
 * Deuxième tour, après un premier vote (10 décembre 2026) : 3bMMF et Santa retenus. La balise de
 * rire faisait dire « Ho ho ho » deux fois ; le chuchotement n'allait pas avec l'écho.
 */
const ROUND_2: readonly Role[] = [
  {
    title: 'Lune (3bMMF)',
    persona: '',
    voices: tries('3bMMFnv44fDwVPsFtKwZ', ['[softly] ', '[warmly] ']),
    lines: [{ key: 'moonGoodnight', tagged: '', tone: '', echo: true }],
  },
  {
    title: 'Père Noël (Santa)',
    persona: '',
    voices: tries('MDLAMJ0jxkpYkjXbmG4t', ['', '[jolly] ']),
    lines: [
      { key: 'santaMerryChristmas', tagged: '', tone: '', echo: true },
      { key: 'santaHoHoHo', tagged: '', tone: '', echo: true },
    ],
  },
];
const round = process.argv.includes('--round-2') ? 2 : 1;
const ROLES = round === 2 ? ROUND_2 : ROUND_1;

interface Job {
  readonly role: Role;
  readonly voice: Voice;
  readonly line: Line;
  readonly id: string;
}
const jobs: Job[] = ROLES.flatMap((role) =>
  role.lines.flatMap((line) =>
    role.voices.map((voice) => ({
      role,
      voice,
      line,
      id: `${line.key}-${voice.model}-${voice.id}${voice.slug ? `-${voice.slug}` : ''}`,
    })),
  ),
);

/** Adresse et corps de la requête ; prix en $ par caractère envoyé (relevé du 9 décembre 2026). */
function request({ role, voice, line }: Job) {
  if (voice.model === 'eleven') {
    const tagged = voice.tag === undefined ? line.tagged : voice.tag + VOICE_TEXT.en[line.key];
    return {
      endpoint: 'elevenlabs/tts/eleven-v4',
      body: { text: tagged, voice: voice.id, language_code: 'en', stability: 0.5 },
      cost: (tagged.length * 0.08) / 1000,
    };
  }
  const style = `${role.persona} ${line.tone}`;
  const text = VOICE_TEXT.en[line.key];
  return {
    endpoint: 'google/gemini-3.8-flash-tts',
    body: { prompt: text, voice: voice.id, style_instructions: style },
    cost: ((text.length + style.length) * 0.045) / 1000,
  };
}

const total = jobs.reduce((n, j) => n + request(j).cost, 0);
console.log(`${jobs.length} extraits, ≈ ${total.toFixed(2)} $ en tout`);
if (process.argv.includes('--dry-run')) process.exit(0);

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
for (const dir of ['bruts', 'clips', 'tmp']) mkdirSync(join(OUT, dir), { recursive: true });

const rawPath = (id: string) => join(OUT, 'bruts', `${id}.audio`);
const manifestPath = join(OUT, 'manifest.json');
const manifest: object[] = existsSync(manifestPath)
  ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as object[])
  : [];
const failures = new Map<string, string>();

async function generate(job: Job): Promise<void> {
  const { endpoint, body } = request(job);
  const res = await fetch(`https://fal.run/${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  const url = ((await res.json()) as { audio?: { url?: string } }).audio?.url;
  if (!url) throw new Error('réponse sans audio');
  const audio = await fetch(url);
  if (!audio.ok) throw new Error(`téléchargement : HTTP ${audio.status}`);
  writeFileSync(rawPath(job.id), Buffer.from(await audio.arrayBuffer()));
  manifest.push({ id: job.id, endpoint, body, date: new Date().toISOString(), url });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

/** Dosages de l'écho : combien de LU sous la voix. */
const ECHOES = [
  { slug: 'sec', label: 'sans écho', under: null },
  { slug: 'leger', label: 'écho léger', under: 12 },
  { slug: 'fort', label: 'écho fort', under: 6 },
] as const;
type Echo = (typeof ECHOES)[number];

/** Copie d'écoute : blancs retirés, écho (bruit qui s'éteint en 1,8 s, convolué), −16 LUFS. */
function listeningCopy(id: string, echo: Echo): string {
  const tmp = (name: string) => join(OUT, 'tmp', `${name}.wav`);
  const pcm = ['-ac', '1', '-ar', '44100', '-c:a', 'pcm_f32le'];
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03';
  ffmpeg([
    '-y',
    '-i',
    rawPath(id),
    '-af',
    `${trim},areverse,${trim},areverse`,
    ...pcm,
    tmp('voix'),
  ]);
  let source = tmp('voix');
  const lufsOf = (file: string) => loudness(file, duration(file)).integrated;
  if (echo.under !== null) {
    ffmpeg([
      '-y',
      '-i',
      source,
      '-f',
      'lavfi',
      '-i',
      "aevalsrc='(random(0)*2-1)*exp(-4*t)':d=1.8:s=44100",
      '-filter_complex',
      '[0]apad=pad_dur=1.8[v];[1]lowpass=f=5000,adelay=40[r];[v][r]afir',
      ...pcm,
      tmp('salle'),
    ]);
    const db = lufsOf(source) - echo.under - lufsOf(tmp('salle'));
    ffmpeg([
      '-y',
      '-i',
      source,
      '-i',
      tmp('salle'),
      '-filter_complex',
      `[1]volume=${db.toFixed(2)}dB[e];[0][e]amix=inputs=2:duration=longest:normalize=0,afade=t=out:st=${(duration(tmp('salle')) - 0.3).toFixed(2)}:d=0.3`,
      ...pcm,
      tmp('mixe'),
    ]);
    source = tmp('mixe');
  }
  const file = `clips/${id}-${echo.slug}.mp3`;
  ffmpeg([
    '-y',
    '-i',
    source,
    '-af',
    `volume=${(TARGET_LUFS - lufsOf(source)).toFixed(2)}dB,alimiter=limit=0.891:level=0:latency=1`,
    '-c:a',
    'libmp3lame',
    '-q:a',
    '3',
    join(OUT, file),
  ]);
  return file;
}

for (const job of jobs) {
  if (existsSync(rawPath(job.id))) continue;
  try {
    await generate(job);
    console.log(`  ${job.id}`);
  } catch (e) {
    failures.set(job.id, (e as Error).message);
    console.error(`  ÉCHEC ${job.id} : ${(e as Error).message}`);
  }
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function cell(job: Job): string {
  if (!existsSync(rawPath(job.id))) return '<td class="none">pas d’extrait</td>';
  const echoes = job.line.echo ? ECHOES : ECHOES.slice(0, 1);
  const buttons = echoes
    .map((e) => {
      const src = listeningCopy(job.id, e);
      return `<button class="play" data-src="${esc(src)}">▶${job.line.echo ? ` ${e.label}` : ''}</button>`;
    })
    .join('');
  const votes = [
    ['non', '✗'],
    ['bof', '~'],
    ['oui', '✓'],
  ]
    .map(([v, mark]) => `<button class="vote ${v}" data-vote="${v}" title="${v}">${mark}</button>`)
    .join('');
  return `<td data-id="${esc(job.id)}"><div class="plays">${buttons}</div><div class="votes">${votes}</div></td>`;
}

const sections = ROLES.map((role) => {
  const rows = role.voices.map((voice) => {
    const cells = jobs.filter((j) => j.role === role && j.voice === voice).map(cell);
    return `<tr data-voice="${esc(voice.label)}"><th scope="row">${esc(voice.label)}<small>${esc(voice.id)}</small><b class="score"></b></th>${cells.join('')}</tr>`;
  });
  const heads = role.lines.map(
    (l) => `<th>${esc(VOICE_TEXT.en[l.key])}<small>${esc(VOICE_TEXT.fr[l.key])}</small></th>`,
  );
  return `<h2>${esc(role.title)}</h2><div class="scroll"><table><thead><tr><th></th>${heads.join('')}</tr></thead><tbody>${rows.join('\n')}</tbody></table></div>`;
});

const STYLE = `
:root { color-scheme: light dark; --bg:#fbf7ef; --ink:#2b2620; --muted:#6f6556; --line:#ddd4c2; --btn:#fff; --on:#2f7d32; }
@media (prefers-color-scheme: dark) { :root { --bg:#1d1b18; --ink:#ece6da; --muted:#a59a88; --line:#3a352d; --btn:#2b2824; } }
body { margin:0 auto; max-width:1500px; padding:16px; background:var(--bg); color:var(--ink); font:15px/1.4 system-ui,sans-serif; }
h1 { font-size:22px; margin:0 0 4px; } h2 { font-size:18px; margin:28px 0 8px; }
.scroll { overflow-x:auto; } table { border-collapse:collapse; width:100%; }
th, td { border-bottom:1px solid var(--line); padding:8px; text-align:left; vertical-align:top; }
tbody th { position:sticky; left:0; background:var(--bg); white-space:nowrap; }
small { display:block; color:var(--muted); font-weight:400; font-size:12px; } .none { color:var(--muted); }
button { font:inherit; border:1px solid var(--line); background:var(--btn); color:var(--ink); border-radius:8px; padding:4px 10px; cursor:pointer; }
.plays, .votes { display:flex; flex-wrap:wrap; gap:4px; margin-bottom:6px; }
.playing { outline:3px solid #e0a100; } .heard { border-style:dashed; }
.vote.on.oui { background:#2f7d32; color:#fff; } .vote.on.bof { background:#b98900; color:#fff; } .vote.on.non { background:#b3261e; color:#fff; }
textarea { width:100%; box-sizing:border-box; height:150px; font:13px ui-monospace,monospace; background:var(--btn); color:var(--ink); border:1px solid var(--line); border-radius:8px; }
.score { display:block; color:var(--on); }`;

const SCRIPT = `
const KEY = 'casting-voix-en', audio = new Audio();
let votes = {}; try { votes = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const clear = () => document.querySelectorAll('.playing').forEach((b) => b.classList.remove('playing'));
audio.onended = clear;
function show() {
  const lines = [];
  for (const row of document.querySelectorAll('tr[data-voice]')) {
    const by = { oui: [], bof: [], non: [] };
    for (const td of row.querySelectorAll('td[data-id]')) {
      const v = votes[td.dataset.id];
      td.querySelectorAll('.vote').forEach((b) => b.classList.toggle('on', b.dataset.vote === v));
      if (v) by[v].push(td.dataset.id.split('-')[0]);
    }
    const n = by.oui.length + by.bof.length + by.non.length;
    row.querySelector('.score').textContent = n ? '✓ ' + by.oui.length + '  ~ ' + by.bof.length + '  ✗ ' + by.non.length : '';
    if (n) lines.push(row.dataset.voice + ' : ' + Object.entries(by).filter(([, l]) => l.length).map(([k, l]) => k + ' = ' + l.join(', ')).join(' ; '));
  }
  const note = document.getElementById('note').value.trim();
  document.getElementById('result').value = lines.join('\\n') + (note ? '\\nRemarques : ' + note : '');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('play')) {
    const again = b.classList.contains('playing'); clear(); audio.pause();
    if (again) return;
    audio.src = b.dataset.src; audio.play(); b.classList.add('playing', 'heard');
  } else if (b.dataset.vote) {
    const id = b.closest('td').dataset.id;
    if (votes[id] === b.dataset.vote) delete votes[id]; else votes[id] = b.dataset.vote;
    try { localStorage.setItem(KEY, JSON.stringify(votes)); } catch {}
    show();
  }
});
document.getElementById('note').oninput = show;
document.getElementById('copy').onclick = () => { const r = document.getElementById('result'); r.select(); navigator.clipboard?.writeText(r.value); };
show();`;

const page = join(OUT, round === 2 ? 'tour-2.html' : 'index.html');
writeFileSync(
  page,
  `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Casting de la voix anglaise</title><style>${STYLE}</style>
<h1>Casting de la voix anglaise</h1>
<p>Chaque extrait se note : ✗ non, ~ bof, ✓ oui. Tous sont au même volume. Les votes restent dans ce navigateur.</p>
${sections.join('\n')}
<h2>Résultat à coller dans la conversation</h2>
<p><label>Remarques (dosage de l’écho préféré…) <input id="note" size="60"></label> <button id="copy">Copier</button></p>
<textarea id="result" readonly></textarea><script>${SCRIPT}</script></html>`,
);
console.log(
  `${jobs.length - failures.size} extrait(s), ${failures.size} échec(s) : ${resolve(page)}`,
);
