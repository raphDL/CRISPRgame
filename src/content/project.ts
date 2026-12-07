/*
 * A PROJECT: several worlds that know about each other.
 *
 * A world (world.ts) is one map and is complete on its own — the game can load
 * one and nothing here is needed to play it. A project is the next thing up: a
 * village, the cottage you can walk into, and the laboratory three hundred
 * years away, together with the fact that a door in one arrives at a cell in
 * another.
 *
 * WHY THIS IS A WRAPPER AND NOT A NEW FORMAT
 *
 * `worlds` is a plain list of the same `World` objects, unchanged. A project
 * can be taken apart into the files it came from and a single world can be
 * lifted out of one and shipped on its own. The connections live on the props
 * inside each world, as `interact.to`, not in a table here — so a world carries
 * its own exits and does not stop making sense when it is moved.
 *
 * What this file adds is only what no single world can know: whether the place
 * a door names exists, and whether the cell it arrives on is inside it. That is
 * `validateProject`, and it is the whole reason the type exists.
 *
 * It is plain JSON, like a world, so JSON.parse(JSON.stringify(p)) is a copy.
 */

import {
  WORLD_FORMAT, cloneWorld, validateWorld, type Destination, type World,
} from './world.ts';

/** Bumped only for a change that breaks old files. Tracks the world format. */
export const PROJECT_FORMAT = 1;

export interface Project {
  format: typeof PROJECT_FORMAT;
  /** Shown in the editor's title. Not an identifier. */
  name: string;
  /** Every map. The first is where play-testing starts unless `start` says. */
  worlds: World[];
  /** The id of the world to open first. Falls back to `worlds[0]`. */
  start?: string;
}

export function emptyProject(name: string, first: World): Project {
  return { format: PROJECT_FORMAT, name, worlds: [first], start: first.id };
}

export function worldIn(p: Project, id: string): World | null {
  return p.worlds.find((w) => w.id === id) ?? null;
}

export function startWorld(p: Project): World | null {
  return (p.start ? worldIn(p, p.start) : null) ?? p.worlds[0] ?? null;
}

/**
 * Every exit in the project, with the world it leaves from.
 *
 * Used by the editor to draw the connection list, by `validateProject` to check
 * the far end, and by "make the return trip" to find out whether one already
 * exists. One place that knows how to find a connection, so the three cannot
 * disagree about what counts as one.
 */
export interface Exit {
  /** The world the exit is IN. */
  from: string;
  /** Its index in that world's `props`. */
  prop: number;
  /** The cell it stands on. */
  x: number;
  y: number;
  kind: 'enter' | 'travel';
  to: Destination;
}

export function exitsIn(w: World): Exit[] {
  const out: Exit[] = [];
  w.props.forEach((p, prop) => {
    const k = p.interact?.kind;
    if ((k === 'enter' || k === 'travel') && p.interact?.to) {
      out.push({ from: w.id, prop, x: p.x, y: p.y, kind: k, to: p.interact.to });
    }
  });
  return out;
}

export function allExits(p: Project): Exit[] {
  return p.worlds.flatMap(exitsIn);
}

/**
 * Whether an exit has a way back.
 *
 * "A way back" is any exit in the destination world that arrives in the world
 * this one leaves from, within one cell of where this one stands. Within one
 * cell rather than exactly on it, because a door's return trip lands you in
 * FRONT of the door rather than inside it, which is right and which an exact
 * test would call unpaired.
 */
export function returnTripFor(p: Project, e: Exit): Exit | null {
  const there = worldIn(p, e.to.place);
  if (!there) return null;
  return exitsIn(there).find((back) => back.to.place === e.from
    && Math.abs(back.to.x - e.x) <= 1 && Math.abs(back.to.y - e.y) <= 1) ?? null;
}

/* ───────────────────────── checking one ───────────────────────── */

/**
 * Everything wrong with a project, as sentences.
 *
 * Each world is checked on its own first, then the things only a project can
 * see: duplicate ids, a door to a place that is not here, and an arrival cell
 * outside the map it arrives in. Those three are exactly the failures that a
 * single-world check cannot catch and that turn up as a black screen.
 *
 * An arrival on a cell you cannot stand on is NOT an error. Whether a cell is
 * walkable depends on the terrain legend and on every prop's footprint, which
 * is the game's business, and a map being half-built is normal in an editor.
 * The game clears a space on arrival instead; see WorldScene.arriveAt.
 */
