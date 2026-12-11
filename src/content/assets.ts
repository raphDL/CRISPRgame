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

import { INTERIOR_PROPS } from './assets-interior.ts';
import { LAB_PROPS } from './assets-lab.ts';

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
 * Declared packs.
 *
 * The harbour prototype's artwork is all 'generated' and belongs to no pack.
 */
export const PACKS: AssetPack[] = [
  {
    id: 'danish-harbour',
    title: '1890s Danish Harbour',
    author: 'Raphael Ferreira',
    licence: 'held by the author; supplied to this project',
    licenceFile: 'public/assets/third-party/danish-harbour/LICENCE.txt',
    // 64, not 32: the art has no pixel grid, so it is placed at roughly 1:1 and
    // never resampled. Objects measure 1-8 tiles across at this size.
    tileSize: 64,
    approved: true,
    notes: 'Cut out of docs/references/1890s Danish Harbor Pixel Asset Sheet.png '
      + 'by tools/slice-pack.mjs. Edit the sheet, not the slices.',
  },
  {
    id: 'old-world-interior',
    title: 'Cozy Old-World Interior',
    author: 'Raphael Ferreira',
    licence: 'held by the author; supplied to this project',
    licenceFile: 'public/assets/third-party/old-world-interior/LICENCE.txt',
    tileSize: 64,
    approved: true,
    notes: 'Cut out of docs/references/Cozy Old-World Interior Asset Sheet.png '
      + 'by tools/slice-objects.mjs. Edit the sheet, not the slices. Furniture '
      + 'is drawn at 0.6 — see tools/make-prop-manifest.mjs for why.',
  },
  {
    id: 'field-laboratory',
    title: 'Field Laboratory',
    author: 'Raphael Ferreira',
    licence: 'held by the author; supplied to this project',
    licenceFile: 'public/assets/third-party/field-laboratory/LICENCE.txt',
    tileSize: 64,
    approved: true,
    notes: 'Cut out of docs/references/Futuristic Pixel Lab Asset Atlas.png by '
      + 'tools/slice-objects.mjs. SCENERY ONLY: a picture of a sequencer is a '
      + 'picture. Readouts are DOM text (AGENTS.md §3) and nothing in the game '
      + 'interprets them (§2).',
  },
  {
    id: 'imperial-russia',
    title: 'Imperial Russia',
    author: 'Raphael Ferreira',
    licence: 'held by the author; supplied to this project',
    licenceFile: 'public/assets/third-party/imperial-russia/LICENCE.txt',
    tileSize: 64,
    approved: true,
    notes: 'Characters cut out of the three Imperial Russian character sheets in '
      + 'docs/references by tools/slice-imperial.mjs, which RESAMPLES (downscale '
      + 'only) to bring them to the cast\u2019s height — read its header. The four '
      + 'building and prop sheets supplied with them are not cut yet.',
  },
];

/**
 * The cells a placed prop actually blocks.
 *
 * The manifest's `collision` is the footprint of the artwork AT ITS MANIFEST
 * SIZE. A world may draw one instance smaller (`WorldProp.scale`), and then the
 * manifest footprint is a lie: a barrel shrunk to a quarter would go on
 * blocking the whole cell beside it, and a thing that blocks ground it does not
 * cover is the most annoying bug a map can have — invisible until somebody
 * walks into nothing.
 *
 * So the footprint shrinks with the picture: keep the cells nearest the origin
 * and drop the outermost, rounding to at least one. The SHAPE is the
 * manifest's, which is the part that needed a human; only how much of it
 * survives is derived.
 *
 * At scale 1 — which is almost every prop — this returns exactly the manifest's
 * footprint translated onto the cell, so nothing existing moves.
 *
 * The parameter is structural rather than `WorldProp` on purpose: this file is
 * the manifest and must not come to depend on the world format.
 */
