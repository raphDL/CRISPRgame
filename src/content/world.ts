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

/** Which way somebody is turned. One list, used by people and by arrivals. */
export type Facing = 'down' | 'left' | 'right' | 'up';
export const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up'];

/**
 * Where a connection goes.
 *
 * ONE shape for every kind of going-somewhere. A door into a cottage, a stair,
 * and a portal that moves the investigator three hundred years are the same
 * operation — leave this world at this cell, arrive in that world at that cell
 * — and they differ only in what it looks like while it happens. Giving the
 * portal its own mechanism would mean two sets of bugs about arrival positions.
 */
export interface Destination {
  /** The `id` of another world. Resolved at travel time, not at save time. */
  place: string;
  /** The CELL to arrive on. */
  x: number;
  y: number;
  /** Which way to face on arrival. Defaults to whatever you were facing. */
  facing?: Facing;
}

/**
 * The kinds of thing a placed object can do when you press E at it.
 *
 * This is a CLOSED list, and that is the point. Every kind is wired to a piece
 * of the game that already exists and is already approved: `talk` to a villager
 * in npcs.ts, `sample` and `readout` to the portable laboratory,
 * `archive` to one of the external links the investigation already names,
 * `examine` to an approved note. The editor chooses among them and supplies an
 * IDENTIFIER. It never supplies text.
 *
 * Adding a tenth kind is a code change here and in WorldScene, reviewed like
 * any other. That is deliberate: an editor that could invent a new kind of
 * interaction could invent a new way to tell a student the answer.
 */
export type InteractionKind =
  | 'none'
  | 'examine'
  | 'talk'
  | 'enter'
  | 'sample'
  | 'document'
  | 'readout'
  | 'archive'
  | 'travel';

export const INTERACTION_KINDS: readonly InteractionKind[] = [
  'none', 'examine', 'talk', 'enter', 'sample', 'document', 'readout',
  'archive', 'travel',
];

/**
 * What a placed object does.
 *
 * WHAT THIS DELIBERATELY DOES NOT CARRY: any prose at all.
 *
 * Every field below is an id into content that exists elsewhere and was
 * approved there — `note` into NOTES in notes.ts, `npc` into NPCS in npcs.ts,
 * `sample` into the investigation's samples, `archive` into its list of
 * external tools. There is no `text`, no `message`, no `says`, and there will
 * not be. See AGENTS.md §4: a villager — or a signpost — that says the wrong
 * helpful thing destroys a case as thoroughly as printing the answer key, and
 * atmosphere is the channel nobody audits.
 *
 * `label` is the single exception and it is constrained: it is the verb on the
 * prompt ("Read", "Enter", "Step through"), it is capped in length, and it is
 * never shown as content. A verb cannot carry a finding.
 */
export interface Interaction {
  kind: InteractionKind;
  /** For `enter` and `travel`. */
  to?: Destination;
  /**
   * How the change of place looks. `fade` is the plain one every door uses;
   * `flash` and `dissolve` are for a portal, so three hundred years do not
   * pass the same way as a doorway. Purely cosmetic.
   */
  effect?: 'fade' | 'flash' | 'dissolve';
  /** For `examine`: an id in NOTES (src/content/notes.ts). */
  note?: string;
  /** For `talk`: a villager id in NPCS (src/content/npcs.ts). */
  npc?: string;
  /** For `sample` and `readout`: a sample id in the investigation. */
  sample?: string;
  /** For `document`: a document id the interface knows — `brief`, `notebook`. */
  document?: string;
  /** For `archive`: the `name` of one of the investigation's external tools. */
  archive?: string;
  /** The verb on the prompt. At most 24 characters; see above. */
  label?: string;
}

/** The cap on `Interaction.label`, enforced by validateWorld. */
export const LABEL_MAX = 24;

/**
 * The verb used when an interaction has no `label` of its own.
 *
 * Here rather than in the game so that the editor can show the author the same
 * words the player will read, without the editor importing a scene. They are
 * verbs for the same reason `label` is capped: see Interaction above.
 */
