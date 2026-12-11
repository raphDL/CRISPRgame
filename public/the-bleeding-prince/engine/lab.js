/*
 * The modern laboratory: the panels where the player interprets evidence.
 *
 * Each panel is a function that builds DOM from state + content. The panels are
 * the player's instruments; they never hand over a conclusion. The sequencing
 * panel shows BASES, not "the pathogenic SNP is #2"; the forensics panel shows a
 * marker table and lets the player decide the match; the computer links out to
 * the REAL tools and takes a typed answer, checked against a hash.
 *
 * Progression flags set here (all gated so routes can't deadlock):
 *   saw-three-snps   viewing the alignment once the gene is known (Act I)
 *   knows-gene/variant/diagnosis/editor   solved puzzles (Acts I–III)
 *   guide-submitted  a structurally valid 20 nt guide (Act III)
 *   therapy-ready    simulated validation run after authorisation (Act III)
 *   cleared-the-edit reviewing the editing results and concluding (Act IV)
 *   rescue-ready / found-toxin   RNA-seq rescue + toxicology (Act V)
 *   knows-culprit    forensic match confirmed (Act VI)
 */

import { save } from './state.js';
import { bus } from './bus.js';
import { el, mount, clear } from './dom.js';
import { SAMPLES, F9_TEMPLATE, sampleById } from '../content/samples.js';
import { PUZZLES } from '../content/puzzles.js';
import { TOOLS, toolById } from '../content/tools.js';
import { EVIDENCE } from '../content/evidence.js';
import { toFasta, download, matches } from './science.js';

const SITES = [1, 2, 3];

export function openPanel(id) {
  const overlay = document.getElementById('panel');
  overlay.hidden = false;
  const body = builders[id] ? builders[id]() : el('p', {}, ['(panel not found)']);
  mount(overlay,
    el('div', { class: 'panel-card' }, [
      el('div', { class: 'panel-head' }, [
        el('strong', {}, [PANEL_TITLES[id] ?? id]),
        el('button', { class: 'panel-close', onclick: () => { overlay.hidden = true; } }, ['×']),
      ]),
      el('div', { class: 'panel-body' }, [body]),
    ]));
}

const PANEL_TITLES = {
  computer: 'Computer & bioinformatics tools',
  samples: 'Biological sample inventory',
  sequencing: 'Sequencing & alignment',
  'evidence-board': 'Evidence board',
  notebook: 'Research notebook',
  'family-tree': 'Family tree',
  rnaseq: 'Transcriptomics (RNA-seq)',
  forensics: 'Forensic DNA comparison',
};

/* ───────────────────────────── Computer ───────────────────────────── */

function computerPanel() {
  const s = save.get();
  const wrap = el('div', {}, [
    el('p', { class: 'muted' }, ['Use the real tools in a new tab, then bring your answer back here. Nothing is auto-filled; a wrong answer is simply not accepted.']),
    el('div', { class: 'tool-links' }, Object.entries(TOOLS).map(([k, t]) =>
      el('a', { class: 'tool-link', href: t.url, target: '_blank', rel: 'noopener', title: t.hint }, [t.name, ' ↗']))),
  ]);

  // Open puzzles for the current act whose prerequisites are met.
  const open = Object.entries(PUZZLES).filter(([id, p]) =>
    p.act <= s.act && !save.isSolved(id) && p.kind !== 'forensic'
    && (p.needs ? safe(p.needs) : true));

  if (!open.length) wrap.append(el('p', { class: 'muted' }, ['No open questions right now. Keep investigating.']));
  for (const [id, p] of open) wrap.append(puzzleBlock(id, p));

  // Act III: simulated validation unlocks the therapy once the guide is in and
  // the mentor has authorised the design.
  if (s.flags['guide-submitted'] && s.flags['mentor-authorised'] && !s.flags['therapy-ready']) {
    wrap.append(el('div', { class: 'lab-action' }, [
      el('p', {}, ['Guide submitted. Run the simulated validation experiment to confirm editing before treating the patient.']),
      el('button', { class: 'go', onclick: () => {
        save.setFlag('therapy-ready');
        save.note({ id: 'nb-validated', title: 'Validation passed', body: 'Simulated edit validated. The therapy is ready to administer at the palace.' });
        bus.emit('progress:check'); openPanel('computer');
      } }, ['Run simulated validation']),
    ]));
  }
  if (s.flags['therapy-ready'] && !s.flags['alexei-treated']) {
    wrap.append(el('p', { class: 'ok' }, ['✓ Therapy ready. Travel to the palace and administer it to Alexei.']));
  }

  // Solved summary (no answers echoed beyond what the player typed).
  const solved = Object.keys(s.solved);
  if (solved.length) wrap.append(el('p', { class: 'muted small' }, [`Solved: ${solved.join(', ')}`]));
  return wrap;
}

