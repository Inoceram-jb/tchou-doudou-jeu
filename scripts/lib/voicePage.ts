// Page d'écoute de la découpe (jalon V) : chaque clip à côté de son texte, pour le valider à
// l'oreille ; les répliques à refaire donnent la liste des reprise-<n°>.wav à enregistrer.
import { writeFileSync } from 'node:fs';
import { durationHint, type SheetLine, type TakeReport } from './voiceSplit.ts';

export interface PageClip {
  readonly id: string;
  /** Chemin relatif à la page. */
  readonly file: string;
  readonly seconds: number;
  /** Volume perçu du MP3 (LUFS). */
  readonly lufs: number;
  readonly note?: string;
}

export interface PageTake {
  readonly report: TakeReport;
  /** Ses clips sont dans public/audio/voice. */
  readonly written: boolean;
  readonly threshold: number;
  readonly pairs: readonly { line: SheetLine | null; clip: PageClip; note: string | null }[];
  readonly cancelled: readonly PageClip[];
  readonly noise: readonly PageClip[];
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const num = (x: number, digits = 1) =>
  Number.isFinite(x) ? x.toFixed(digits).replace('.', ',') : '—';
const audio = (c: PageClip) => `<audio controls preload="none" src="${esc(c.file)}"></audio>`;

function pairRow(p: PageTake['pairs'][number]): string {
  const notes: string[] = [];
  if (!p.line) notes.push('<b>en trop</b> : aucune réplique');
  const hint = p.line ? durationHint(p.line.text, p.clip.seconds) : null;
  if (hint)
    notes.push(
      `durée ${hint === 'court' ? 'très courte' : 'très longue'} pour ce texte : décalage ?`,
    );
  if (Math.abs(p.clip.lufs + 16) > 1.5) notes.push('volume loin de −16');
  if (p.note) notes.push(esc(p.note));
  const n = p.line?.n ?? '';
  return `<tr class="pair${p.line ? '' : ' extra'}" data-n="${n}">
  <td class="n">${n}</td>
  <td><div class="say">${esc(p.line?.text ?? '—')}</div><div class="tone">${esc(p.line?.tone ?? '')}</div></td>
  <td><code>${esc(p.line?.key ?? '')}</code></td>
  <td>${audio(p.clip)}</td>
  <td class="num">${num(p.clip.seconds)} s</td>
  <td class="num">${num(p.clip.lufs)}</td>
  <td class="notes">${notes.join('<br>')}</td>
  <td>${p.line ? `<label><input type="checkbox" class="redo" value="${n}"> à refaire</label>` : ''}</td>
</tr>`;
}

const asides = (title: string, clips: readonly PageClip[]) =>
  clips.length === 0
    ? ''
    : `<details><summary>${title} (${clips.length})</summary><ul>${clips
        .map(
          (c) =>
            `<li>${esc(c.id)} · ${num(c.seconds)} s${c.note ? ` · ${esc(c.note)}` : ''} ${audio(c)}</li>`,
        )
        .join('')}</ul></details>`;

function takeSection(t: PageTake): string {
  const r = t.report;
  const expected = r.expected === null ? '' : ` sur ${r.expected} attendues`;
  const status = r.ok
    ? `<span class="ok">OK</span>${t.written ? '' : ' (rien d’écrit : --dry)'}`
    : `<span class="bad">ÉCART</span> : ${t.written ? 'écrit quand même (--force)' : 'rien n’est écrit ; voir où le décalage commence'}`;
  return `<section>
<h2>${esc(r.file)}</h2>
<p>${r.kept} segments${expected} · seuil de silence ${t.threshold} dB · ${status}</p>
<table><thead><tr><th>n°</th><th>À dire</th><th>Clé</th><th>Écoute</th><th>Durée</th><th>LUFS</th><th>Remarques</th><th></th></tr></thead>
<tbody>${t.pairs.map(pairRow).join('\n')}</tbody></table>
${asides('Annulés par un silence de 5 s', t.cancelled)}
${asides('Bruits et souffles écartés', t.noise)}
</section>`;
}

const STYLE = `
:root { color-scheme: light dark; --bg: #fbf7ef; --ink: #2b2620; --muted: #7a6f60; --line: #e3dccd;
  --hl: #fff1c2; --ok: #2f7d32; --bad: #b3261e; }
@media (prefers-color-scheme: dark) { :root { --bg: #1d1b18; --ink: #ece6da; --muted: #a59a88;
  --line: #3a352d; --hl: #4a3f17; --ok: #7fc782; --bad: #f2867c; } }
body { margin: 0 auto; max-width: 1200px; padding: 16px; background: var(--bg); color: var(--ink);
  font: 15px/1.4 system-ui, sans-serif; }
h1 { font-size: 22px; } h2 { font-size: 18px; margin-top: 32px; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: middle; }
th { font-size: 13px; color: var(--muted); font-weight: 600; }
.n, .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.say { font-weight: 600; } .tone, .notes { font-size: 13px; color: var(--muted); }
.extra .say { color: var(--bad); } tr.playing { background: var(--hl); }
audio { height: 32px; width: 220px; } .ok { color: var(--ok); font-weight: 700; } .bad { color: var(--bad); font-weight: 700; }
.bar { position: sticky; top: 0; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line);
  display: flex; gap: 12px; align-items: center; flex-wrap: wrap; z-index: 1; }
button { font: inherit; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--hl); color: var(--ink); cursor: pointer; }
#redo { font-family: ui-monospace, monospace; font-size: 13px; }
`;

const SCRIPT = `
const rows = [...document.querySelectorAll('tr.pair')];
let current = -1;
function stop() { rows.forEach((r) => { r.classList.remove('playing'); r.querySelector('audio').pause(); }); current = -1; }
function play(i) {
  stop(); if (i >= rows.length) return;
  current = i; const row = rows[i]; const a = row.querySelector('audio');
  row.classList.add('playing'); row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  a.currentTime = 0; a.onended = () => { if (current === i) setTimeout(() => current === i && play(i + 1), 400); };
  a.play();
}
document.getElementById('all').onclick = () => (current >= 0 ? stop() : play(0));
const out = document.getElementById('redo');
function redo() {
  const ns = [...document.querySelectorAll('.redo:checked')].map((c) => c.value.padStart(3, '0'));
  out.textContent = ns.length ? 'À enregistrer : ' + ns.map((n) => 'reprise-' + n + '.wav').join(', ') : '';
}
document.addEventListener('change', (e) => e.target.classList?.contains('redo') && redo());
`;

export function writeListeningPage(path: string, takes: readonly PageTake[], total: number): void {
  const done = new Set(
    takes
      .filter((t) => t.written)
      .flatMap((t) => t.pairs.flatMap((p) => (p.line ? [p.line.n] : []))),
  );
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Écoute de la prise</title><style>${STYLE}</style></head>
<body>
<h1>Écoute de la prise — Tchou-Doudou</h1>
<p>${done.size} répliques sur ${total} rangées dans <code>public/audio/voice</code>. Chaque clip doit dire le texte de sa ligne,
au même volume que les autres. Une réplique à refaire : la cocher, l’enregistrer seule dans <code>docs/voix/prises/reprise-&lt;n°&gt;.wav</code>
(3 s de silence avant), puis relancer <code>npm run voice:split</code>.</p>
<div class="bar"><button id="all" type="button">▶ Tout écouter / arrêter</button><span id="redo"></span></div>
${takes.map(takeSection).join('\n')}
<script>${SCRIPT}</script>
</body></html>
`;
  writeFileSync(path, html);
}
