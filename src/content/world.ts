/*
 * THE WORLD FORMAT.
 *
 * One shape, written once, read by both the game and the editor. There is no
 * second representation and no conversion step: what the editor saves is what
 * `WorldScene` loads, and what `places.ts` ships is the same object the editor
 * can open. A format that exists twice drifts, and then a map looks right in the
 * editor and wrong in the game, which is the worst bug a tool like this can have.
 *
 * It is plain JSON. Every field is a string, a number, a boolean, or an array or
 * record of those — no functions, no classes, no undefined-vs-missing games. So
 * `JSON.parse(JSON.stringify(world))` is a faithful copy, which is what undo,
 * autosave, export and play-test all rely on.
 *
 * TWO COORDINATE SYSTEMS, AND THEY ARE NOT THE SAME ONE
 *
 * A world is a grid of CELLS. A cell is a logical unit of the map: one step for
 * the player, one character in a terrain row, one entry in the collision grid.
 * How many pixels a cell is drawn at is `tileSize`, and nothing in the logic
 * knows or cares — the village is 16, the quay is 64, and the same code walks
 * both. Change `tileSize` and the map does not change shape; it changes
 * resolution.
 *
 * That separation is why artwork can be replaced with artwork of another size
 * without touching a single coordinate, and it is worth protecting. If you find
 * yourself writing a number of pixels into a world file, something has gone
 * wrong.
 *
 * Props sit on a cell AND may be nudged off its centre by a fraction of a cell
 * (`ox`, `oy`). That is a drawing offset, not a logical one: the prop still
 * belongs to its cell for collision and for depth ordering. See WorldProp.
 */

import type { Material } from '../game/systems/terrain.ts';

/** The format version. Bumped only for a change that breaks old files. */
export const WORLD_FORMAT = 1;

export interface WorldProp {
  /** An asset key from the manifest — `PROPS`/`QUAY_PROPS` in assets.ts. */
  key: string;
  /** The CELL the prop's origin stands on. Integers. */
  x: number;
  y: number;
  /**
   * Sub-cell nudge, as a fraction of one cell. `ox: 0.5` is half a cell right.
   *
   * This exists because a lantern, a rope coil or a basket is much smaller than
   * a 64 px cell, and three of them snapped to three cell centres look like
   * three things on a chessboard rather than a pile of gear somebody put down.
   *
   * It moves the PICTURE only. Collision still comes from the prop's cell and
   * the manifest's footprint, and so does depth ordering — a prop nudged half a
   * cell down still sorts against the row it was placed on. That is deliberate:
   * the alternative is a decoration that silently blocks a cell it does not
   * look like it is on.
   */
  ox?: number;
  oy?: number;
  /** Which frame, for props that are a strip of variants. */
  frame?: number;
  /** Flip horizontally. */
  flip?: boolean;
}

/**
 * Backwards-compatible alias.
 *
 * `Placement` was the name before the editor existed and before props could be
 * nudged off a cell centre. The content files still say Placement and there is
 * no reason to churn them.
 */
export type Placement = WorldProp;

/**
 * Somebody standing in the world.
 *
 * WHAT THIS DELIBERATELY DOES NOT CARRY: anything they say.
 *
 * A villager's lines live in `src/content/npcs.ts`, next to the note recording
 * what the case they belong to must never mention. Every line there was
 * written against the withholding discipline in AGENTS.md §4 — case 001 does
 * not state the editor's activity window, does not say the editor acts on more
 * than one base, never uses the word "bystander" — and a villager who says the
 * wrong helpful thing destroys a case as thoroughly as printing the answer key.
 *
 * So the editor can put a person on a map and say who they are. It cannot give
 * them a new thing to say. `npc` points at an existing villager by id and
 * borrows their name and their approved lines; a person with no `npc` is
 * scenery, and says nothing at all rather than saying something nobody checked.
 */
export interface WorldNpc {
  /** The actor sheet they are drawn from: four rows of six. */
  sprite: string;
  /** The CELL they stand on. Integers — people walk on cells. */
  x: number;
  y: number;
  /** Which way they face when still. */
  facing?: 'down' | 'left' | 'right' | 'up';
  /** How many cells they wander within. 0 or absent means they stay put. */
  roam?: number;
  /** The id of a villager in npcs.ts whose name and lines they use. */
  npc?: string;
}

