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
 * Where artwork comes from
 * ------------------------
 * `source` records provenance, and it is not decoration — it decides who may write
 * the file and whether the game is allowed to load it at all.
 *
 *   'generated'   written by tools/*.mjs. `npm run assets` may rewrite it.
 *   'authored'    drawn by a person for this project. The generators MUST NOT
 *                 touch it, and `--force` does not override that.
 *   'third-party' made outside this project — bought, commissioned, or taken from
 *                 a free pack. It must belong to an entry in PACKS, that entry
 *                 must name a licence and point at the licence text in the repo,
 *                 and it must be marked `approved`. Until then the loader skips
 *                 it and `npm run assets:check` fails.
 *
 * tools/guard.mjs refuses to overwrite a PNG whose bytes differ from the hash in
 * assets.lock.json. That is a safety net for files nobody declared. `source` is the
 * declaration.
 *
 * Replacing a generated sheet with other art is therefore:
 *   1. draw or obtain it at the dimensions below,
 *   2. drop it in public/assets/ (third-party: public/assets/third-party/<pack>/),
 *   3. change `source`, and for third-party add the PACKS entry and licence file.
 * No engine change, no generator change.
 */

/**
 * A third-party asset pack.
 *
 * ART IS A LEGAL ARTEFACT, not just a file. This project ships to students on a
 * public URL, so every pixel in it has to have a licence that permits that, and the
 * licence has to be IN the repository rather than remembered. A pack that does not
 * record where it came from is a pack nobody can safely publish a year from now.
 *
 * `approved` is the instructor's decision and nobody else's. The agent does not set
 * it, does not buy anything, and does not import anything that is not already here
 * with a licence beside it. See AGENTS.md §2.
 */
export interface AssetPack {
  /** Short id, also the directory name under public/assets/third-party/. */
  id: string;
  title: string;
  author: string;
  /** Where it came from: a store page, a repository, a commission thread. */
  url?: string;
  /** The licence's own name — 'CC0-1.0', 'CC-BY 4.0', 'commercial, single seat'. */
  licence: string;
  /**
   * Path in THIS repository to the licence text, relative to the project root.
   * Required. A licence that lives only on a web page is a licence that will be
   * a dead link when somebody needs it.
   */
  licenceFile: string;
  /** Whether attribution must appear in the game, and the exact string if so. */
  attribution?: string;
  /** The pack's native tile size, in pixels. */
  tileSize: number;
  /**
   * Set by the instructor once the licence has been read and the art accepted.
   * Assets in an unapproved pack are not loaded and not published.
   */
  approved: boolean;
  notes?: string;
}

/**
 * Declared packs. Empty until the instructor supplies one.
 *
 * The harbour prototype's artwork is all 'generated' and belongs to no pack.
 */
export const PACKS: AssetPack[] = [];

export function packOf(id: string | undefined): AssetPack | null {
  if (!id) return null;
  return PACKS.find((p) => p.id === id) ?? null;
}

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
  source: 'generated' | 'authored' | 'third-party';
  /** Required when source is 'third-party': the id of its entry in PACKS. */
  pack?: string;
  /**
   * Pixels between frames, and around the outside of the grid.
   *
   * Third-party tilesets very often ship with a 1 px gutter to stop bilinear
   * filtering bleeding between tiles. Ours do not. Supporting it here is cheaper
   * than asking a supplier to re-export, and getting it wrong shows up as a
   * one-pixel seam of the neighbouring tile along every edge.
   */
  spacing?: number;
  margin?: number;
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
  /**
   * The file this prop's pixels live in.
   *
   * For generated props that is a file of its own. For a third-party pack it is
   * almost always ONE packed sheet shared by every prop in the pack, and `region`
   * says where in it this prop is. Slicing by region rather than demanding a file
   * per object is the difference between using a pack as supplied and asking the
   * supplier to cut it up.
   */
  file: string;
  /**
   * Top-left corner of this prop inside `file`, in pixels. Omit when the file
   * contains only this prop. Size comes from `size`.
   */
  region?: { x: number; y: number };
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
  source: 'generated' | 'authored' | 'third-party';
  /** Required when source is 'third-party'. */
  pack?: string;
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
    // Seven speakers, one row. This said 8 and nothing broke, because Phaser
    // infers the grid from the image — which is exactly why the manifest needs a
    // checker: a wrong number here is invisible until something reads it.
    columns: 7,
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

/**
 * May the game load this?
 *
 * Generated and authored art: always. Third-party art: only if it names a pack,
 * that pack exists, and the instructor has marked it approved. An unapproved pack
 * is skipped silently at load and loudly by `npm run assets:check` — the game must
 * still run with the art missing, because the alternative is that dropping an
 * unlicensed folder into public/ quietly ships it.
 */
export function isUsable(a: Asset): boolean {
  if (a.source !== 'third-party') return true;
  const p = packOf(a.pack);
  return !!p && p.approved;
}

/** Every distinct image file the loader has to fetch, deduplicated. */
export function assetFiles(): string[] {
  return [...new Set(ALL_ASSETS.filter(isUsable).map((a) => a.file))];
}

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
