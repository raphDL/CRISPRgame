/*
 * The editor's document: the world, its history, and its draft on disk.
 *
 * Undo is SNAPSHOT-BASED. Every committed change stores a full copy of the
 * world. That is the unfashionable choice — the fashionable one is a command
 * log with an inverse per operation — and it is the right one here: a world is
 * a few tens of kilobytes of JSON, a hundred of them is a few megabytes, and in
 * exchange undo is correct by construction. A command log has to get the
 * inverse of every operation right, including the ones added later, and the bug
 * it produces is "undo quietly corrupted my map", which costs more than the
 * memory ever will.
 *
 * Changes are made through `edit()`, which takes a mutator, runs it on a copy,
 * and pushes the result. Nothing mutates the live world in place, so a render
 * can never catch it half-changed.
 */

import { cloneWorld, worldToJson, type World } from '../content/world';

/** How many steps back you can go. */
const HISTORY = 80;

/** Where the work in progress lives between visits. */
const DRAFT_KEY = 'saltwater.editor.draft';
/** How long to wait after the last change before writing the draft. */
const AUTOSAVE_MS = 700;

export class Doc {
  private past: World[] = [];

  private future: World[] = [];

  private timer: number | undefined;

  /** Bumped on every change, so the UI can tell whether to redraw. */
  version = 0;

  /** False once anything has been edited since the last export. */
  saved = true;

  listeners: Array<() => void> = [];

  world: World;

  constructor(world: World) {
    this.world = world;
  }

  on(fn: () => void) { this.listeners.push(fn); }

  private changed() {
    this.version += 1;
    for (const fn of this.listeners) fn();
    this.scheduleDraft();
  }

  /**
   * Make a change, undoably.
   *
   * `label` is not used for anything yet beyond being readable in a debugger;
   * it is here because the day there is an "Undo: move house" menu item, the
   * information needs to already be in the history rather than reconstructed.
   */
  edit(label: string, fn: (w: World) => void) {
    const next = cloneWorld(this.world);
    fn(next);
    this.past.push(this.world);
    if (this.past.length > HISTORY) this.past.shift();
    this.future = [];
    this.world = next;
    this.saved = false;
    void label;
    this.changed();
  }

  /** Replace the document wholesale — a new map, or an import. */
  replace(world: World, { keepHistory = false } = {}) {
    if (keepHistory) this.past.push(this.world);
    else this.past = [];
    this.future = [];
    this.world = world;
    this.saved = true;
    this.changed();
  }

  get canUndo() { return this.past.length > 0; }

  get canRedo() { return this.future.length > 0; }

  undo() {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.world);
    this.world = prev;
    this.saved = false;
    this.changed();
  }

  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.world);
    this.world = next;
    this.saved = false;
    this.changed();
  }

  /* ── the draft ── */

  /**
   * Write the draft a short while after the last change.
   *
   * Debounced, because painting terrain fires a change per cell the pointer
   * crosses and serialising the map on each one would make the brush stutter.
   */
  private scheduleDraft() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      try {
        localStorage.setItem(DRAFT_KEY, worldToJson(this.world));
      } catch (e) {
        // A full quota is not worth interrupting the work for; the export
        // button still works and that is the real save.
        console.warn('draft not saved:', e);
      }
    }, AUTOSAVE_MS) as unknown as number;
  }

  /** Write the draft now, without waiting. Used before play-testing. */
  flushDraft() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    try {
      localStorage.setItem(DRAFT_KEY, worldToJson(this.world));
    } catch { /* see above */ }
  }
}

/** The draft from last time, if there is one. Caller validates. */
export function readDraft(): string | null {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

export function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to do */ }
}
