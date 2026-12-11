/*
 * Persistent mission state.
 *
 * Everything the player has done lives here and nowhere else: which act they
 * are in, which flags are set, which evidence and samples they hold, which
 * puzzles they have solved, which notebook entries exist. It is a plain object,
 * saved to localStorage on every change, so a reload drops the player back
 * exactly where they were. No backend, same as the base game (CLAUDE.md rule 2).
 *
 * The engine knows these shapes; it does NOT know any story. Flags are opaque
 * strings the content files invent. That is what keeps the narrative editable
 * without touching the engine.
 */

import { bus } from './bus.js';

const KEY = 'bleeding-prince/save/v1';

function blank() {
  return {
    act: 1,                 // highest act unlocked (1..7)
    world: 'historical',    // 'historical' | 'lab'
    location: 'palace-entrance',
    flags: {},              // flag -> true
    evidence: {},           // evidence id -> true
    samples: {},            // sample id -> true
    solved: {},             // puzzle id -> the accepted answer that solved it
    notebook: [],           // [{ id, title, body, act }]
    seen: {},               // dialogue/node id -> true (for "new since last time")
    route: null,            // 'A' | 'B' | 'C' chosen in Act II (any one suffices)
    choices: {},            // free-form decision record, e.g. ending choice
    createdAt: Date.now(),
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...blank(), ...JSON.parse(raw) };
  } catch { /* fall through to a fresh save */ }
  return blank();
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  bus.emit('state:changed', state);
}

export const save = {
  get() { return state; },

  reset() { state = blank(); persist(); },

  /** Load an arbitrary state object (dev mode, act jumps). */
  replace(next) { state = { ...blank(), ...next }; persist(); },

  setFlag(flag, value = true) {
    if (value) state.flags[flag] = true; else delete state.flags[flag];
    persist();
  },
  has(flag) { return !!state.flags[flag]; },

  addEvidence(id) {
    if (state.evidence[id]) return false;
    state.evidence[id] = true;
    persist();
    bus.emit('evidence:added', id);
    return true;
  },
  hasEvidence(id) { return !!state.evidence[id]; },

  addSample(id) {
    if (state.samples[id]) return false;
    state.samples[id] = true;
    persist();
    bus.emit('sample:added', id);
    return true;
  },
  hasSample(id) { return !!state.samples[id]; },

  solve(puzzleId, answer) {
    state.solved[puzzleId] = answer;
    persist();
    bus.emit('puzzle:solved', { id: puzzleId, answer });
  },
  isSolved(puzzleId) { return puzzleId in state.solved; },

  note(entry) {
    if (state.notebook.some((n) => n.id === entry.id)) return;
    state.notebook.push({ act: state.act, ...entry });
    persist();
    bus.emit('notebook:added', entry);
  },

  setAct(act) {
    if (act > state.act) { state.act = act; bus.emit('act:advanced', act); }
    persist();
  },

  setRoute(route) { state.route = route; persist(); },

  goto(world, location) {
    state.world = world;
    if (location) state.location = location;
    persist();
    bus.emit('nav:changed', { world, location: state.location });
  },

  markSeen(id) { state.seen[id] = true; persist(); },
  wasSeen(id) { return !!state.seen[id]; },

  record(key, value) { state.choices[key] = value; persist(); },
};
