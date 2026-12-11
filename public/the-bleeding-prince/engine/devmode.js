/*
 * Development mode. Toggle with the key "`" (backtick) or by loading with
 * ?dev=1. Lets us jump between acts, grant evidence/samples, inspect state and
 * reset — exactly the harness the brief §7 asks for. It only ever WRITES state
 * through the same save API the game uses, so a dev jump cannot reach a state
 * the game itself could not.
 *
 * "Jump to Act N" seeds the minimal flags and samples that make acts 1..N-1
 * complete, so every panel downstream has what it expects and no route is
 * half-set. This is also what the smoke test leans on.
 */

import { save } from './state.js';
import { bus } from './bus.js';
import { el, mount } from './dom.js';
import { computeAct } from '../content/acts.js';

// `jumpTo` is used by the dev UI (below) and re-exported for the smoke test.

/** The cumulative flags/samples that mark each act complete. Order matters.
 * Exported so the smoke test can seed states without touching private code. */
export const SEED = [
  // After Act 1
  { flags: ['guard-let-me-in', 'met-mentor', 'alexei-consents', 'knows-gene', 'saw-three-snps'],
    samples: ['sm-alexei'] },
  // After Act 2 (defaults to Route C so the guard sample exists downstream)
  { flags: ['met-alexandra', 'alexandra-consents', 'maid-consents', 'heard-gossip',
    'guard-offered-blood', 'knows-variant', 'knows-diagnosis'],
    samples: ['sm-alexandra', 'sm-maid', 'sm-relative', 'sm-guard'], route: 'C' },
  // After Act 3
  { flags: ['mentor-authorised', 'knows-editor', 'guide-submitted', 'therapy-ready', 'alexei-treated'] },
  // After Act 4
  { flags: ['cleared-the-edit'] },
  // After Act 5
  { flags: ['rescue-ready', 'found-toxin', 'administered-drug'], samples: ['sm-alexei-rna'] },
  // After Act 6
  { flags: ['flower-traced-to-graveyard', 'knows-culprit'],
    samples: ['sm-trace'], evidence: ['ev-flower-sample', 'ev-blood-trace'] },
];

/** Apply SEED steps i..j (0-based, inclusive) without resetting. */
export function applySeedRange(i, j) {
  for (let k = i; k <= j && k < SEED.length; k += 1) {
    const step = SEED[k];
    (step.flags ?? []).forEach((f) => save.setFlag(f));
    (step.samples ?? []).forEach((s) => save.addSample(s));
    (step.evidence ?? []).forEach((e) => save.addEvidence(e));
    if (step.route) save.setRoute(step.route);
  }
}

export function jumpTo(n) {
  save.reset();
  applySeedRange(0, n - 2);
  bus.emit('progress:check');
  save.goto(n >= 4 ? 'lab' : 'historical', n >= 4 ? 'lab-main' : 'palace-entrance');
  bus.emit('dev:jumped', n);
}

export function initDevMode() {
  const panel = document.getElementById('dev');
  const show = new URL(location.href).searchParams.get('dev') === '1';
  panel.hidden = !show;

  window.addEventListener('keydown', (e) => {
    if (e.key === '`' || (e.key === 'd' && e.ctrlKey && e.shiftKey)) {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) renderDev();
    }
  });
  bus.on('state:changed', () => { if (!panel.hidden) renderDev(); });
  if (show) renderDev();

  function renderDev() {
    const s = save.get();
    mount(panel,
      el('div', { class: 'dev-head' }, ['DEV  ', el('span', { class: 'muted' }, [`act ${s.act} / computed ${computeAct(s)} / world ${s.world} / route ${s.route ?? '—'}`])]),
      el('div', { class: 'dev-acts' }, [1, 2, 3, 4, 5, 6, 7].map((n) =>
        el('button', { onclick: () => jumpTo(n) }, [`Act ${n}`]))),
      el('div', { class: 'dev-row' }, [
        el('button', { onclick: () => { save.reset(); bus.emit('progress:check'); bus.emit('dev:jumped', 1); } }, ['Reset']),
        el('button', { onclick: () => { console.log(JSON.parse(JSON.stringify(s))); } }, ['Dump state → console']),
        el('button', { onclick: () => { panel.hidden = true; } }, ['Hide']),
      ]),
      el('div', { class: 'dev-state muted small' }, [
        `flags: ${Object.keys(s.flags).filter((f) => !f.startsWith('hint:')).join(', ') || '—'}`,
        el('br'),
        `samples: ${Object.keys(s.samples).join(', ') || '—'}`,
        el('br'),
        `evidence: ${Object.keys(s.evidence).join(', ') || '—'}`,
      ]),
    );
  }
}
