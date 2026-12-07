/*
 * SALTVIK HARBOUR — the visual prototype.
 *
 * One small scene, composed by hand, as the benchmark for the new art direction. It
 * is NOT part of the investigation: nothing scientific happens here, no villager has
 * anything to say, no sample is taken. It exists to be looked at and judged.
 *
 * It is also the first map in this project built out of MATERIALS rather than tiles.
 * A cell names what it is made of; the boundaries between materials are drawn by
 * src/game/systems/terrain.ts, which lets grass run over the edge of a path and the
 * sea meet the sand with foam on it instead of a staircase.
 *
 * Composition notes, because this is a drawing and not a data structure:
 *
 *   - The eye enters at the top left, where the fishing house sits on the high
 *     ground, follows the cobbled path down and right as it narrows, and arrives at
 *     the pier. The pier points at the horizon. Nothing else in the scene is
 *     straight, so it is the only line that leads anywhere.
 *   - The two boats are deliberately unequal: a decked smack on the deep side, an
 *     open dinghy pulled up in the shallows. One of each is a harbour; two of the
 *     same is a car park.
 *   - Vegetation is densest at the top and thins towards the water, which is both
 *     true of a coast and the cheapest way to frame a scene.
 *   - The working clutter — nets, crates, barrels, rope — is concentrated where the
 *     path meets the pier, because that is where a fisherman would put it down.
 *
 * Grid: 24 x 18. Square-ish, small, entirely visible at once.
 */

import type { Material } from '../game/systems/terrain.ts';

/** Which prop stands where. `x`, `y` is the tile its ORIGIN sits on. */
export interface Placement {
  key: string;
  x: number;
  y: number;
  /** Which frame, for props that are a strip of variants. */
  frame?: number;
  /** Flip horizontally. Cheap variety, and the only mirroring in the scene. */
  flip?: boolean;
}

/*
 *   g  grass              c  cobble path
 *   s  sand               w  water
 *   d  water the pier covers — looks like sea, walks like a deck
 */
export const TERRAIN: string[] = [
  'gggggggggggggggggggggggg',
  'gggggggggggggggggggggggg',
  'gggggggggggggggggggggggg',
  'gggggggggggggggggggggggg',
  'gggggggggggggggggggggggg',
  'gggggggggggggggggggggggg',
  'ggggccgggggggggsssgggggg',
  'ggggcccggggggsssssssgggg',
  'gggggscccccccsswwwssssgg',
  'ggsssssssssccdwwwwwwssss',
  'ssssswwwwwwdddwwwwwwwwss',
  'sswwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
  'wwwwwwwwwwwdddwwwwwwwwww',
];

export const MATERIALS: Record<string, Material> = {
  w: {
    tile: 'water0',
    variants: ['waterB0', 'waterC0'],
    priority: 0,
    walk: false,
    animate: 'harbourWater',
  },
  d: {
    // The pier's footing. Rendered as sea — the prop covers it — but walkable,
    // because the deck on top of it is the thing you are actually standing on.
    tile: 'water0', variants: ['waterB0', 'waterC0'], priority: 0, walk: true, animate: 'harbourWater',
  },
  s: {
    tile: 'sand',
    variants: ['sand2', 'sand3', 'pebbles', 'seaweed'],
    priority: 1,
    walk: true,
    edge: 'sandEdge',
    corner: 'sandCorner',
  },
  c: {
    tile: 'cobble',
    variants: ['cobble2', 'cobble3', 'cobbleMoss'],
    priority: 2,
    walk: true,
    edge: 'cobbleEdge',
    corner: 'cobbleCorner',
  },
  g: {
    tile: 'grass',
    variants: ['grass2', 'grass3', 'grassFlower'],
    priority: 3,
    walk: true,
    edge: 'grassEdge',
    corner: 'grassCorner',
  },
};

