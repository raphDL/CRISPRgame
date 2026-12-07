/*
 * THE QUAY — planned, not yet built.
 *
 * This file is the specification for the harbour scene that will replace the
 * procedural prototype once third-party artwork is supplied. It contains NO
 * artwork and loads nothing. It exists so that:
 *
 *   1. there is an exact shopping list to check a candidate pack against, before
 *      anybody pays for one — `npm run assets:check` prints what is still missing;
 *   2. the composition is decided in advance, in writing, rather than discovered
 *      while dragging sprites about;
 *   3. when the art lands, building the scene is filling in coordinates, not
 *      designing.
 *
 * The prototype at `?place=harbour` stays exactly as it is, for comparison. See
 * STYLE_GUIDE §12 for why its art direction was rejected.
 */

/* ───────────────────── what the pack has to contain ───────────────────── */

export interface Requirement {
  /** The manifest key this will become. */
  key: string;
  what: string;
  /** Roughly how big, in 32 px tiles, so a candidate pack can be measured. */
  tiles: string;
  /** How many distinct variants the scene wants. */
  variants: number;
}

/**
 * The minimum set. A pack that cannot cover this list cannot build the scene
 * below, however good it looks on its store page.
 *
 * Sizes are in TILES at 32 px. They are what the composition needs, not what the
 * pack must match exactly — a building that is 4 x 5 instead of 3 x 4 is fine and
 * the composition absorbs it. A pack with no boats is not fine.
 */
export const REQUIRED: Requirement[] = [
  /* terrain — the part that must be a coherent set, not loose sprites */
  { key: 'quay-terrain', what: 'tileset: water, sand, grass, cobble, and the transition pieces between them', tiles: '32x32 grid', variants: 1 },

  /* the water's edge */
  { key: 'quay-dock-straight', what: 'wooden dock decking, straight run', tiles: '1x1 or 2x2', variants: 2 },
  { key: 'quay-dock-corner', what: 'dock corner and T-junction, so docks can interconnect', tiles: '1x1', variants: 2 },
  { key: 'quay-dock-end', what: 'dock end with piles and plank ends', tiles: '1x1', variants: 1 },
  { key: 'quay-rowboat', what: 'wooden rowing boat, moored, seen from the same angle as everything else', tiles: '2x1', variants: 2 },

  /* buildings — the reference\'s strongest feature */
  { key: 'quay-house-a', what: 'waterfront building: gable end to the water, plank walls, shuttered windows', tiles: '4x5', variants: 1 },
  { key: 'quay-house-b', what: 'second building, visibly different roof and footprint', tiles: '5x4', variants: 1 },
  { key: 'quay-house-c', what: 'third, smaller: a shed, net loft or boathouse', tiles: '3x3', variants: 1 },

  /* the working harbour */
  { key: 'quay-market', what: 'fish market stall or counter with the catch laid out', tiles: '3x2', variants: 1 },
  { key: 'quay-netrack', what: 'nets hung to dry on a frame', tiles: '2x2', variants: 1 },
  { key: 'quay-fishrack', what: 'fish hung on a drying rack', tiles: '2x2', variants: 1 },
  { key: 'quay-clutter', what: 'PRE-GROUPED clusters: crates with barrels with sacks, as single sprites', tiles: '1x1 to 2x2', variants: 6 },
  { key: 'quay-crates', what: 'single crates, barrels, fish boxes', tiles: '1x1', variants: 8 },

  /* the frame */
  { key: 'quay-tree', what: 'trees with hand-drawn canopies — layered leaf masses, not shaded spheres', tiles: '3x4', variants: 3 },
  { key: 'quay-bush', what: 'bushes and undergrowth for the boundaries', tiles: '1x1 to 2x1', variants: 4 },
  { key: 'quay-rocks', what: 'shoreline boulders', tiles: '2x1', variants: 2 },

  /* the player */
  { key: 'quay-actor', what: 'character sheet to the same 4-row, 6-column contract: down, left, right, up; 4 walk, 2 idle', tiles: '1x1.5 per frame', variants: 1 },
];

/* ───────────────────────── the composition ───────────────────────── */

/**
 * The plan, in words, so that it can be argued with before it is built.
 *
 * The prototype's composition failed for reasons that have nothing to do with the
 * quality of its sprites, and those failures are what this plan is written
 * against:
 *
 *   - IT WAS EMPTY. A third of the frame was unbroken grass. The cure is not more
 *     scattered bushes; it is giving the open ground a job — a yard, a slipway, a
 *     fenced plot — or not having it.
 *   - ONE BUILDING IS NOT A HARBOUR. Three buildings at different angles to the
 *     water make a place; one building in a field makes a cottage.
 *   - THE DOCK WENT ONE WAY. A single pier pointing out to sea is a jetty. Docks
 *     that turn, branch and run along the shore make a harbour you can walk
 *     around, which is also more interesting to navigate.
 *   - TEXTURE EVERYWHERE MEANT TEXTURE NOWHERE. The reference keeps open ground
 *     almost flat and spends its detail on objects. Minimal ground texture is a
 *     rule now, not a preference.
 */
export const QUAY_PLAN = {
  name: 'Saltvik quay',
  /** Tiles. Compact and square, entirely visible in overview. */
  size: { width: 26, height: 20 },
  tileSize: 32,

  composition: [
    'Water fills the bottom-left third and the whole left edge, so the quay is a '
    + 'corner of a harbour rather than a beach with a pier on it.',

    'An L of decking: one run along the shore from the market to the boathouse, '
    + 'one turning out into the water, with a T at the join. Three or four rowing '
    + 'boats moored along the inside of the L where the water is sheltered.',

    'Three buildings, none of them parallel to each other: the fish market gable-on '
    + 'to the water at the head of the dock, a two-storey house set back and along, '
    + 'and a low net loft tucked into the right-hand corner.',

    'A cobbled yard between the three, not a path through grass. The yard is where '
    + 'the clutter goes — grouped crates, barrels, nets, the fish drying racks — '
    + 'and it is what fills the middle of the frame that the prototype left empty.',

    'A single rounded cobble path leaving the yard towards the top-right corner, '
    + 'suggesting the village is that way. It leaves the frame; it does not end.',

    'Vegetation ONLY around the boundary — dense along the top and right edges, '
    + 'thinning to rocks and scrub where it meets the sand. Nothing freestanding in '
    + 'the middle distance.',

    'Open ground carries almost no texture. Detail lives on objects.',
  ],

  /** Checks to run on the finished scene before it is shown to anybody. */
  acceptance: [
    'Every walkable tile is reachable from the spawn (flood fill, as for the village).',
    'The whole scene fits the overview camera at a whole-number zoom.',
    'No two adjacent buildings share a roof silhouette.',
    'The eye can trace one continuous line from the top-right path to the far dock end.',
    'At 100% no object is lit from a different direction than any other.',
  ],
} as const;
