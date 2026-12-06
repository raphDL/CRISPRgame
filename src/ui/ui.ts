/*
 * The interface: dialogue, the portable laboratory, the notebook.
 *
 * All of it is DOM over the canvas, for one reason that governs the whole project —
 * a student has to be able to select a coordinate or an accession and paste it into
 * ClinVar. Canvas text cannot be selected, copied, zoomed by the browser, or read by
 * a screen reader. So anything scientific is real HTML text at a real font size, and
 * the pixel art stays where pixel art belongs.
 *
 * The interface is also kept deliberately small. The brief asks for the village to be
 * the focus; a panel is opened, used and shut, and nothing but a thin status line is
 * on screen while you are walking.
 */

import { bus } from '../game/systems/bus';
import { INVESTIGATION, type Finding } from '../content/investigation';
import { isCorrect } from '../game/systems/answers';
import type { Npc } from '../content/npcs';
import { PORTRAIT_INDEX } from '../content/portrait-index';
import { audio } from '../game/systems/audio';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) =>
  document.querySelector(sel) as T;

/* ───────────────────────── state ─────────────────────────
 *
 * What the player has established. Structured answers only; the free-text note is
 * recorded and never scored. Saved to localStorage, which is the only storage this
 * game has — no account, no server, nothing transmitted anywhere.
 */

const SAVE_KEY = 'saltwater.v1';

interface Save {
  solved: string[];
  notes: Record<string, string>;
  met: string[];
  lineIndex: Record<string, number>;
}

const save: Save = load();

function load(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { solved: [], notes: {}, met: [], lineIndex: {}, ...JSON.parse(raw) };
  } catch { /* a corrupt save is not worth crashing over */ }
  return { solved: [], notes: {}, met: [], lineIndex: {} };
}

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

/* ───────────────────────── panels ───────────────────────── */

let openPanel: string | null = null;

function show(id: string) {
  closeAll();
  openPanel = id;
  $(`#${id}`).hidden = false;
  $('#scrim').hidden = false;
  bus.emit('ui:open');
  // Focus the first thing worth focusing, so the panel is usable from the keyboard.
  const target = $(`#${id}`).querySelector<HTMLElement>('input, textarea, button, a');
  target?.focus();
}

export function closeAll() {
  for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.hidden = true;
  $('#scrim').hidden = true;
  if (openPanel) { openPanel = null; bus.emit('ui:close'); }
}

/* ───────────────────────── dialogue ───────────────────────── */

function speak(npc: Npc) {
  const i = save.lineIndex[npc.id] ?? 0;
  const line = npc.lines[Math.min(i, npc.lines.length - 1)];
  save.lineIndex[npc.id] = Math.min(i + 1, npc.lines.length - 1);
  if (!save.met.includes(npc.id)) save.met.push(npc.id);
  persist();

  $('#dlg-name').textContent = npc.name;
  $('#dlg-text').textContent = line;

  // One row of square frames; CSS turns --frame into the offset, so the maths stays
  // correct both at 2× and when the portrait shrinks on a narrow screen.
  $('#dlg-portrait').style.setProperty('--frame', String(PORTRAIT_INDEX[npc.sprite] ?? 0));

  const more = (save.lineIndex[npc.id] ?? 0) < npc.lines.length - 1
    || i < npc.lines.length - 1;
  $('#dlg-more').hidden = !more;
  show('dialogue');
}

/* ───────────────────────── the portable laboratory ───────────────────────── */

function renderLab() {
  const host = $('#lab-body');
  host.innerHTML = '';

  const intro = document.createElement('p');
  intro.className = 'lab-note';
  intro.textContent = 'The instrument reads. It does not interpret. '
    + 'Everything below is what came off the sample; what it means is your problem, '
    + 'and the archives are where you will find out.';
  host.append(intro);

  for (const sample of INVESTIGATION.samples) {
    const card = document.createElement('section');
    card.className = 'sample';
    card.innerHTML = `<h3>${sample.label}</h3><p class="prov">${sample.provenance}</p>`;
    const dl = document.createElement('dl');
    for (const row of sample.readout) {
      const dt = document.createElement('dt');
      dt.textContent = row.field;
      const dd = document.createElement('dd');
      // Selectable, copyable, real text. This is the whole point of the DOM layer.
      dd.innerHTML = `<code>${row.value}</code>`;
      const copy = document.createElement('button');
      copy.className = 'copy';
      copy.type = 'button';
      copy.textContent = 'copy';
      copy.onclick = async () => {
        await navigator.clipboard?.writeText(row.value).catch(() => {});
        copy.textContent = 'copied';
        setTimeout(() => { copy.textContent = 'copy'; }, 1200);
      };
      dd.append(copy);
      dl.append(dt, dd);
    }
    card.append(dl);
    host.append(card);
  }

  const tools = document.createElement('section');
  tools.className = 'tools';
  tools.innerHTML = '<h3>The archives</h3>';
  for (const tool of INVESTIGATION.tools) {
    const a = document.createElement('a');
    a.href = tool.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.innerHTML = `<strong>${tool.name}</strong><span>${tool.why}</span>`;
    tools.append(a);
  }
  host.append(tools);
}

