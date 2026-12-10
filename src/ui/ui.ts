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
import { isCorrect, normalise, unseal, keyOf } from '../game/systems/answers';
import { NPCS, type Npc } from '../content/npcs';
import { noteById } from '../content/notes';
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
  /** Samples picked up off a map, by id. */
  took: string[];
}

const save: Save = load();

function load(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { solved: [], notes: {}, met: [], lineIndex: {}, took: [], ...JSON.parse(raw) };
  } catch { /* a corrupt save is not worth crashing over */ }
  return { solved: [], notes: {}, met: [], lineIndex: {}, took: [] };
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

/** Who the dialogue box is showing, so E can ask them for the next line. */
let speaking: Npc | null = null;

function speak(npc: Npc) {
  speaking = npc;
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
  $('#dialogue').dataset.more = more ? '1' : '';
  show('dialogue');
}

/**
 * E or Space while somebody is speaking: their next line, or, after the last
 * one, the box closes. This is what "Press E again for more" has always
 * promised; before, the world ignored E while a panel was open and the
 * interface ignored it too, so the hint described a key that did nothing.
 */
function continueDialogue() {
  if (speaking && $('#dialogue').dataset.more) speak(speaking);
  else closeAll();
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
    card.dataset.sample = sample.id;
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

/* ───────────────────────── what a placed object shows ─────────────────────────
 *
 * Five of the nine interaction kinds end here. Every one of them is given an
 * ID and looks the content up: an approved note, a sample, a document, an
 * archive. None of them is given text.
 *
 * That is the whole safety property of placing interactive objects in a map
 * editor, and it is worth stating where the code is rather than only in
 * AGENTS.md: a signpost can show you something the instructor wrote and
 * approved, and it cannot show you anything else. An id that names nothing
 * shows nothing and warns in the console — a map saved before a sample was
 * renamed is a mistake to fix, not a reason to crash.
 */

/** The note panel, used for an approved note and for an archive's rationale. */
function showNote(title: string, body: string, link?: { href: string; text: string }) {
  $('#note-title').textContent = title;
  const host = $('#note-body');
  host.innerHTML = '';
  const p = document.createElement('p');
  p.textContent = body;
  host.append(p);
  if (link) {
    /*
     * The only network this game does is a link the student clicks, and it
     * opens in a new tab — AGENTS.md §2. It is an anchor rather than a
     * window.open so that it behaves like a link: middle-click, copy address,
     * and a visible destination.
     */
    const a = document.createElement('a');
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'tool';
    a.textContent = link.text;
    host.append(a);
  }
  show('note');
}

function examine(id: unknown) {
  const note = noteById(typeof id === 'string' ? id : undefined);
  if (!note) { console.warn(`examine names note "${id}", which does not exist`); return; }
  showNote('Note', note.text);
}

function openArchive(name: unknown) {
  const tool = INVESTIGATION.tools.find((t) => t.name === name);
  if (!tool) { console.warn(`archive names "${name}", which is not one of this case's tools`); return; }
  showNote(tool.name, tool.why, { href: tool.url, text: `Open ${tool.name} in a new tab` });
}

/**
 * A sample, collected or read.
 *
 * Both open the portable laboratory, because that is where a reading lives and
 * there is no second place for one. `collect` and `readout` differ only in
 * whether the sample is recorded as taken first. The instrument DISPLAYS and
 * EXPORTS; it does not interpret, and pressing E on a machine in a map does not
 * change that — AGENTS.md §2.
 */
function openSample(id: unknown, collect: boolean) {
  const sample = INVESTIGATION.samples.find((sm) => sm.id === id);
  if (!sample) { console.warn(`no sample "${id}"`); return; }
  if (collect && !save.took.includes(sample.id)) {
    save.took.push(sample.id);
    persist();
  }
  renderLab();
  show('lab');
  // Scroll the one that was used into view. With one sample this does nothing;
  // with six it is the difference between "it opened the laboratory" and "it
  // showed me the swab I just took".
  $(`#lab-body [data-sample="${CSS.escape(sample.id)}"]`)?.scrollIntoView({ block: 'nearest' });
}

function openDocument(id: unknown) {
  if (id === 'notebook') { renderNotebook(); show('notebook'); return; }
  if (id === 'brief' || id === 'case') { show('brief'); return; }
  console.warn(`no document "${id}"`);
}

/* ───────────────────────── the notebook ───────────────────────── */

/*
 * The notebook.
 *
 * A field journal, not a questionnaire. The investigator keeps four kinds of thing
 * in it, and they are kept apart because they are different kinds of evidence:
 *
 *   WITNESSES    who has been spoken to. Testimony. Not scored, not scoreable.
 *   SAMPLES      what was taken, and from whom.
 *   READINGS     what the instrument said. Verbatim, selectable, uninterpreted.
 *   FINDINGS     what the investigator has established from the archives. The only
 *                part that is checked, and it is checked against a hash.
 *   CONCLUSION   free prose. Recorded, never marked.
 *
 * Nothing in here interprets anything. The section headings are organisation, not
 * instruction: no section says what kind of answer is likely, no entry comments on
 * another, and a wrong finding is rejected without correction. The withholding
 * discipline in AGENTS.md applies to this file as much as to any villager's line.
 */

/**
 * One finding: the question, a field, and a verdict that is only ever "recorded" or
 * "not that".
 *
 * The rules this row exists to enforce, from AGENTS.md:
 *   - a wrong answer is REJECTED AND NOT CORRECTED. No "close", no first letter, no
 *     narrowing of the field.
 *   - the expected value is never in the DOM. What is compared is a hash.
 *   - the placeholder is a FORMAT hint and must not contain a value the student is
 *     being asked for.
 */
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
  status.textContent = '';
  // What it says once it is right is sealed under the answer (answers.ts), so
  // it is opened from the answer the student recorded, and only then.
  if (solved) {
    void unseal(f.sealed, normalise(save.notes[f.id] ?? '', f.normalise))
      .then((text) => { status.textContent = text ?? 'Recorded.'; });
  }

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

function section(title: string, note?: string) {
  const el = document.createElement('section');
  el.className = 'journal-part';
  el.innerHTML = `<h3>${title}</h3>${note ? `<p class="hint">${note}</p>` : ''}`;
  return el;
}

function renderWitnesses() {
  const el = section(
    'Witnesses',
    'Who has spoken to you. Their words are their own; nothing here is marked.',
  );
  const list = document.createElement('ul');
  list.className = 'witnesses';
  const met = NPCS.filter((n) => save.met.includes(n.id));
  if (!met.length) {
    list.innerHTML = '<li class="empty">Nobody yet. Press <kbd>E</kbd> beside someone.</li>';
  }
  for (const n of met) {
    const li = document.createElement('li');
    const heard = save.lineIndex[n.id] ?? 0;
    li.innerHTML = `<strong>${n.name}</strong>`
      + `<span class="count">${Math.min(heard + 1, n.lines.length)} of ${n.lines.length} heard</span>`;
    list.append(li);
  }
  el.append(list);
  return el;
}

function renderSamples() {
  const el = section('Samples', 'Taken in the village and read on the instrument.');
  for (const sm of INVESTIGATION.samples) {
    const card = document.createElement('div');
    card.className = 'sample';
    const dl = document.createElement('dl');
    for (const row of sm.readout) {
      dl.insertAdjacentHTML(
        'beforeend',
        `<dt>${row.field}</dt><dd><code>${row.value}</code></dd>`,
      );
    }
    card.innerHTML = `<h4>${sm.label}</h4><p class="prov">${sm.provenance}</p>`;
    card.append(dl);
    el.append(card);
  }
  return el;
}

function renderNotebook() {
  const host = $('#nb-body');
  host.innerHTML = '';
  host.append(renderWitnesses());
  host.append(renderSamples());

  const found = section(
    'Findings',
    'What you have established, from the archives. Recorded once it is right; '
    + 'never corrected if it is not.',
  );
  for (const f of INVESTIGATION.findings) found.append(findingRow(f));
  host.append(found);

  const note = section(
    'What you make of it',
    'Recorded, never marked. This is for you and for your instructor; the game will '
    + 'not tell you whether it agrees.',
  );
  const ta = document.createElement('textarea');
  ta.id = 'nb-free';
  ta.rows = 6;
  ta.placeholder = 'Write it as you would write it in the field.';
  ta.value = save.notes.free ?? '';
  ta.oninput = () => { save.notes.free = ta.value; persist(); };
  note.append(ta);
  host.append(note);

  const done = INVESTIGATION.findings.every((f) => save.solved.includes(f.id));
  const end = document.createElement('div');
  end.className = 'conclusion';
  end.hidden = true;
  if (done) {
    // Sealed under every answer together; it opens only from what the student
    // actually recorded.
    const key = keyOf(INVESTIGATION.findings.map((f) => normalise(save.notes[f.id] ?? '', f.normalise)));
    void unseal(INVESTIGATION.conclusion, key).then((text) => {
      if (!text) return;
      const h = document.createElement('h3');
      h.textContent = INVESTIGATION.title;
      end.append(h);
      for (const para of text.split('\n\n')) {
        const p = document.createElement('p');
        p.textContent = para;
        end.append(p);
      }
      end.hidden = false;
    });
  }
  host.append(end);
}

/* ───────────────────────── wiring ───────────────────────── */

export function initUi() {
  // Set here rather than in the stylesheet so the path goes through Vite's base and
  // survives deployment into a subdirectory.
  $('#dlg-portrait').style.backgroundImage =
    `url("${import.meta.env.BASE_URL}assets/portraits.png")`;

  bus.on('dialogue', (npc) => speak(npc as Npc));
  bus.on('examine', examine);
  bus.on('archive', openArchive);
  bus.on('document', openDocument);
  bus.on('collect', (id) => openSample(id, true));
  bus.on('readout', (id) => openSample(id, false));
  /*
   * What E would do right now, sent by the world whenever what is in front of
   * the player changes. An empty string hides the line rather than clearing it,
   * because a box that sits there empty is still furniture.
   *
   * It is a verb and nothing else — "Read the label", not what the label says.
   * The prompt is a hint that something is interactive; the content is behind
   * the key press, where the panel can show approved text and nothing else.
   */
  // Tapping the prompt is pressing E. On a phone it is the only E there is.
  $('#prompt').onclick = () => bus.emit('interact');
  bus.on('prompt', (verb) => {
    const el = $('#prompt');
    const text = typeof verb === 'string' ? verb : '';
    el.hidden = !text;
    el.innerHTML = '';
    if (!text) return;
    const key = document.createElement('kbd');
    key.textContent = 'E';
    el.append(key, document.createTextNode(text));
  });
  bus.on('place', (name) => { $('#hud-place').textContent = String(name); });
  bus.on('clock', (t) => { $('#hud-clock').textContent = String(t); });

  $('#btn-lab').onclick = () => { renderLab(); show('lab'); };
  $('#btn-notebook').onclick = () => { renderNotebook(); show('notebook'); };
  $('#btn-brief').onclick = () => show('brief');

  const view = $<HTMLButtonElement>('#btn-view');
  view.onclick = () => bus.emit('view:toggle', null);
  bus.on('view', (mode) => {
    view.innerHTML = mode === 'overview'
      ? 'Walk <kbd>Tab</kbd>' : 'Overview <kbd>Tab</kbd>';
  });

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
    if (typing) return;
    const k = e.key.toLowerCase();
    if (openPanel) {
      /*
       * The world listens on window and this listens on document, so stopping
       * the event here is what keeps the same key press from reaching the
       * scene once the panel has closed, and opening the conversation again.
       */
      const swallow = () => { e.preventDefault(); e.stopPropagation(); };
      if (openPanel === 'dialogue' && (k === 'e' || k === ' ')) { swallow(); continueDialogue(); return; }
      // The key that opened a panel closes it.
      if ((k === 'l' && openPanel === 'lab') || (k === 'n' && openPanel === 'notebook')) {
        swallow(); closeAll(); return;
      }
      return;
    }
    if (k === 'l') { e.preventDefault(); renderLab(); show('lab'); }
    if (k === 'n') { e.preventDefault(); renderNotebook(); show('notebook'); }
    if (k === 'm') { e.preventDefault(); audio.start(); audio.toggleMute(); paintSound(); }
  });

  $('#brief-body').innerHTML = `<h3>${INVESTIGATION.title}</h3>`
    + INVESTIGATION.brief.map((p) => `<p>${p}</p>`).join('');

  // The opening beat. Shown once per browser; after that the player knows.
  if (!save.met.length && !save.solved.length) setTimeout(() => show('brief'), 700);
}