function puzzleBlock(id, p) {
  const tool = toolById(p.tool);
  const input = el('input', { class: 'answer', placeholder: p.placeholder ?? 'your answer', type: 'text' });
  const feedback = el('span', { class: 'feedback' }, ['']);

  async function submit() {
    const raw = input.value.trim();
    if (!raw) return;
    let correct = false;
    if (p.kind === 'guide') correct = validGuide(raw);
    else correct = await matches(raw, p.hashes ?? []);
    if (correct) {
      save.solve(id, raw);
      if (p.gate) save.setFlag(p.gate);
      feedback.textContent = '✓ accepted';
      feedback.className = 'feedback ok';
      bus.emit('progress:check');
      setTimeout(() => openPanel('computer'), 400);
    } else {
      feedback.textContent = '✗ not accepted';
      feedback.className = 'feedback no';
      // One progressive, method-only nudge (never the answer).
      if (p.wrongHint) setTimeout(() => { feedback.textContent = p.wrongHint; feedback.className = 'feedback hint'; }, 600);
    }
  }
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });

  return el('div', { class: 'puzzle' }, [
    el('p', { class: 'puzzle-q' }, [p.prompt]),
    tool ? el('a', { class: 'tool-inline', href: tool.url, target: '_blank', rel: 'noopener' }, [`Open ${tool.name} ↗`]) : null,
    el('div', { class: 'answer-row' }, [input, el('button', { class: 'go', onclick: submit }, ['Submit']), feedback]),
  ]);
}

/** A guide is 20 nt of DNA letters. Structural check only — no "right" sequence
 * is asserted while the design is a placeholder (brief §8). */
function validGuide(raw) {
  const g = raw.toUpperCase().replace(/[^ACGT]/g, '');
  return g.length === 20;
}

/* ───────────────────────────── Samples ───────────────────────────── */

function samplesPanel() {
  const s = save.get();
  const held = Object.keys(SAMPLES).filter((id) => s.samples[id]);
  if (!held.length) return el('p', { class: 'muted' }, ['No samples yet. Collect blood in the palace.']);
  return el('div', {}, [
    el('p', { class: 'muted' }, ['Download a FASTA to BLAST or align. Sequences are clearly-marked placeholders until the datasets are finalised.']),
    el('div', { class: 'sample-list' }, held.map((id) => {
      const sm = SAMPLES[id];
      const isF9 = /F9frag|RNA/.test(sm.fastaId);
      return el('div', { class: 'sample' }, [
        el('div', {}, [el('strong', {}, [sm.label]), el('p', { class: 'muted small' }, [sm.note])]),
        isF9 ? el('button', { class: 'ghost', onclick: () =>
          download(`${sm.fastaId}.fasta`, toFasta(sm, F9_TEMPLATE)) }, ['↓ FASTA']) : null,
      ]);
    })),
  ]);
}

/* ─────────────────────────── Sequencing ─────────────────────────── */