/* ───────────────────────── the notebook ───────────────────────── */

function renderNotebook() {
  const host = $('#nb-body');
  host.innerHTML = '';

  for (const f of INVESTIGATION.findings) {
    host.append(findingRow(f));
  }

  const note = document.createElement('div');
  note.className = 'free';
  note.innerHTML = '<label for="nb-free">What do you make of it?</label>'
    + '<p class="hint">Recorded, never marked. This is for you and for your instructor; '
    + 'the game will not tell you whether it agrees.</p>';
  const ta = document.createElement('textarea');
  ta.id = 'nb-free';
  ta.rows = 5;
  ta.value = save.notes.free ?? '';
  ta.oninput = () => { save.notes.free = ta.value; persist(); };
  note.append(ta);
  host.append(note);

  const done = INVESTIGATION.findings.every((f) => save.solved.includes(f.id));
  const end = document.createElement('div');
  end.className = 'conclusion';
  end.hidden = !done;
  if (done) {
    end.innerHTML = `<h3>${INVESTIGATION.title}</h3>`
      + INVESTIGATION.conclusion.map((p) => `<p>${p}</p>`).join('');
  }
  host.append(end);
}

function findingRow(f: Finding) {
  const solved = save.solved.includes(f.id);
  const row = document.createElement('div');
  row.className = `finding${solved ? ' is-solved' : ''}`;
  row.dataset.finding = f.id;

  const label = document.createElement('label');
  label.textContent = f.prompt;
  label.htmlFor = `fi-${f.id}`;

  const input = document.createElement('input');
  input.id = `fi-${f.id}`;
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = f.expects;
  input.value = save.notes[f.id] ?? '';
  input.disabled = solved;

  const status = document.createElement('p');
  status.className = 'status';
  status.textContent = solved ? f.onCorrect : '';

  const check = async () => {
    const value = input.value;
    save.notes[f.id] = value;
    if (!value.trim()) { status.textContent = ''; status.className = 'status'; return; }
    if (await isCorrect(value, f.normalise, f.hash)) {
      if (!save.solved.includes(f.id)) save.solved.push(f.id);
      persist();
      renderNotebook();
      bus.emit('solved', f.id);
    } else {
      // Rejected, not corrected. Saying what the right answer is would remove the
      // exercise; saying "close" would be a hint the instructor did not sanction.
      status.textContent = 'Not that. Check it against the archives.';
      status.className = 'status is-wrong';
      persist();
    }
  };

  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); void check(); } };
  const go = document.createElement('button');
  go.type = 'button';
  go.textContent = solved ? '✓' : 'Record';
  go.disabled = solved;
  go.onclick = () => void check();

  const line = document.createElement('div');
  line.className = 'field';
  line.append(input, go);
  row.append(label, line, status);
  return row;
}

/* ───────────────────────── wiring ───────────────────────── */

export function initUi() {
  // Set here rather than in the stylesheet so the path goes through Vite's base and
  // survives deployment into a subdirectory.
  $('#dlg-portrait').style.backgroundImage =
    `url("${import.meta.env.BASE_URL}assets/portraits.png")`;

  bus.on('dialogue', (npc) => speak(npc as Npc));
  bus.on('place', (name) => { $('#hud-place').textContent = String(name); });
  bus.on('clock', (t) => { $('#hud-clock').textContent = String(t); });

  $('#btn-lab').onclick = () => { renderLab(); show('lab'); };
  $('#btn-notebook').onclick = () => { renderNotebook(); show('notebook'); };
  $('#btn-brief').onclick = () => show('brief');

  // Sound. The button is also a gesture, so pressing it is what starts the audio
  // context the first time if the player has not clicked the world yet.
  const sound = $<HTMLButtonElement>('#btn-sound');
  const paintSound = () => {
    sound.textContent = audio.muted ? 'Sound off' : 'Sound on';
    sound.setAttribute('aria-pressed', String(!audio.muted));
    sound.classList.toggle('is-off', audio.muted);
  };
  sound.onclick = () => { audio.start(); audio.toggleMute(); paintSound(); };
  paintSound();
  for (const b of document.querySelectorAll<HTMLButtonElement>('.panel-close')) {
    b.onclick = closeAll;
  }
  $('#scrim').onclick = closeAll;

  document.addEventListener('keydown', (e) => {
    const typing = ['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName);
    if (e.key === 'Escape') { closeAll(); return; }
    if (typing || openPanel) return;
    const k = e.key.toLowerCase();
    if (k === 'l') { e.preventDefault(); renderLab(); show('lab'); }
    if (k === 'n') { e.preventDefault(); renderNotebook(); show('notebook'); }
    if (k === 'm') { e.preventDefault(); audio.start(); audio.toggleMute(); paintSound(); }
  });

  $('#brief-body').innerHTML = `<h3>${INVESTIGATION.title}</h3>`
    + INVESTIGATION.brief.map((p) => `<p>${p}</p>`).join('');

  // The opening beat. Shown once per browser; after that the player knows.
  if (!save.met.length && !save.solved.length) setTimeout(() => show('brief'), 700);
}
