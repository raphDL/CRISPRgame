/*
 * THE ASSET MANIFEST.
 *
 * Every piece of artwork the game loads is described here, and only here. This file
 * is DATA — it imports nothing from src/game/ and contains no logic — but unlike the
 * rest of src/content/ it is about pictures rather than about the village.
 *
 * Why it exists
 * -------------
 * Until now the engine knew the shape of its own art: BootScene hard-coded that tiles
 * are 16 px, that an actor sheet is six columns of 16 x 24, and that the only tileset
 * is `tiles.png`. That made the art impossible to replace. A sheet drawn in Aseprite
 * at 32 px, or bought, or commissioned, could not be dropped in without editing
 * TypeScript in three places.
 *
 * Now the engine asks this file. A new tileset at a different resolution, a prop that
 * is 96 x 128 rather than one tile, a character twice the height of the old one — all
 * of these are entries here and nothing else.
 *
 * Authored art always wins
 * ------------------------
 * `source` records where a file came from:
 *
 *   'generated'  written by tools/*.mjs, and `npm run assets` may rewrite it
 *   'authored'   drawn by a person, or made outside this repository and licensed
 *                for use here. The generators MUST NOT touch it.
 *
 * tools/guard.mjs already refuses to overwrite a PNG whose bytes differ from the hash
 * in assets.lock.json. `source: 'authored'` is the stronger statement: it is not
 * "this happens to have been edited", it is "this is not the generator's to write",
 * and the generator skips it even with --force.
 *
 * Replacing a generated sheet with authored art is therefore:
 *   1. draw it at the dimensions below,
 *   2. drop it in public/assets/,
 *   3. change `source` to 'authored'.
 * No engine change, no generator change.
 */

/** A grid of equally-sized frames: a tileset, or a character's walk sheet. */
export interface SheetAsset {
  kind: 'sheet';
  /** The Phaser texture key. Content refers to art by this name. */
  key: string;
  /** Path under public/, relative — never a leading slash, see AGENTS.md §2. */
  file: string;
  frame: { width: number; height: number };
  /** Columns in the sheet. Rows are inferred from the file's height. */
  columns: number;
  source: 'generated' | 'authored';
  /** Human note for whoever replaces it. */
  note?: string;
}

/**
 * A single picture bigger than one tile: a house, a boat, a tree.
 *
 * This is the type that makes the harbour look composed rather than tiled. A fishing
 * house drawn as one 96 x 128 image can have a roof whose overhang does not line up
 * with any tile edge, rafters that cross three tiles, and a silhouette that was
 * designed as a silhouette. The same house assembled from six 32 px tiles cannot.
 */
export interface PropAsset {
  kind: 'prop';
  key: string;
  file: string;
  /** The whole image, in pixels. */
  size: { width: number; height: number };
  /**
   * Where the image's origin sits, as a fraction of its own size.
   *
   * By convention props are anchored at the BOTTOM CENTRE of where they touch the
   * ground: { x: 0.5, y: 1 }. A prop whose base is not at the bottom of its image —
   * a hanging net, a sign — says so here.
   */
  origin: { x: number; y: number };
  /**
   * Which tiles the prop blocks, as offsets from the tile it is placed on.
   * [0, 0] is the placement tile itself. An empty list is a prop you walk through.
   */
  collision: Array<[number, number]>;
  /**
   * Rows below the placement tile where the prop actually STANDS.
   *
   * The renderer sorts by (row + depth), the same contract as a map cell's `anchor`.
   * A tree placed on the tile its trunk occupies has depth 0; a prop placed on its
   * top-left tile has a positive depth. Getting this wrong is invisible until
   * somebody walks past, which is the oldest trap in this project.
   */
  depth: number;
  /** Frames laid out left-to-right in one row, if the prop animates. */
  animation?: { frames: number; frameWidth: number; frameRate: number };
  /**
   * Draw in the ground layer rather than among the objects.
   *
   * For things you walk ON rather than past: a pier, a jetty, a bridge. They need
   * to be one picture for the same reason a house does — all the interest is at
   * the ends — but they must never sort in front of the player.
   */
  ground?: boolean;
  source: 'generated' | 'authored';
  note?: string;
}

export type Asset = SheetAsset | PropAsset;

/* ───────────────────────── the manifest ───────────────────────── */