export interface World {
  format: typeof WORLD_FORMAT;
  /** Stable identifier. `?place=<id>` opens it. */
  id: string;
  /** Shown in the interface. */
  name: string;
  /** The sheet the terrain is drawn from. */
  tileset: string;
  /** The player's sheet here. Four rows of six; see BootScene. */
  actor: string;
  /** Pixels per cell. The logic never reads this; only the renderer does. */
  tileSize: number;
  /** Cells across and down. Must agree with `terrain`; validateWorld checks. */
  width: number;
  height: number;
  /** One string per row, one character per cell, keyed into `materials`. */
  terrain: string[];
  /**
   * The legend. Every character used in `terrain` must appear here.
   *
   * `Material` is already JSON-safe — strings, numbers, booleans and arrays of
   * those — so it goes into the file as it stands.
   */
  materials: Record<string, Material>;
  props: WorldProp[];
  /** People. Optional: a world without any is a world without any. */
  npcs?: WorldNpc[];
  spawn: { x: number; y: number };
  /**
   * Tile names to frame numbers, for materials that name their tiles rather
   * than giving `frames` directly. Our own generated tilesets have names
   * because we wrote them; supplied artwork does not, and uses numbers.
   */
  tileIndex?: Record<string, number>;
}

/* ───────────────────────── building one ───────────────────────── */

/**
 * Fill in `format`, and derive `width`/`height` from the terrain if they were
 * not given.
 *
 * This is what lets the content files stay as they are: they already describe a
 * world, they simply never had to say so. Deriving the size rather than making
 * every file repeat it means the two can never disagree in a hand-written file,
 * while `validateWorld` still catches a truncated row in an imported one.
 */
export function asWorld(p: Omit<World, 'format' | 'width' | 'height'>
  & { width?: number; height?: number }): World {
  const terrain = [...p.terrain];
  return {
    ...p,
    format: WORLD_FORMAT,
    terrain,
    props: [...p.props],
    ...(p.npcs ? { npcs: [...p.npcs] } : {}),
    width: p.width ?? Math.max(0, ...terrain.map((r) => r.length)),
    height: p.height ?? terrain.length,
  };
}

/**
 * A new, empty square map.
 *
 * Square by default and 24 x 24 to start with, because that is the size the
 * village wants to be and a square map is the one shape that never has an
 * awkward direction to scroll. Nothing enforces squareness — `resizeWorld` will
 * make any rectangle — it is just what you get when you ask for a new one.
 */
export function emptyWorld(opts: {
  id: string;
  name: string;
  size?: number;
  tileSize?: number;
  tileset: string;
  actor: string;
  materials: Record<string, Material>;
  /** The legend character to fill it with. */
  fill: string;
  tileIndex?: Record<string, number>;
}): World {
  const size = opts.size ?? 24;
  return asWorld({
    id: opts.id,
    name: opts.name,
    tileset: opts.tileset,
    actor: opts.actor,
    tileSize: opts.tileSize ?? 64,
    terrain: Array.from({ length: size }, () => opts.fill.repeat(size)),
    materials: opts.materials,
    props: [],
    spawn: { x: size >> 1, y: size >> 1 },
    tileIndex: opts.tileIndex,
  });
}

/**
 * Grow or shrink a world, keeping what is already there in the top-left.
 *
 * New cells get `fill`. Props that fall outside the new bounds are dropped
 * rather than clamped: a house shoved back inside the edge would overlap
 * whatever is already there, and silently moving somebody's work is worse than
 * removing it where they can see it has gone.
 */
export function resizeWorld(w: World, width: number, height: number, fill: string): World {
  const terrain = Array.from({ length: height }, (_, y) => {
    const row = w.terrain[y] ?? '';
    return (row.length >= width ? row.slice(0, width) : row + fill.repeat(width - row.length));
  });
  return {
    ...w,
    width,
    height,
    terrain,
    props: w.props.filter((p) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height),
    ...(w.npcs
      ? { npcs: w.npcs.filter((n) => n.x >= 0 && n.y >= 0 && n.x < width && n.y < height) }
      : {}),
    spawn: {
      x: Math.min(w.spawn.x, width - 1),
      y: Math.min(w.spawn.y, height - 1),
    },
  };
}

/* ───────────────────────── reading one back ───────────────────────── */

/**
 * Everything wrong with a world, as sentences.
 *
 * Returns an empty array for a good one. This runs on import, where the file
 * may have been hand-edited or may be from a future version, and it runs in the
 * tests. It reports ALL the problems rather than throwing on the first, because
 * the person who has to fix them would rather see the list.
 *
 * It deliberately does not check that asset keys exist: the editor checks that
 * against the live manifest, where it can say which keys, and a world is still
 * a valid world if a pack has been unapproved since it was saved.
 */
