import { PROBE_STEPS, PadProbe, type PadFixture, type ProbePad } from './padProbe';

/**
 * Page de la sonde des manettes (`?scene=padprobe`, dev seulement) : l'adulte suit les consignes,
 * voit la manette en direct et exporte le relevé (`pad-<nom>.json`, fixture des tests).
 */
export function startPadProbe(root: HTMLElement): void {
  const probe = new PadProbe();
  root.innerHTML = TEMPLATE;
  const el = (id: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!found) throw new Error(`sonde : [data-testid="${id}"] introuvable`);
    return found;
  };
  const label = root.querySelector<HTMLInputElement>('input[data-testid="probe-label"]');
  if (!label) throw new Error('sonde : champ du nom introuvable');
  const json = el('probe-json');

  const exportJson = (): PadFixture => {
    const name = slug(label.value) || slug(probe.current?.id ?? '') || 'manette';
    const fixture = probe.fixture(name, new Date().toISOString().slice(0, 10), navigator.userAgent);
    const text = `${JSON.stringify(fixture, null, 2)}\n`;
    json.textContent = text;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = `pad-${name}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    navigator.clipboard?.writeText(text).catch(() => undefined);
    return fixture;
  };

  const commands: Record<string, () => void> = {
    skip: () => probe.skip(),
    back: () => probe.back(),
    restart: () => {
      probe.restart();
      json.textContent = '';
    },
    export: () => void exportJson(),
  };
  root.addEventListener('click', (e) => {
    const command = (e.target as HTMLElement).closest<HTMLElement>('[data-command]')?.dataset.command;
    if (command) commands[command]?.();
  });
  window.addEventListener('keydown', (e) => {
    if (e.target === label) return;
    const command = KEYS[e.code];
    if (!command) return;
    e.preventDefault();
    commands[command]?.();
  });

  const tick = () => {
    const pads = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()] : [];
    probe.feed(
      pads.map((p) => (p?.connected ? p : null)),
      performance.now(),
    );
    render(probe, pads, el);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const KEYS: Record<string, string> = {
  Escape: 'skip',
  Backspace: 'back',
  KeyR: 'restart',
  KeyE: 'export',
};

const slug = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

function instruction(probe: PadProbe): string {
  switch (probe.phase) {
    case 'waiting':
      return 'Appuie sur un bouton de la manette à sonder (le navigateur ne la montre qu’après un appui).';
    case 'rest':
      return 'Lâche tout et ne touche plus à rien…';
    case 'step': {
      const step = probe.step;
      if (!step) return '';
      const n = PROBE_STEPS.indexOf(step) + 1;
      const hint = step.hint ? ` <small>(${step.hint})</small>` : '';
      return `${n} / ${PROBE_STEPS.length} : appuie sur <b>${step.prompt}</b>${hint}, puis lâche.`;
    }
    case 'done':
      return 'Fini ! Donne un nom à cette manette (et à son mode), puis exporte.';
  }
}

function render(
  probe: PadProbe,
  pads: readonly (Gamepad | null)[],
  el: (id: string) => HTMLElement,
): void {
  el('probe-phase').dataset.phase = probe.phase;
  el('probe-instruction').innerHTML = instruction(probe);
  el('probe-pads').textContent = pads
    .flatMap((p, i) => (p?.connected ? [`${i === probe.padIndex ? '▶' : ' '} ${i} : ${p.id}`] : []))
    .join('\n');
  const pad: ProbePad | null = probe.current;
  el('probe-id').textContent = pad ? `${pad.id}\nmapping : « ${pad.mapping} »` : '';
  el('probe-buttons').innerHTML = (pad?.buttons ?? [])
    .map((b, i) => `<span class="${b.pressed ? 'on' : ''}">${i}</span>`)
    .join('');
  el('probe-axes').textContent = (pad?.axes ?? [])
    .map((v, i) => `${i} : ${v >= 0 ? ' ' : ''}${v.toFixed(3)}`)
    .join('\n');
  el('probe-steps').textContent = probe.steps
    .map((s) =>
      s.skipped
        ? `${s.position} : passé`
        : `${s.position} : boutons [${s.buttons.join(', ')}] axes [${s.axes
            .map((a) => `${a.index}=${a.value}`)
            .join(', ')}]`,
    )
    .join('\n');
}

const TEMPLATE = `
<style>
  .probe { position: fixed; inset: 0; overflow: auto; padding: 24px; background: #f6f1e7;
    color: #2b2b2b; font: 16px/1.4 system-ui, sans-serif; pointer-events: auto; }
  .probe h1 { margin: 0 0 12px; font-size: 24px; }
  .probe .instruction { font-size: 22px; margin: 12px 0; min-height: 2.8em; }
  .probe pre { background: #fff; padding: 8px; border-radius: 6px; white-space: pre-wrap; }
  .probe .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .probe .buttons span { display: inline-block; width: 34px; margin: 2px; padding: 6px 0;
    text-align: center; border-radius: 6px; background: #ddd; }
  .probe .buttons span.on { background: #46a758; color: #fff; }
  .probe button { font-size: 16px; margin-right: 8px; padding: 6px 12px; }
</style>
<div class="probe" data-testid="probe-phase">
  <h1>Sonde des manettes</h1>
  <div class="instruction" data-testid="probe-instruction"></div>
  <p>
    <button data-command="skip">Passer (Échap)</button>
    <button data-command="back">Retour (⌫)</button>
    <button data-command="restart">Recommencer (R)</button>
    <input data-testid="probe-label" placeholder="nom : ds3, sf30-xinput…" />
    <button data-command="export" data-testid="probe-export">Exporter le JSON (E)</button>
  </p>
  <div class="grid">
    <div>
      <h2>Manettes branchées</h2><pre data-testid="probe-pads"></pre>
      <h2>Manette sondée</h2><pre data-testid="probe-id"></pre>
      <div class="buttons" data-testid="probe-buttons"></div>
      <pre data-testid="probe-axes"></pre>
    </div>
    <div>
      <h2>Relevé</h2><pre data-testid="probe-steps"></pre>
      <h2>JSON</h2><pre data-testid="probe-json"></pre>
    </div>
  </div>
</div>`;