function sequencingPanel() {
  const s = save.get();
  if (!s.flags['knows-gene'] && !s.samples['sm-alexei']) {
    return el('p', { class: 'muted' }, ['Collect and BLAST a sample first (Computer panel).']);
  }
  // Mark that the player has seen the three variable sites (Act I completion).
  if (s.flags['knows-gene'] && !s.flags['saw-three-snps']) {
    save.setFlag('saw-three-snps');
    save.note({ id: 'nb-threesnps', title: 'Three candidate SNPs', body: 'The alignment shows three positions that differ from the reference. Any of the three could be the cause — for now.' });
    bus.emit('progress:check');
  }

  const held = Object.keys(SAMPLES).filter((id) => s.samples[id] && /F9frag/.test(SAMPLES[id].fastaId));
  const rows = [['Reference', ['C', 'A', 'T']], ...held.map((id) => [SAMPLES[id].label, SAMPLES[id].genotype])];

  const table = el('table', { class: 'align' }, [
    el('tr', {}, [el('th', {}, ['Sample']), ...SITES.map((n) => el('th', {}, [`SNP ${n}`]))]),
    ...rows.map(([name, g]) => el('tr', {}, [
      el('td', {}, [name]),
      ...g.map((b, i) => el('td', { class: `base ${b !== ['C', 'A', 'T'][i] ? 'diff' : ''}` }, [b])),
    ])),
  ]);

  const out = el('div', {}, [
    el('p', { class: 'muted' }, ['Aligned candidate sites. Compare samples yourself; the alignment states bases, not conclusions.']),
    table,
  ]);
  if (s.act >= 4) out.append(editingResults());
  return out;
}

/* ───────────────────── Editing results (Act IV) ───────────────────── */

function editingResults() {
  const s = save.get();
  const rows = [
    ['On-target (SNP 2)', 'Corrected — mutant allele reverted to reference', 'ok'],
    ['Off-target predictions', 'Top sites sequenced: no edits detected', 'ok'],
    ['Bystander edit', 'One adjacent base edited — SYNONYMOUS (no amino-acid change)', 'warn'],
    ['Editing efficiency', '~64% of alleles corrected', 'ok'],
    ['Factor IX activity', 'Rising: 3% → 22% of normal', 'ok'],
  ];
  const box = el('div', { class: 'editing' }, [
    el('h3', {}, ['Editing results']),
    el('table', { class: 'results' }, rows.map(([k, v, cls]) =>
      el('tr', { class: cls }, [el('td', {}, [k]), el('td', {}, [v])]))),
  ]);
  if (!s.flags['cleared-the-edit']) {
    box.append(el('button', { class: 'go', onclick: () => {
      save.setFlag('cleared-the-edit');
      save.note({ id: 'nb-cleared', title: 'The edit is not the cause', body: 'On-target corrected, no off-targets, the bystander is synonymous, Factor IX is rising. The therapy is working. Something else is hurting him.' });
      bus.emit('progress:check'); openPanel('sequencing');
    } }, ['The edit is working — look elsewhere']));
  } else {
    box.append(el('p', { class: 'ok' }, ['✓ Edit cleared. The cause of the crisis is not the DNA.']));
  }
  return box;
}

/* ───────────────────────── Evidence board ───────────────────────── */

function evidencePanel() {
  const s = save.get();
  const held = Object.keys(EVIDENCE).filter((id) => s.evidence[id]);
  if (!held.length) return el('p', { class: 'muted' }, ['No evidence yet. Explore the palace.']);
  return el('div', { class: 'board' }, held.map((id) => {
    const e = EVIDENCE[id];
    const unlocked = e.secondAct && s.act >= e.secondAct;
    return el('div', { class: 'card-ev' }, [
      el('strong', {}, [e.title]),
      el('p', {}, [e.summary]),
      unlocked ? el('p', { class: 'later' }, ['↳ ', e.later]) : null,
    ]);
  }));
}

/* ───────────────────────────── Notebook ───────────────────────────── */