export function validateWorld(w: unknown): string[] {
  const out: string[] = [];
  const bad = (m: string) => { out.push(m); };
  if (typeof w !== 'object' || w === null) return ['not an object'];
  const o = w as Partial<World>;

  if (o.format !== WORLD_FORMAT) {
    bad(`format is ${JSON.stringify(o.format)}, expected ${WORLD_FORMAT}`);
  }
  for (const k of ['id', 'name', 'tileset', 'actor'] as const) {
    if (typeof o[k] !== 'string' || !o[k]) bad(`${k} is missing or not a string`);
  }
  for (const k of ['tileSize', 'width', 'height'] as const) {
    if (typeof o[k] !== 'number' || !Number.isInteger(o[k]) || (o[k] as number) < 1) {
      bad(`${k} is not a positive whole number`);
    }
  }
  if (!Array.isArray(o.terrain)) {
    bad('terrain is not an array');
  } else {
    if (o.terrain.length !== o.height) {
      bad(`terrain has ${o.terrain.length} rows but height says ${o.height}`);
    }
    o.terrain.forEach((row, y) => {
      if (typeof row !== 'string') bad(`terrain row ${y} is not a string`);
      else if (row.length !== o.width) {
        bad(`terrain row ${y} is ${row.length} wide but width says ${o.width}`);
      }
    });
  }
  if (typeof o.materials !== 'object' || o.materials === null) {
    bad('materials is missing');
  } else if (Array.isArray(o.terrain)) {
    const known = new Set(Object.keys(o.materials));
    const unknown = new Set<string>();
    for (const row of o.terrain) {
      if (typeof row === 'string') {
        for (const ch of row) if (!known.has(ch)) unknown.add(ch);
      }
    }
    for (const ch of unknown) bad(`terrain uses "${ch}", which the legend does not define`);
  }
  if (!Array.isArray(o.props)) {
    bad('props is not an array');
  } else {
    o.props.forEach((p, i) => {
      if (typeof p?.key !== 'string') bad(`prop ${i} has no key`);
      if (!Number.isInteger(p?.x) || !Number.isInteger(p?.y)) {
        bad(`prop ${i} (${p?.key}) is not on a whole cell`);
      } else if (p.x < 0 || p.y < 0 || p.x >= (o.width ?? 0) || p.y >= (o.height ?? 0)) {
        bad(`prop ${i} (${p.key}) is at ${p.x},${p.y}, outside the map`);
      }
    });
  }
  if (o.npcs !== undefined) {
    if (!Array.isArray(o.npcs)) {
      bad('npcs is present but is not an array');
    } else {
      o.npcs.forEach((n, i) => {
        if (typeof n?.sprite !== 'string' || !n.sprite) bad(`person ${i} has no sprite`);
        if (!Number.isInteger(n?.x) || !Number.isInteger(n?.y)) {
          bad(`person ${i} (${n?.sprite}) is not on a whole cell`);
        } else if (n.x < 0 || n.y < 0 || n.x >= (o.width ?? 0) || n.y >= (o.height ?? 0)) {
          bad(`person ${i} (${n.sprite}) is at ${n.x},${n.y}, outside the map`);
        }
        if (n?.facing && !['down', 'left', 'right', 'up'].includes(n.facing)) {
          bad(`person ${i} faces "${n.facing}", which is not a direction`);
        }
      });
    }
  }

  const sp = o.spawn;
  if (!sp || !Number.isInteger(sp.x) || !Number.isInteger(sp.y)) {
    bad('spawn is missing or not on a whole cell');
  } else if (sp.x < 0 || sp.y < 0 || sp.x >= (o.width ?? 0) || sp.y >= (o.height ?? 0)) {
    bad(`spawn is at ${sp.x},${sp.y}, outside the map`);
  }
  return out;
}

/** Parse, validate, and say what is wrong rather than half-loading it. */
export function worldFromJson(text: string): { world: World } | { errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { errors: [`not valid JSON: ${(e as Error).message}`] };
  }
  const errors = validateWorld(data);
  if (errors.length) return { errors };
  return { world: data as World };
}

/** Pretty, and stable enough to read in a diff. */
export function worldToJson(w: World): string {
  return JSON.stringify(w, null, 2);
}

/** A deep copy. The format is plain JSON, so this is the whole of it. */
export function cloneWorld(w: World): World {
  return JSON.parse(JSON.stringify(w)) as World;
}