export function footprintOf(
  a: PropAsset,
  at: { x: number; y: number; scale?: number },
): Array<[number, number]> {
  const cells = a.collision;
  const k = at.scale ?? 1;
  const keep = k >= 1 ? cells.length : Math.max(1, Math.round(cells.length * k));
  const chosen = keep >= cells.length
    ? cells
    : [...cells].sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1])).slice(0, keep);
  return chosen.map(([dx, dy]) => [at.x + dx, at.y + dy] as [number, number]);
}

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
  /**
   * Draw it at this fraction of its real size. Default 1.
   *
   * This exists for ONE reason and should not be used for any other: artwork
   * from outside this project may not agree with itself about scale. The Danish
   * harbour sheet draws its buildings and its people in proportion — a house is
   * three and a half times a person, which is right — and then draws a fish
   * crate taller than the person who has to lift it. That is not a style, it is
   * the sheet being inconsistent, and the alternative to correcting it here is
   * repainting somebody else's artwork.
   *
   * Scaling DOWN only. An upscale would have to invent pixels; a downscale of a
   * continuous-tone sprite just loses some, and these sprites have plenty.
   */
  scale?: number;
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
  {
    kind: 'sheet',
    key: 'quay-tiles',
    file: 'assets/third-party/danish-harbour/quay-tiles.png',
    frame: { width: 64, height: 64 },
    columns: 8,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'Frame order is a contract — see TILES in tools/slice-terrain.mjs. '
      + '0 grass, 1 grass-flowers, 2 dirt, 3 dirt-stones, 4 sand, 5 sand-shell, '
      + '6 cobble, 7 cobble-moss, 8 planks, 9 water-a, 10 water-b, 11 water-crest.',
  },
  {
    kind: 'sheet',
    key: 'coast-tiles',
    file: 'assets/third-party/danish-harbour/coast-tiles.png',
    frame: { width: 64, height: 64 },
    columns: 8,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'The coastal sheet, cut by tools/slice-coast.mjs. Frame order is a '
      + 'contract. 0 grass, 1 grass-tall, 2 grass-flowers, 3 dirt, '
      + '4 dirt-stones, 5 sand-pale, 6 sand, 7 cobble, 8 stone-wall, '
      + '9 water-shallow, 10 water-deep, then 20 fringe frames each for grass, '
      + 'dirt, sand, cobble and stone-wall — run the tool to print the numbers.',
  },
  {
    kind: 'sheet',
    key: 'actor-quay',
    file: 'assets/third-party/danish-harbour/quay-actor.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'white coif, brown dress, cream apron. 4 rows down/left/right/up; '
      + 'column 0 standing, 1-6 the walk cycle.',
  },

  /*
   * The other eight people on the same sheet, cut by the same tool at the same
   * size. Named for what they are WEARING: the artwork does not say who these
   * people are, and "midwife" baked into a filename is a casting decision the
   * artist did not make. Who somebody IS lives in src/content/npcs.ts and is
   * attached to a placement by id — see WorldNpc in world.ts.
   *
   * They need no code anywhere. BootScene builds animations for every
   * `actor-*` sheet in this list, and the editor's People palette is built from
   * the same list, so adding a ninth would be an entry here and nothing else.
   */
  {
    kind: 'sheet',
    key: 'actor-folk-skipper',
    file: 'assets/third-party/danish-harbour/actor-folk-skipper.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'navy cap, white beard, pea jacket.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-lad',
    file: 'assets/third-party/danish-harbour/actor-folk-lad.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'brown flat cap, beard, waistcoat.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-goodwife',
    file: 'assets/third-party/danish-harbour/actor-folk-goodwife.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'blonde hair, red shawl, cream apron.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-boy',
    file: 'assets/third-party/danish-harbour/actor-folk-boy.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'child, grey flat cap, braces.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-braids',
    file: 'assets/third-party/danish-harbour/actor-folk-braids.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'blonde braids, blue dress, cream apron. Only on the second '
      + 'character sheet; she is not the girl in the straw hat.',
  },

  /*
   * The three still cut from the FIRST character sheet, at six columns: four
   * walk frames made by ping-ponging three drawn poses, then two idle. The
   * second sheet does not draw them, so they keep the stiffer walk until it
   * does. `actorFrames` in src/game/systems/motion.ts reads the difference off
   * `columns`, so the two kinds mix freely on one map.
   */
  {
    kind: 'sheet',
    key: 'actor-folk-strawhat',
    file: 'assets/third-party/danish-harbour/actor-folk-strawhat.png',
    frame: { width: 64, height: 96 },
    columns: 6,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'straw hat, blue dress, white apron.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-elder',
    file: 'assets/third-party/danish-harbour/actor-folk-elder.png',
    frame: { width: 64, height: 96 },
    columns: 6,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'bald, white beard, brown suit.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-maid',
    file: 'assets/third-party/danish-harbour/actor-folk-maid.png',
    frame: { width: 64, height: 96 },
    columns: 6,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'white coif, dark dress, white apron.',
  },
  {
    kind: 'sheet',
    key: 'actor-folk-coat',
    file: 'assets/third-party/danish-harbour/actor-folk-coat.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'danish-harbour',
    note: 'glasses, hair up, white laboratory coat.',
  },
  /*
   * The Imperial Russia cast, cut by tools/slice-imperial.mjs. Same cell, same
   * row order, named for what they wear for the same reason as the folk above.
   * The officials walk in six poses like the Danish cast; the family and the
   * villagers are drawn in four, with a fifth column to stand on. The villagers are SHORT: the only copy of
   * their sheet draws them a quarter smaller than the cast and they are not
   * enlarged — a full-size sheet replaces them with no other change.
   */
  {
    kind: 'sheet',
    key: 'actor-imp-general',
    file: 'assets/third-party/imperial-russia/actor-imp-general.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'green uniform, peaked cap, gold epaulettes.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-guard',
    file: 'assets/third-party/imperial-russia/actor-imp-guard.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'white cap, navy tunic, crossed white belts.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-cossack',
    file: 'assets/third-party/imperial-russia/actor-imp-cossack.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'tall fur hat, long dark coat.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-officer',
    file: 'assets/third-party/imperial-russia/actor-imp-officer.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'red tunic, dark peaked cap.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-scholar',
    file: 'assets/third-party/imperial-russia/actor-imp-scholar.png',
    frame: { width: 64, height: 96 },
    columns: 7,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'grey hair, glasses, brown frock coat.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-epaulettes',
    file: 'assets/third-party/imperial-russia/actor-imp-epaulettes.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'bearded man, navy uniform, gold epaulettes.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-tiara',
    file: 'assets/third-party/imperial-russia/actor-imp-tiara.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'tiara, cream gown, lilac sash.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-girl-bow',
    file: 'assets/third-party/imperial-russia/actor-imp-girl-bow.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'girl, large white bow, blue sash.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-girl-lilac',
    file: 'assets/third-party/imperial-russia/actor-imp-girl-lilac.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'girl, white headband, lilac sash.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-girl-pink',
    file: 'assets/third-party/imperial-russia/actor-imp-girl-pink.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'girl, pink bow and sash.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-girl-bows',
    file: 'assets/third-party/imperial-russia/actor-imp-girl-bows.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'girl, two white bows, pale blue sash.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-sailor-boy',
    file: 'assets/third-party/imperial-russia/actor-imp-sailor-boy.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'boy, sailor collar, navy shorts.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-satchel',
    file: 'assets/third-party/imperial-russia/actor-imp-satchel.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'beard, glasses, cream coat, satchel. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-peasant',
    file: 'assets/third-party/imperial-russia/actor-imp-peasant.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'flat cap, beard, belted smock. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-headscarf',
    file: 'assets/third-party/imperial-russia/actor-imp-headscarf.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'pink headscarf, cream apron. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-maid',
    file: 'assets/third-party/imperial-russia/actor-imp-maid.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'white cap, dark dress, white apron. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-merchant',
    file: 'assets/third-party/imperial-russia/actor-imp-merchant.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'fur hat, beard, long red coat. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-soldier',
    file: 'assets/third-party/imperial-russia/actor-imp-soldier.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'green tunic, red-banded cap, white belts. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
  },
  {
    kind: 'sheet',
    key: 'actor-imp-shawl',
    file: 'assets/third-party/imperial-russia/actor-imp-shawl.png',
    frame: { width: 64, height: 96 },
    columns: 5,
    source: 'third-party',
    pack: 'imperial-russia',
    note: 'grey hair, brown fringed shawl. Drawn ~25% shorter '
      + 'than the cast; awaiting a full-size sheet.',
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

/* ── the Danish harbour pack, sliced out of the instructor's sheet ──
 *
 * One file per object, rather than regions of the sheet, because the objects on
 * it are laid out by eye: there is no grid to index into, and the rectangles
 * were measured by hand. Slicing once at build time keeps those measurements in
 * tools/slice-pack.mjs, where they can be re-run, instead of scattered through
 * the manifest as magic numbers.
 *
 * Sizes are the sprites' real sizes. On the 64 px quay grid that makes a house
 * six or seven tiles wide and a barrel one, which is the scale the art was drawn
 * at — so it is drawn at 1:1 and never resampled.
 *
 * `collision` is the footprint at the base, not the silhouette: you walk behind
 * a house's roof and in front of its wall. Docks are `ground`, so you walk on
 * them. Boats carry no footprint at all — they sit on water, which already
 * blocks.
 */
export const QUAY_PROPS: PropAsset[] = [
  {
    kind: 'prop',
    key: 'q-barrel-large',
    file: 'assets/third-party/danish-harbour/barrel-large.png',
    size: { width: 87, height: 109 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-barrel-medium',
    file: 'assets/third-party/danish-harbour/barrel-medium.png',
    size: { width: 72, height: 92 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-barrel-small',
    file: 'assets/third-party/danish-harbour/barrel-small.png',
    size: { width: 58, height: 75 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-basket',
    file: 'assets/third-party/danish-harbour/basket.png',
    size: { width: 72, height: 87 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-boat-fishing',
    file: 'assets/third-party/danish-harbour/boat-fishing.png',
    size: { width: 271, height: 147 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-boat-row-green',
    file: 'assets/third-party/danish-harbour/boat-row-green.png',
    size: { width: 247, height: 88 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-boat-row-oars',
    file: 'assets/third-party/danish-harbour/boat-row-oars.png',
    size: { width: 241, height: 89 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-boat-sail',
    file: 'assets/third-party/danish-harbour/boat-sail.png',
    size: { width: 261, height: 155 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-bollard-pair',
    file: 'assets/third-party/danish-harbour/bollard-pair.png',
    size: { width: 112, height: 70 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-bollard-roped',
    file: 'assets/third-party/danish-harbour/bollard-roped.png',
    size: { width: 42, height: 66 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-bollard',
    file: 'assets/third-party/danish-harbour/bollard.png',
    size: { width: 37, height: 64 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-bush-flowering',
    file: 'assets/third-party/danish-harbour/bush-flowering.png',
    size: { width: 87, height: 80 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-bush',
    file: 'assets/third-party/danish-harbour/bush.png',
    size: { width: 78, height: 62 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-crate-closed',
    file: 'assets/third-party/danish-harbour/crate-closed.png',
    size: { width: 97, height: 87 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-crate-fish-grey',
    file: 'assets/third-party/danish-harbour/crate-fish-grey.png',
    size: { width: 115, height: 84 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-crate-fish-red',
    file: 'assets/third-party/danish-harbour/crate-fish-red.png',
    size: { width: 118, height: 84 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-crate-fish-silver',
    file: 'assets/third-party/danish-harbour/crate-fish-silver.png',
    size: { width: 117, height: 84 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-crate-open',
    file: 'assets/third-party/danish-harbour/crate-open.png',
    size: { width: 111, height: 84 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-corner',
    file: 'assets/third-party/danish-harbour/dock-corner.png',
    size: { width: 153, height: 146 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-cross',
    file: 'assets/third-party/danish-harbour/dock-cross.png',
    size: { width: 164, height: 162 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-curve',
    file: 'assets/third-party/danish-harbour/dock-curve.png',
    size: { width: 133, height: 104 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-end',
    file: 'assets/third-party/danish-harbour/dock-end.png',
    size: { width: 95, height: 87 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-ramp',
    file: 'assets/third-party/danish-harbour/dock-ramp.png',
    size: { width: 125, height: 144 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-run-h',
    file: 'assets/third-party/danish-harbour/dock-run-h.png',
    size: { width: 238, height: 96 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-run-v',
    file: 'assets/third-party/danish-harbour/dock-run-v.png',
    size: { width: 80, height: 168 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-steps',
    file: 'assets/third-party/danish-harbour/dock-steps.png',
    size: { width: 128, height: 111 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-dock-tee',
    file: 'assets/third-party/danish-harbour/dock-tee.png',
    size: { width: 171, height: 140 },
    origin: { x: 0.5, y: 1 },
    collision: [],
    depth: 0,
    ground: true,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-house-gabled',
    file: 'assets/third-party/danish-harbour/house-gabled.png',
    size: { width: 497, height: 263 },
    origin: { x: 0.5, y: 1 },
    collision: [[-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-house-tiled',
    file: 'assets/third-party/danish-harbour/house-tiled.png',
    size: { width: 465, height: 295 },
    origin: { x: 0.5, y: 1 },
    collision: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-house-timbered',
    file: 'assets/third-party/danish-harbour/house-timbered.png',
    size: { width: 394, height: 293 },
    origin: { x: 0.5, y: 1 },
    collision: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-lamp-bracket',
    file: 'assets/third-party/danish-harbour/lamp-bracket.png',
    size: { width: 59, height: 86 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-lamp-brass',
    file: 'assets/third-party/danish-harbour/lamp-brass.png',
    size: { width: 49, height: 78 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-lamp-iron',
    file: 'assets/third-party/danish-harbour/lamp-iron.png',
    size: { width: 47, height: 85 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-lamp-small',
    file: 'assets/third-party/danish-harbour/lamp-small.png',
    size: { width: 47, height: 75 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-net-floats',
    file: 'assets/third-party/danish-harbour/net-floats.png',
    size: { width: 179, height: 103 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-net-hung',
    file: 'assets/third-party/danish-harbour/net-hung.png',
    size: { width: 162, height: 109 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-pot-tall',
    file: 'assets/third-party/danish-harbour/pot-tall.png',
    size: { width: 95, height: 91 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-pot-wide',
    file: 'assets/third-party/danish-harbour/pot-wide.png',
    size: { width: 74, height: 65 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rack-fillets',
    file: 'assets/third-party/danish-harbour/rack-fillets.png',
    size: { width: 181, height: 105 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rack-fish',
    file: 'assets/third-party/danish-harbour/rack-fish.png',
    size: { width: 162, height: 112 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rocks',
    file: 'assets/third-party/danish-harbour/rocks.png',
    size: { width: 54, height: 68 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rope-coil',
    file: 'assets/third-party/danish-harbour/rope-coil.png',
    size: { width: 104, height: 74 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rope-loops',
    file: 'assets/third-party/danish-harbour/rope-loops.png',
    size: { width: 73, height: 51 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-rope-ring',
    file: 'assets/third-party/danish-harbour/rope-ring.png',
    size: { width: 70, height: 45 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-sign-board',
    file: 'assets/third-party/danish-harbour/sign-board.png',
    size: { width: 76, height: 85 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-signpost',
    file: 'assets/third-party/danish-harbour/signpost.png',
    size: { width: 105, height: 114 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    scale: 0.45,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-stall-blue',
    file: 'assets/third-party/danish-harbour/stall-blue.png',
    size: { width: 188, height: 145 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-stall-red',
    file: 'assets/third-party/danish-harbour/stall-red.png',
    size: { width: 169, height: 142 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0], [1, 0]],
    depth: 0,
    scale: 0.62,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-tree-birch',
    file: 'assets/third-party/danish-harbour/tree-birch.png',
    size: { width: 108, height: 166 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-tree-blossom',
    file: 'assets/third-party/danish-harbour/tree-blossom.png',
    size: { width: 130, height: 156 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },
  {
    kind: 'prop',
    key: 'q-tree-oak',
    file: 'assets/third-party/danish-harbour/tree-oak.png',
    size: { width: 131, height: 152 },
    origin: { x: 0.5, y: 1 },
    collision: [[0, 0]],
    depth: 0,
    source: 'third-party',
    pack: 'danish-harbour',
  },

];

/** Everything, for the loader. */
export const ALL_ASSETS: Asset[] = [
  ...ASSETS, ...PROPS, ...QUAY_PROPS, ...INTERIOR_PROPS, ...LAB_PROPS,
];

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
