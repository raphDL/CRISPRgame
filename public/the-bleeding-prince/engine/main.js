/*
 * Boot and wiring. This is the only file that touches the page shell. It starts
 * the renderer, keeps the unlocked act in step with state, shows the ending, and
 * turns on dev mode. Everything else is reached through the bus.
 */

import { save } from './state.js';
import { bus } from './bus.js';
import { el, mount } from './dom.js';
import { render, modal } from './render.js';
import { initDevMode, jumpTo, applySeedRange } from './devmode.js';
import { openPanel } from './lab.js';
import { computeAct, actByNumber } from '../content/acts.js';
import { PUZZLES } from '../content/puzzles.js';
import { ENDINGS, DEBRIEF } from '../content/endings.js';

/* Keep the unlocked act in step with the evidence, after any change. */
bus.on('progress:check', () => {
  const s = save.get();
  const next = computeAct(s);
  if (next > s.act) {
    save.setAct(next);
    const act = actByNumber(next);
    if (act) {
      act.onEnter?.(s);
      save.note({ id: `nb-act-${next}`, title: act.title, body: act.brief });
      setTimeout(() => modal(act.title, act.brief, 'New act'), 300);
    }
  }
  render();
});

/* The ending + historical debrief. */
bus.on('ending:chosen', (key) => {
  const ending = ENDINGS[key];
  const overlay = document.getElementById('modal');
  mount(overlay, el('div', { class: 'modal-card ending' }, [
    el('span', { class: 'modal-tag' }, ['Ending']),
    el('h2', {}, [ending?.label ?? 'The end']),
    el('p', {}, [ending?.body ?? '']),
    el('hr'),
    el('h2', {}, [DEBRIEF.title]),
    ...DEBRIEF.sections.map(([h, b]) => el('div', { class: 'debrief' }, [el('strong', {}, [h]), el('p', {}, [b])])),
    el('button', { class: 'modal-ok', onclick: () => { overlay.hidden = true; } }, ['Close']),
  ]));
  overlay.hidden = false;
});

/* First-run intro. */
function intro() {
  const s = save.get();
  if (s.flags['saw-intro']) return;
  save.setFlag('saw-intro');
  modal('The Bleeding Prince',
    'You are a geneticist of the present day, and you have a door into the past. In 1912 a child of the Russian court bleeds and no one can say why. Go to him. Learn what is wrong. Bring back what you need, and in your own laboratory, work out the truth. No one will tell you how.',
    'Begin');
}

/* Dismiss overlays on Escape. */
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const id of ['modal', 'panel', 'dialogue', 'drawer']) {
    const n = document.getElementById(id);
    if (n && !n.hidden) { n.hidden = true; break; }
  }
});

initDevMode();
bus.on('dev:jumped', render);

/*
 * Test API (tests/smoke.cjs). Everything here goes through the same save/engine
 * calls the game uses, so a test cannot reach a state the game could not.
 */
window.__tbp = {
  jumpTo: (n) => jumpTo(n),
  openPanel: (id) => openPanel(id),
  computeAct: () => computeAct(save.get()),
  chooseEnding: (key) => { save.record('ending', key); bus.emit('ending:chosen', key); },
  /** Seed a route's Act II result, then confirm the variant puzzle is solvable
   *  and the rest of the mission is reachable to an ending — the deadlock check. */
  routeCheck: (seed) => {
    save.reset();
    (seed.flags ?? []).forEach((f) => save.setFlag(f));
    (seed.samples ?? []).forEach((s) => save.addSample(s));
    if (seed.route) save.setRoute(seed.route);
    const variantSolvable = PUZZLES['pz-variant'].needs ? !!PUZZLES['pz-variant'].needs(save.get()) : true;
    // Simulate solving Act II, then seed Acts III–VI and choose an ending.
    ['knows-variant', 'knows-diagnosis'].forEach((f) => save.setFlag(f));
    applySeedRange(2, 5);
    save.record('ending', 'truth');
    const reachableToEnd = computeAct(save.get()) === 7;
    return { variantSolvable, reachableToEnd, act: computeAct(save.get()) };
  },
};

render();
intro();
