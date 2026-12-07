/*
 * The editor's document: the PROJECT, its history, and its draft on disk.
 *
 * A project is several worlds that know about each other (src/content/project.ts).
 * The document holds the whole project and a cursor saying which world is being
 * edited, and `world` is a getter for that one. Every call site that only cares
 * about the map on screen — which is most of the editor — reads `doc.world` and
 * does not know the rest exists.
 *
 * WHY HISTORY IS PER PROJECT AND NOT PER WORLD
 *
 * A door is a prop in one world and an arrival cell in another, and renaming a
 * map rewrites every door that pointed at it. Undo on a per-world stack would
 * take back one half of that and leave the other, which is worse than no undo:
 * it produces a project that was never authored. One stack for the project means
 * a step is always a whole change.
 *
 * Undo is SNAPSHOT-BASED. Every committed change stores a full copy of the
 * project. That is the unfashionable choice — the fashionable one is a command
 * log with an inverse per operation — and it is the right one here: a project is
 * a few hundred kilobytes of JSON at most, and in exchange undo is correct by
 * construction. A command log has to get the inverse of every operation right,
 * including the ones added later, and the bug it produces is "undo quietly
 * corrupted my map", which costs more than the memory ever will.
 *
 * Changes are made through `edit()` (one world) or `editProject()` (the shape of
 * the project itself), both of which run a mutator on a copy and push the
 * result. Nothing mutates the live project in place, so a render can never catch
 * it half-changed.
 */

import { worldFromJson, type World } from '../content/world';
import {
  cloneProject, emptyProject, projectFromJson, projectToJson, startWorld, worldIn,
  type Project,
} from '../content/project';

/** How many steps back you can go. */
const HISTORY = 80;

/**
 * Where the work in progress lives between visits.
 *
 * A new key, because what is stored is now a project rather than a world. The
 * old key is still read once, so that work left in a tab before this change is
 * not thrown away — see `readDraft`.
 */
const DRAFT_KEY = 'saltwater.editor.project';
/** The pre-project draft: one world. Read for migration, never written. */
const OLD_DRAFT_KEY = 'saltwater.editor.draft';
/** How long to wait after the last change before writing the draft. */
const AUTOSAVE_MS = 700;

export class Doc {
  private past: Project[] = [];

  private future: Project[] = [];

  private timer: number | undefined;

  /** Bumped on every change, so the UI can tell whether to redraw. */
  version = 0;

  /** False once anything has been edited since the last export. */
  saved = true;

  listeners: Array<() => void> = [];

  project: Project;

  /** The id of the world being edited. Always a world that exists. */
  current: string;

  constructor(project: Project) {
    this.project = project;
    this.current = startWorld(project)!.id;
  }

  /**
   * The map `current` names, in a given project.
   *
   * With a fallback to the first map, and ONE function for it, so that the
   * `world` getter and `edit` can never resolve "the map on screen" differently
   * — which is how an edit ends up applied to a map nobody is looking at. The
   * fallback is reachable when something outside the document renames a world
   * in place, which the test harness does.
   */
  private open(p: Project): World {
    return worldIn(p, this.current) ?? p.worlds[0];
  }

  /** The map on screen. */
  get world(): World {
    return this.open(this.project);
  }

  /**
   * Put a map in its place WITHOUT touching history.
   *
   * This is the live-preview channel, and the only reason it is public: a paint
   * stroke and a drag rewrite the open map on every pointer event and commit a
   * single undo step on release, so they need a way to show the result that
   * does not push eighty steps first. See `paintAt` and `onMove` in main.ts,
   * which bump `version` themselves after assigning.
   *
   * Anything that is not a preview should use `edit` instead.
   */
  set world(w: World) {
    const at = this.project.worlds.findIndex((x) => x.id === this.current);
    const worlds = [...this.project.worlds];
    if (at >= 0) worlds[at] = w;
    else worlds.push(w);
    this.project = { ...this.project, worlds };
    this.current = w.id;
  }

  on(fn: () => void) { this.listeners.push(fn); }

  private changed() {
    this.version += 1;
    for (const fn of this.listeners) fn();
    this.scheduleDraft();
  }