export const KIND_VERBS: Record<InteractionKind, string> = {
  none: '',
  examine: 'Take a look',
  talk: 'Speak to them',
  enter: 'Go in',
  sample: 'Collect the sample',
  document: 'Read it',
  readout: 'Read the instrument',
  archive: 'Look it up',
  travel: 'Step through',
};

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
  /**
   * Draw this one instance at this fraction of the size the manifest gives it.
   *
   * MULTIPLIES the manifest's `scale`; it does not replace it. The manifest
   * knows the artwork — that a particular crate was drawn half again too big —
   * and that correction should survive somebody making one crate smaller than
   * the rest. Scaling DOWN only, for the reason on PropAsset.scale.
   *
   * The collision footprint follows the drawn width. A barrel shrunk to a
   * quarter must not go on blocking a whole cell: a thing that blocks ground it
   * does not cover is the most annoying bug a map can have, and it is invisible
   * until somebody walks into nothing.
   */
  scale?: number;
  /**
   * Nudge the rendering order, in rows.
   *
   * Depth is (row + the asset's anchor), so two things standing on the same row
   * sort by declaration order, which is arbitrary. +0.1 puts this one in front
   * of its neighbour without moving it. Small numbers: a whole 1 here is a prop
   * pretending to be on the next row, and `y` is the honest way to say that.
   */
  depth?: number;
  /** What pressing E at it does. Absent is the same as `{ kind: 'none' }`. */
  interact?: Interaction;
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
  facing?: Facing;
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
/**
 * What is wrong with one interaction, as sentences.
 *
 * Each kind is checked for the ONE field it cannot work without. A `travel`
 * with no destination is a portal to nowhere, which in the game is a prompt
 * that does nothing and in the editor is work somebody thinks they have done.
 *
 * It deliberately does NOT check that `note`, `npc`, `sample` or `archive` name
 * something that exists: those live in other content files which this one must
 * not import — world.ts is read by the editor, by the game and by Node in the
 * tests, and dragging the investigation in behind it would make the format
 * depend on the case. The editor checks them against the live lists, where it
 * can say which id, and the game falls back quietly. Same reasoning as asset
 * keys, which this function has never checked either.
 */
function interactionProblems(it: unknown, w: Partial<World>): string[] {
  if (it === undefined) return [];
  if (typeof it !== 'object' || it === null) return ['interact is not an object'];
  const i = it as Partial<Interaction>;
  const out: string[] = [];
  if (!i.kind || !INTERACTION_KINDS.includes(i.kind)) {
    return [`interaction kind ${JSON.stringify(i.kind)} is not one of `
      + INTERACTION_KINDS.join(', ')];
  }
  const needs: Partial<Record<InteractionKind, keyof Interaction>> = {
    examine: 'note', talk: 'npc', sample: 'sample', document: 'document',
    readout: 'sample', archive: 'archive',
  };
  const need = needs[i.kind];
  if (need && !i[need]) out.push(`a "${i.kind}" interaction needs a ${need}`);

  if (i.kind === 'enter' || i.kind === 'travel') {
    const to = i.to;
    if (!to || typeof to.place !== 'string' || !to.place) {
      out.push(`a "${i.kind}" interaction needs a destination place`);
    } else if (!Number.isInteger(to.x) || !Number.isInteger(to.y)) {
      out.push(`the destination in ${to.place} is not a whole cell`);
    } else if (to.x < 0 || to.y < 0) {
      out.push(`the destination in ${to.place} is at ${to.x},${to.y}`);
    } else if (to.place === w.id && (to.x >= (w.width ?? 0) || to.y >= (w.height ?? 0))) {
      // Only checkable when it points back into THIS world; another world's
      // size is not knowable from here. validateProject does the rest.
      out.push(`the destination ${to.x},${to.y} is outside ${to.place}`);
    }
    if (to?.facing && !FACINGS.includes(to.facing)) {
      out.push(`arrival facing "${to.facing}" is not a direction`);
    }
  }
  if (i.effect && !['fade', 'flash', 'dissolve'].includes(i.effect)) {
    out.push(`effect "${i.effect}" is not fade, flash or dissolve`);
  }
  if (i.label !== undefined) {
    if (typeof i.label !== 'string') out.push('label is not a string');
    else if (i.label.length > LABEL_MAX) {
      out.push(`label is ${i.label.length} characters; at most ${LABEL_MAX}. `
        + 'It is a verb on a prompt, not a place to write something');
    }
  }
  return out;
}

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
  if (Array.isArray(o.props)) {
    o.props.forEach((p, i) => {
      for (const [k, v] of [['scale', p?.scale], ['depth', p?.depth]] as const) {
        if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v))) {
          bad(`prop ${i} (${p?.key}) has a ${k} that is not a number`);
        }
      }
      // Scaling up would have to invent pixels; see PropAsset.scale.
      if (p?.scale !== undefined && (p.scale <= 0 || p.scale > 1)) {
        bad(`prop ${i} (${p.key}) is scaled ${p.scale}; must be above 0 and at most 1`);
      }
      for (const m of interactionProblems(p?.interact, o)) bad(`prop ${i} (${p?.key}): ${m}`);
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
