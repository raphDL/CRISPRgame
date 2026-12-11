/*
 * The scene renderer. Draws the current location: backdrop, atmosphere, the
 * people you can talk to, and the hotspots you can look at, collect or travel
 * through. Also draws the top bar (world, act, travel, notebook, evidence,
 * ask-the-mentor) and the location drawer.
 *
 * It reads content and state; it writes state only through save/effects and the
 * dialogue runner. No story lives here.
 */

import { save } from './state.js';
import { bus } from './bus.js';
import { el, mount, clear } from './dom.js';
import { HISTORICAL, LAB, locationById } from '../content/locations.js';
import { CHARACTERS } from '../content/characters.js';
import { evidenceById } from '../content/evidence.js';
import { sampleById } from '../content/samples.js';
import { actByNumber } from '../content/acts.js';
import { hintsForAct } from '../content/hints.js';
import { talkTo } from './dialogue.js';
import { openPanel } from './lab.js';
import { applyEffects } from './effects.js';

const root = () => document.getElementById('scene');
const bar = () => document.getElementById('topbar');

export function render() {
  const s = save.get();
  const loc = locationById(s.location) ?? locationById(s.world === 'lab' ? 'lab-main' : 'palace-entrance');
  renderBar(s, loc);
  renderScene(s, loc);
}

function renderBar(s, loc) {
  const act = actByNumber(s.act);
  mount(bar(),
    el('div', { class: 'bar-left' }, [
      el('span', { class: `world-chip ${s.world}` }, [s.world === 'lab' ? 'MODERN LAB' : 'IMPERIAL RUSSIA · 1912']),
      el('span', { class: 'act-chip' }, [act ? act.title : `Act ${s.act}`]),
    ]),
    el('div', { class: 'bar-right' }, [
      el('button', { class: 'bar-btn', onclick: toggleDrawer }, ['▦ Travel']),
      el('button', { class: 'bar-btn', onclick: () => openPanel('notebook') }, ['✎ Notebook']),
      el('button', { class: 'bar-btn', onclick: () => openPanel('evidence-board') }, ['▤ Evidence']),
      el('button', { class: 'bar-btn hint', onclick: askMentor }, ['? Ask the mentor']),
    ]),
  );
}

function renderScene(s, loc) {
  const container = root();
  clear(container);

  const backdrop = el('div', { class: `backdrop ${loc.backdrop}`, 'data-bg': loc.backdrop });
  const title = el('div', { class: 'loc-title' }, [
    el('h1', {}, [loc.name]),
    el('p', { class: 'atmosphere' }, [loc.atmosphere]),
  ]);

  // People you can speak to.
  const people = el('div', { class: 'actors' },
    (loc.characters ?? []).map((cid) => {
      const c = CHARACTERS[cid];
      if (!c) return null;
      return el('button', { class: 'actor', style: `--tint:${c.tint}`, onclick: () => { talkTo(cid); } }, [
        el('span', { class: 'actor-face' }, [c.name[0]]),
        el('span', { class: 'actor-name' }, [c.name]),
        el('span', { class: 'actor-role' }, [c.role]),
      ]);
    }).filter(Boolean));

  // Lab panels, if this is a lab location.
  const panels = loc.panels
    ? el('div', { class: 'lab-panels' }, loc.panels.map((p) =>
      el('button', { class: 'lab-panel-btn', onclick: () => openPanel(p) }, [labPanelLabel(p)])))
    : null;

  // Hotspots: look / collect / travel, filtered by their reveal() gate.
  const spots = el('div', { class: 'hotspots' },
    (loc.hotspots ?? [])
      .filter((h) => (h.reveal ? safe(h.reveal) : true))
      .map((h) => hotspotButton(loc, h)));

  // append() stringifies null to the text "null", so drop falsy children.
  container.append(...[backdrop, title, people, panels, spots].filter(Boolean));
}

function hotspotButton(loc, h) {
  const s = save.get();
  const done = (h.kind === 'look' && h.evidence && s.evidence[h.evidence])
    || (h.kind === 'sample' && h.sample && s.samples[h.sample]);
  const icon = { look: '⌕', sample: '◉', travel: '⟳' }[h.kind] ?? '•';
  return el('button', { class: `hotspot ${h.kind} ${done ? 'done' : ''}`, onclick: () => interact(loc, h) }, [
    el('span', { class: 'hs-icon' }, [icon]),
    el('span', {}, [h.label + (done ? '  ✓' : '')]),
  ]);
}