/*
 * The props, in the order they are placed. Order does not affect drawing — depth
 * sorting does that — it is grouped so a person can read the scene.
 */
export const PLACEMENTS: Placement[] = [
  /* ── the pier, and what is tied to it ── */
  { key: 'pier', x: 12, y: 17 },
  { key: 'boat-smack', x: 7, y: 13 },
  { key: 'boat-dinghy', x: 17, y: 12, flip: true },

  /* ── the fishing house on the high ground ── */
  { key: 'fishhouse', x: 4, y: 5 },

  /* ── the working edge, where the path meets the pier ── */
  { key: 'smalls', x: 9, y: 9, frame: 0 },      // crate
  { key: 'smalls', x: 10, y: 9, frame: 1 },     // fish crate
  { key: 'smalls', x: 8, y: 9, frame: 5 },      // rope coil
  { key: 'smalls', x: 13, y: 9, frame: 7 },     // the harbour lamp, at the pier head
  { key: 'smalls', x: 11, y: 9, frame: 6 },     // a bollard
  { key: 'netrack', x: 20, y: 9 },
  { key: 'smalls', x: 22, y: 9, frame: 2 },     // barrel
  { key: 'smalls', x: 23, y: 8, frame: 3 },     // barrel on its side
  { key: 'smalls', x: 18, y: 9, frame: 4 },     // glass float

  /*
   * Vegetation, in CLUMPS, and nothing standing in front of the house.
   *
   * The first pass spaced the trees evenly across the top and the result was an
   * orchard: regular spacing is the most reliable way to make a landscape look
   * planted by a program. The second pass clumped them properly but put two of
   * them through the roof of the only building in the scene. Three stands with
   * open ground between them, the bushes gathered at their feet, and a clear
   * corridor down the line the eye travels from the house to the pier.
   */
  // the wood on the left, clear of the house
  { key: 'tree-alder', x: 1, y: 2 },
  { key: 'tree-alder', x: 1, y: 5, flip: true },
  { key: 'bush', x: 0, y: 7, frame: 2 },
  { key: 'bush', x: 2, y: 4, frame: 0 },

  // the stand behind the house, set back so the roof stays clear
  { key: 'tree-alder', x: 6, y: 2 },
  { key: 'tree-alder', x: 8, y: 2, flip: true },
  { key: 'bush', x: 7, y: 4, frame: 1 },
  { key: 'bush', x: 3, y: 2, frame: 2, flip: true },

  // the stand in the middle
  { key: 'tree-alder', x: 11, y: 2 },
  { key: 'tree-alder', x: 14, y: 3, flip: true },
  { key: 'bush', x: 10, y: 3, frame: 0 },
  { key: 'bush', x: 16, y: 6, frame: 2 },

  // the stand on the right, coming down almost to the sand
  { key: 'tree-alder', x: 18, y: 2 },
  { key: 'tree-alder', x: 20, y: 4, flip: true },
  { key: 'tree-alder', x: 23, y: 3 },
  { key: 'bush', x: 19, y: 6, frame: 0 },
  { key: 'bush', x: 17, y: 4, frame: 2, flip: true },
  { key: 'bush', x: 22, y: 6, frame: 1 },

  // rough ground and boulders along the top of the beach
  { key: 'rocks', x: 2, y: 9, frame: 0 },
  { key: 'rocks', x: 15, y: 7, frame: 1 },
  { key: 'rocks', x: 21, y: 7, frame: 0, flip: true },
  { key: 'bush', x: 9, y: 6, frame: 0, flip: true },
  { key: 'bush', x: 13, y: 6, frame: 1 },
];

export const HARBOUR = {
  id: 'harbour',
  name: 'Saltvik harbour',
  tileset: 'harbour',
  actor: 'actor-harbour',
  tileSize: 32,
  terrain: TERRAIN,
  materials: MATERIALS,
  props: PLACEMENTS,
  spawn: { x: 12, y: 8 },
} as const;