  /**
   * Make a change to the world being edited, undoably.
   *
   * `label` is not used for anything yet beyond being readable in a debugger;
   * it is here because the day there is an "Undo: move house" menu item, the
   * information needs to already be in the history rather than reconstructed.
   */
  edit(label: string, fn: (w: World) => void) {
    this.editProject(label, (p) => {
      const w = this.open(p);
      if (w) fn(w);
    });
  }

  /**
   * Make a change to the project: add a world, rename one, rewire a door.
   *
   * The mutator gets the project and may replace `worlds` wholesale, which is
   * what the helpers in project.ts return. Anything it leaves pointing at a
   * world that no longer exists is reported by `validateProject`, not silently
   * repaired: a broken door the author can see is better than a door this layer
   * guessed the destination of.
   */
  editProject(label: string, fn: (p: Project) => Project | void) {
    const next = cloneProject(this.project);
    const out = fn(next) ?? next;
    this.past.push(this.project);
    if (this.past.length > HISTORY) this.past.shift();
    this.future = [];
    this.project = out;
    if (!worldIn(out, this.current)) this.current = this.open(out)?.id ?? startWorld(out)!.id;
    this.saved = false;
    void label;
    this.changed();
  }

  /** Switch which world is being edited. Not a change: nothing to undo. */
  select(id: string) {
    if (!worldIn(this.project, id) || id === this.current) return;
    this.current = id;
    this.changed();
  }

  /** Replace the whole project wholesale — a new one, or an import. */
  replaceProject(project: Project, { keepHistory = false } = {}) {
    if (keepHistory) this.past.push(this.project);
    else this.past = [];
    this.future = [];
    this.project = project;
    this.current = startWorld(project)!.id;
    this.saved = true;
    this.changed();
  }

  /**
   * Replace the world being edited — importing one map into an open project.
   *
   * Kept because most of the editor, and every test written before projects
   * existed, thinks in terms of one map. It is an ordinary undoable edit.
   */
  replace(world: World, { keepHistory = false } = {}) {
    if (keepHistory) this.past.push(this.project);
    else this.past = [];
    this.future = [];
    const at = this.project.worlds.findIndex((w) => w.id === this.current);
    const worlds = [...this.project.worlds];
    if (at >= 0) worlds[at] = world;
    else worlds.push(world);
    this.project = {
      ...this.project,
      worlds,
      start: this.project.start === this.current ? world.id : this.project.start,
    };
    this.current = world.id;
    this.saved = true;
    this.changed();
  }

  get canUndo() { return this.past.length > 0; }

  get canRedo() { return this.future.length > 0; }

  undo() {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.project);
    this.project = prev;
    if (!worldIn(prev, this.current)) this.current = startWorld(prev)!.id;
    this.saved = false;
    this.changed();
  }

  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.project);
    this.project = next;
    if (!worldIn(next, this.current)) this.current = startWorld(next)!.id;
    this.saved = false;
    this.changed();
  }

  /* ── the draft ── */

  private writeDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, projectToJson(this.project));
    } catch (e) {
      // A full quota is not worth interrupting the work for; the export
      // button still works and that is the real save.
      console.warn('draft not saved:', e);
    }
  }

  /**
   * Write the draft a short while after the last change.
   *
   * Debounced, because painting terrain fires a change per cell the pointer
   * crosses and serialising the project on each one would make the brush
   * stutter.
   */
  private scheduleDraft() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.writeDraft();
    }, AUTOSAVE_MS) as unknown as number;
  }

  /** Write the draft now, without waiting. Used before play-testing. */
  flushDraft() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.writeDraft();
  }
}

/**
 * Last session's work, if there is any that still parses.
 *
 * Reads the project draft first, then falls back to the single-world draft
 * written before projects existed and wraps it in a project of one. Migration by
 * reading rather than by a conversion step: there is nothing to run, and a
 * half-finished map from before the change simply opens.
 */
export function readDraft(): Project | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(DRAFT_KEY); } catch { return null; }
  if (raw) {
    const got = projectFromJson(raw);
    if ('project' in got) return got.project;
    console.warn('draft discarded:', got.errors);
    return null;
  }
  let old: string | null = null;
  try { old = localStorage.getItem(OLD_DRAFT_KEY); } catch { return null; }
  if (!old) return null;
  const got = worldFromJson(old);
  if ('world' in got) return emptyProject(got.world.name || 'Project', got.world);
  console.warn('old draft discarded:', got.errors);
  return null;
}

export function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to do */ }
}