function interact(loc, h) {
  if (h.kind === 'travel') {
    toast(h.note);
    save.goto(h.to.world, h.to.location);
    bus.emit('progress:check');
    render();
    return;
  }
  if (h.kind === 'look') {
    if (h.evidence) save.addEvidence(h.evidence);
    applyEffects(h.effects);
    modal(evidenceById(h.evidence)?.title ?? h.label, h.text, h.evidence ? 'Added to evidence.' : null);
    render();
    return;
  }
  if (h.kind === 'sample') {
    const added = save.addSample(h.sample);
    applyEffects(h.effects);
    const sm = sampleById(h.sample);
    modal(sm?.label ?? h.label, h.note, added ? 'Sample added to the lab inventory.' : 'Already collected.');
    render();
    return;
  }
  if (h.kind === 'action') {
    applyEffects(h.effects);
    modal(h.label, h.note, null);
    render();
  }
}

/* ── location drawer ── */

function toggleDrawer() {
  const d = document.getElementById('drawer');
  if (!d) return;
  d.hidden = !d.hidden;
  if (!d.hidden) fillDrawer();
}

function fillDrawer() {
  const s = save.get();
  const d = document.getElementById('drawer');
  const list = s.world === 'lab' ? LAB : HISTORICAL;
  mount(d,
    el('div', { class: 'drawer-head' }, [
      el('strong', {}, [s.world === 'lab' ? 'Laboratory' : 'The Palace, 1912']),
      el('button', { class: 'drawer-close', onclick: toggleDrawer }, ['×']),
    ]),
    el('div', { class: 'drawer-list' },
      list.map((l) => {
        const locked = l.unlock ? !safe2(l.unlock) : false;
        return el('button', {
          class: `drawer-item ${l.id === s.location ? 'here' : ''} ${locked ? 'locked' : ''}`,
          disabled: locked ? '' : null,
          onclick: locked ? null : () => { save.goto(s.world, l.id); toggleDrawer(); render(); },
        }, [locked ? `\u{1f512} ${l.name}` : l.name]);
      })),
    el('div', { class: 'drawer-foot' }, [
      el('button', { class: 'drawer-travel', onclick: () => {
        const to = s.world === 'lab' ? 'historical' : 'lab';
        save.goto(to, to === 'lab' ? 'lab-main' : 'palace-entrance');
        toggleDrawer(); render();
      } }, [s.world === 'lab' ? '⟳ Travel to 1912' : '⟳ Travel to the modern lab']),
    ]),
  );
}

/* ── the mentor's progressive hint ── */

function askMentor() {
  const s = save.get();
  const pool = hintsForAct(s.act);
  const key = `hint:${s.act}:`;
  const used = Object.keys(s.flags).filter((f) => f.startsWith(key)).length;
  const next = pool[Math.min(used, pool.length - 1)];
  if (used < pool.length) save.setFlag(`${key}${used}`);
  modal('Dr. Vane', next ?? 'You know enough to move. Trust the evidence you have.', 'Hint');
}

/* ── small UI primitives ── */

export function modal(title, body, tag) {
  const m = document.getElementById('modal');
  mount(m,
    el('div', { class: 'modal-card' }, [
      tag ? el('span', { class: 'modal-tag' }, [tag]) : null,
      el('h2', {}, [title]),
      el('p', {}, [body ?? '']),
      el('button', { class: 'modal-ok', onclick: () => { m.hidden = true; } }, ['Close']),
    ]));
  m.hidden = false;
}

let toastTimer;
function toast(text) {
  if (!text) return;
  const t = document.getElementById('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

function labPanelLabel(p) {
  return {
    computer: '⌨ Computer & tools',
    samples: '◉ Sample inventory',
    sequencing: '≡ Sequencing',
    'evidence-board': '▤ Evidence board',
    notebook: '✎ Notebook',
    'family-tree': '⚘ Family tree',
    rnaseq: '∿ RNA-seq',
    forensics: '⚐ Forensics',
  }[p] ?? p;
}

function safe(fn) { try { return fn(save.get()); } catch { return false; } }
function safe2(fn) { try { return fn(save.get()); } catch { return true; } }

bus.on('nav:changed', render);
bus.on('state:changed', () => { /* cheap enough to leave manual; render() called by callers */ });