export const ASSETS: Asset[] = [
  /* ── the original 16 px village. Unchanged, still the live art. ── */
  {
    kind: 'sheet',
    key: 'tiles',
    file: 'assets/tiles.png',
    frame: { width: 16, height: 16 },
    columns: 8,
    source: 'generated',
    note: 'The village tileset. Index order is a contract: append only.',
  },
  {
    kind: 'sheet',
    key: 'portraits',
    file: 'assets/portraits.png',
    frame: { width: 48, height: 48 },
    columns: 8,
    source: 'generated',
  },

  /* ── the 32 px harbour. The new visual target. ──
   *
   * A separate tileset rather than a replacement, so the village keeps working while
   * the new direction is judged. The logical grid is unchanged — a tile is still a
   * tile, the map is still square, movement is still one cell at a time — only the
   * number of pixels in a cell has doubled.
   */
  {
    kind: 'sheet',
    key: 'harbour',
    file: 'assets/harbour.png',
    frame: { width: 32, height: 32 },
    columns: 8,
    source: 'generated',
    note: '32 px terrain: water, sand, grass, cobble, dock, and the edge fringes.',
  },
  {
    kind: 'sheet',
    key: 'actor-harbour',
    file: 'assets/actor-harbour.png',
    frame: { width: 32, height: 48 },
    columns: 6,
    source: 'generated',
    note: 'The investigator at harbour scale. 4 rows down/left/right/up, 4 walk + 2 idle.',
  },
];

/* ── props: multi-tile pictures, placed by hand ── */

export const PROPS: PropAsset[] = [
  {
    kind: 'prop',
    key: 'fishhouse',
    file: 'assets/prop-fishhouse.png',
    size: { width: 96, height: 128 },
    origin: { x: 0.5, y: 1 },
    // Three tiles wide at the base, one deep. You walk in front of it, not through.
    collision: [[-1, 0], [0, 0], [1, 0]],
    depth: 0,
    source: 'generated',
  },
  {
    kind: 'prop',
    key: 'pier',
    file: 'assets/prop-pier.png',
    size: { width: 96, height: 256 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'generated',
    note: 'Walked on, not past. The water beneath it is marked passable in the map.',
  },
  {
    kind: 'prop',
    key: 'boat-smack',
    file: 'assets/prop-boat-smack.png',
    size: { width: 128, height: 96 },
    origin: { x: 0.5, y: 1 },
    collision: [[-2, 0], [-1, 0], [0, 0], [1, 0]],
    depth: 0,
    source: 'generated',
    note: 'The larger boat: a decked smack with a mast and furled sail.',
  },
  {
    kind: 'prop',
    key: 'boat-dinghy',
    file: 'assets/prop-boat-dinghy.png',
    size: { width: 96, height: 64 },
    origin: { x: 0.5, y: 1 },
    collision: [[-1, 0], [0, 0], [1, 0]],
    depth: 0,
    source: 'generated',
    note: 'The small one: an open clinker rowing boat.',
  },
  {
    kind: 'prop',
    key: 'netrack',
    file: 'assets/prop-netrack.png',
    size: { width: 96, height: 80 },
    origin: { x: 0.5, y: 1 },
    collision: [[-1, 0], [0, 0], [1, 0]],
    depth: 0,
    source: 'generated',
    note: 'Nets hung to dry on a frame. The fishing village in one object.',
  },
  {
    kind: 'prop',
    key: 'tree-alder',
    file: 'assets/prop-tree-alder.png',
    size: { width: 96, height: 128 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    source: 'generated',
    note: 'Canopy overhangs by a tile each side and is walked under, not through.',
  },
  {
    kind: 'prop',
    key: 'bush',
    file: 'assets/prop-bush.png',
    size: { width: 64, height: 48 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    animation: { frames: 3, frameWidth: 64, frameRate: 0 },
    source: 'generated',
    note: 'Three variants in one strip. Frame chosen by position, never at random.',
  },
  {
    kind: 'prop',
    key: 'rocks',
    file: 'assets/prop-rocks.png',
    size: { width: 64, height: 40 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    animation: { frames: 2, frameWidth: 64, frameRate: 0 },
    source: 'generated',
  },
  {
    kind: 'prop',
    key: 'smalls',
    file: 'assets/prop-smalls.png',
    size: { width: 32, height: 40 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    animation: { frames: 8, frameWidth: 32, frameRate: 0 },
    source: 'generated',
    note: 'Strip: crate, fish crate, barrel, barrel pair, buoy, rope coil, bollard, lamp.',
  },
];

/** Everything, for the loader. */
export const ALL_ASSETS: Asset[] = [...ASSETS, ...PROPS];

/** Look one up by key. Throws rather than rendering nothing. */
export function asset(key: string): Asset {
  const a = ALL_ASSETS.find((x) => x.key === key);
  if (!a) throw new Error(`no asset "${key}" in the manifest`);
  return a;
}

export function prop(key: string): PropAsset {
  const a = asset(key);
  if (a.kind !== 'prop') throw new Error(`asset "${key}" is not a prop`);
  return a;
}