function notebookPanel() {
  const s = save.get();
  if (!s.notebook.length) return el('p', { class: 'muted' }, ['Empty. The notebook fills itself as you learn.']);
  return el('div', { class: 'notes' }, s.notebook.map((n) =>
    el('div', { class: 'note' }, [
      el('span', { class: 'note-act' }, [`Act ${n.act ?? '?'}`]),
      el('strong', {}, [n.title]),
      el('p', {}, [n.body]),
    ])));
}

/* ─────────────────────────── Family tree ─────────────────────────── */

function familyTreePanel() {
  const s = save.get();
  // The tree fills in as the player proves relationships. Nothing is given away
  // before the evidence for it exists.
  const known = [];
  known.push(['Alexei', 'the patient', true]);
  if (s.flags['met-alexandra']) known.push(['Alexandra (mother)', 'carrier — passes the X', true]);
  if (s.samples['sm-alexei']) known.push(['Nicholas II (father)', 'did NOT pass the affected X', s.act >= 2]);
  if (s.flags['knows-variant']) known.push(['Healthy maternal relative', 'carries the harmless variants', true]);
  if (s.flags['heard-gossip'] || s.route === 'C') known.push(['Sergei (guard)', "Alexandra's maternal half-brother", true]);
  return el('div', {}, [
    el('p', { class: 'muted' }, ['What you have established about the bloodline. Gaps remain until the evidence fills them.']),
    el('div', { class: 'tree' }, known.map(([who, rel, solid]) =>
      el('div', { class: `tnode ${solid ? '' : 'faint'}` }, [el('strong', {}, [who]), el('span', {}, [rel])]))),
  ]);
}

/* ───────────────────────────── RNA-seq ───────────────────────────── */

function rnaseqPanel() {
  const s = save.get();
  if (s.act < 5) return el('p', { class: 'muted' }, ['Available once the DNA has been cleared (Act V).']);
  const datasets = [
    ['rnaseq_pre.tsv', 'Before CRISPR treatment'],
    ['rnaseq_post.tsv', 'After treatment, before the crisis'],
    ['rnaseq_crisis.tsv', 'During the crisis'],
  ];
  const wrap = el('div', {}, [
    el('p', { class: 'muted' }, ['Three timepoints. Several genes in one response pathway spike during the crisis. (Datasets are placeholders — data/rnaseq/.)']),
    el('div', { class: 'tool-links' }, datasets.map(([f, label]) =>
      el('button', { class: 'ghost', title: label, onclick: () => download(f, placeholderRnaseq(f, label)) }, [`↓ ${f}`]))),
    el('div', { class: 'db' }, [
      el('h3', {}, ['Research database (excerpt)']),
      el('p', {}, ['The upregulated genes belong to the fictional "VASCULAR STRESS RESPONSE" pathway. A candidate rescue agent, ', el('strong', {}, ['Drug X']), ', antagonises this pathway in simulated assays. [PLACEHOLDER]']),
    ]),
  ]);
  if (!s.flags['rescue-ready']) {
    wrap.append(el('button', { class: 'go', onclick: () => {
      save.setFlag('rescue-ready');
      save.note({ id: 'nb-rescue', title: 'A rescue', body: 'The crisis pathway has a candidate antagonist, Drug X. Worth administering.' });
      bus.emit('progress:check'); openPanel('rnaseq');
    } }, ['Flag Drug X as the rescue']));
  }
  if (!s.flags['found-toxin']) {
    wrap.append(el('button', { class: 'ghost wide', onclick: () => {
      save.setFlag('found-toxin');
      save.note({ id: 'nb-tox', title: 'Toxicology', body: 'A toxicology screen finds a fictional toxin associated with a fictional flower. This was no accident of the therapy.' });
      bus.emit('progress:check'); openPanel('rnaseq');
    } }, ['Run a toxicology screen on the crisis sample']));
  } else {
    wrap.append(el('p', { class: 'ok' }, ['✓ Toxicology: a toxin linked to a pale flower. Someone poisoned him.']));
  }
  if (s.flags['rescue-ready'] && !s.flags['administered-drug']) {
    wrap.append(el('p', { class: 'ok' }, ['✓ Drug X ready. Travel to the palace to administer it.']));
  }
  return wrap;
}