export function validateProject(p: unknown): string[] {
  const out: string[] = [];
  if (typeof p !== 'object' || p === null) return ['not an object'];
  const o = p as Partial<Project>;
  if (o.format !== PROJECT_FORMAT) {
    out.push(`format is ${JSON.stringify(o.format)}, expected ${PROJECT_FORMAT}`);
  }
  if (typeof o.name !== 'string') out.push('name is missing or not a string');
  if (!Array.isArray(o.worlds) || !o.worlds.length) {
    out.push('a project needs at least one world');
    return out;
  }

  const seen = new Set<string>();
  for (const w of o.worlds) {
    const id = (w as Partial<World>)?.id;
    for (const m of validateWorld(w)) out.push(`${id ?? '?'}: ${m}`);
    if (typeof id === 'string') {
      if (seen.has(id)) out.push(`two worlds share the id "${id}"`);
      seen.add(id);
    }
  }
  if (o.start && !seen.has(o.start)) {
    out.push(`start names "${o.start}", which is not a world in this project`);
  }

  const by = new Map(o.worlds.map((w) => [w.id, w] as const));
  for (const e of allExits(o as Project)) {
    const there = by.get(e.to.place);
    if (!there) {
      out.push(`${e.from} ${e.x},${e.y}: goes to "${e.to.place}", which is not in this project`);
    } else if (e.to.x >= there.width || e.to.y >= there.height) {
      out.push(`${e.from} ${e.x},${e.y}: arrives at ${e.to.x},${e.to.y}, `
        + `outside ${there.id} (${there.width} x ${there.height})`);
    }
  }
  return out;
}

export function projectFromJson(text: string): { project: Project } | { errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { errors: [`not valid JSON: ${(e as Error).message}`] };
  }
  const errors = validateProject(data);
  if (errors.length) return { errors };
  return { project: data as Project };
}

export function projectToJson(p: Project): string {
  return JSON.stringify(p, null, 2);
}

export function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

/**
 * A free id derived from a name: lower case, hyphens, no collisions.
 *
 * Ids go into other worlds' destinations, so they have to be stable and they
 * have to be unique. Deriving one from the name means the common case needs no
 * thought, and the suffix means duplicating "cottage" twice gives cottage-2 and
 * cottage-3 rather than a silent overwrite.
 */
export function freeId(p: Project, from: string): string {
  const base = from.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    || 'map';
  if (!worldIn(p, base)) return base;
  for (let n = 2; ; n += 1) {
    const id = `${base}-${n}`;
    if (!worldIn(p, id)) return id;
  }
}

/**
 * Copy a world into the project under a new id.
 *
 * Its own exits are rewritten only where they pointed AT ITSELF: a duplicated
 * cottage's inside-facing door should lead back into the copy, not into the
 * original. Exits to other worlds are left alone, because a copy of the village
 * still wants its own door into the one cottage that exists.
 */
export function duplicateWorld(p: Project, id: string, name?: string): Project {
  const src = worldIn(p, id);
  if (!src) return p;
  const copy = cloneWorld(src);
  copy.name = name ?? `${src.name} copy`;
  copy.id = freeId(p, copy.name);
  for (const prop of copy.props) {
    if (prop.interact?.to?.place === id) prop.interact.to.place = copy.id;
  }
  return { ...p, worlds: [...p.worlds, copy] };
}

/**
 * Rename a world's id, and follow every door that pointed at it.
 *
 * Without the second half, renaming a map silently breaks every way into it —
 * and it breaks them in the OTHER files, where nobody looking at the map they
 * just renamed would think to check.
 */
export function renameWorldId(p: Project, from: string, to: string): Project {
  if (from === to) return p;
  const worlds = p.worlds.map((w) => {
    const next = cloneWorld(w);
    if (next.id === from) next.id = to;
    for (const prop of next.props) {
      if (prop.interact?.to?.place === from) prop.interact.to.place = to;
    }
    return next;
  });
  return { ...p, worlds, start: p.start === from ? to : p.start };
}

/** Remove a world. Doors that led to it are left, and validation reports them. */
export function removeWorld(p: Project, id: string): Project {
  const worlds = p.worlds.filter((w) => w.id !== id);
  if (!worlds.length) return p;
  return { ...p, worlds, start: p.start === id ? worlds[0].id : p.start };
}

/** A project holding exactly the worlds given, for shipping one as a place. */
export function projectOf(name: string, worlds: World[], start?: string): Project {
  return {
    format: PROJECT_FORMAT, name, worlds, start: start ?? worlds[0]?.id,
  };
}

/** Re-exported so a caller needs one import to work with a project. */
export { WORLD_FORMAT };