/* ──────────────────────────── Forensics ──────────────────────────── */

function forensicsPanel() {
  const s = save.get();
  if (s.act < 6) return el('p', { class: 'muted' }, ['Available during the forensic investigation (Act VI).']);
  if (!s.samples['sm-trace']) return el('p', { class: 'muted' }, ['Collect the blood trace from the graveyard first.']);

  const refs = Object.keys(SAMPLES).filter((id) => s.samples[id] && id !== 'sm-trace' && SAMPLES[id].forensic);
  const trace = SAMPLES['sm-trace'].forensic;
  const markers = ['Marker A', 'Marker B', 'Amel'];

  const rows = [['Unknown trace', trace, null], ...refs.map((id) => {
    const f = SAMPLES[id].forensic;
    const match = f.every((v, i) => v === trace[i]);
    return [SAMPLES[id].label, f, match];
  })];

  const haveGuard = s.samples['sm-guard'];
  const table = el('table', { class: 'align' }, [
    el('tr', {}, [el('th', {}, ['Sample']), ...markers.map((m) => el('th', {}, [m])), el('th', {}, ['Match'])]),
    ...rows.map(([name, f, match]) => el('tr', { class: match ? 'matchrow' : '' }, [
      el('td', {}, [name]),
      ...f.map((v) => el('td', { class: 'base' }, [v])),
      el('td', {}, [match == null ? '—' : (match ? '✓' : '')]),
    ])),
  ]);

  const wrap = el('div', {}, [
    el('p', { class: 'muted' }, ['Comparison on independent forensic markers (not F9 — F9 cannot separate relatives).']),
    table,
  ]);
  if (!haveGuard) {
    wrap.append(el('p', { class: 'warn' }, ['No reference profile matches. You need a sample from one more person — ask around the palace (the guard’s quarters).']));
  } else if (!s.flags['knows-culprit']) {
    wrap.append(el('button', { class: 'go', onclick: () => {
      save.solve('pz-forensic', 'guard');
      save.setFlag('knows-culprit');
      save.note({ id: 'nb-culprit', title: 'The match', body: 'The graveyard trace matches Sergei on every independent marker. The guard was there.' });
      bus.emit('progress:check'); openPanel('forensics');
    } }, ['Confirm the match']));
  } else {
    wrap.append(el('p', { class: 'ok' }, ['✓ The trace matches the guard. Now find out why. (His quarters, Act VII.)']));
  }
  return wrap;
}

/* ─────────────────────────────── utils ─────────────────────────────── */

function placeholderRnaseq(file, label) {
  const spike = /crisis/.test(file);
  const genes = ['VSR1', 'VSR2', 'VSR3', 'CTRL1', 'CTRL2'];
  const lines = ['# PLACEHOLDER RNA-seq counts — replace with real data (brief §8)',
    `# ${label}`, 'gene\tcounts_norm'];
  for (const g of genes) {
    const base = g.startsWith('VSR') ? (spike ? 1800 + Math.floor(Math.random() * 400) : 120)
      : 500 + Math.floor(Math.random() * 60);
    lines.push(`${g}\t${base}`);
  }
  return lines.join('\n') + '\n';
}

function safe(fn) { try { return fn(save.get()); } catch { return false; } }

const builders = {
  computer: computerPanel,
  samples: samplesPanel,
  sequencing: sequencingPanel,
  'evidence-board': evidencePanel,
  notebook: notebookPanel,
  'family-tree': familyTreePanel,
  rnaseq: rnaseqPanel,
  forensics: forensicsPanel,
};
