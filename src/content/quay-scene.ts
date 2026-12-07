/*
 * SALTVIK QUAY — the scene, built from the instructor's artwork.
 *
 * The specification and the shopping list are in quay.ts. This is the drawing.
 * Like the harbour prototype it is NOT part of the investigation: nothing
 * scientific happens here and no villager has anything to say. It exists to be
 * looked at and judged, and the prototype stays at `?place=harbour` beside it
 * for comparison.
 *
 * Grid: 20 x 11 at 64 px — 1280 x 704. The tile size is 64 because the supplied
 * artwork has no pixel grid in it and must never be resampled; at 64 it sits at
 * roughly 1:1. The village is still 16 and is untouched.
 *
 * Twelve rows and not more, because the overview camera only zooms in whole
 * numbers — half a pixel of a 64 px tile is the blur this whole approach exists
 * to avoid — so at zoom 1 the scene has to fit the window as drawn. Fourteen
 * rows did not, and the three it lost were open water with nothing in them.
 *
 * WHAT IS DELIBERATE HERE, written down because the last composition failed on
 * exactly these points:
 *
 *   - THE WATER IS A BASIN, NOT A SEA. It fills the bottom-left and runs up the
 *     whole left edge, so the scene is a corner of a harbour you are standing
 *     inside, rather than a beach photographed from the land.
 *   - THE DOCK TURNS. A run out from the shore, a corner, and a leg down the
 *     basin. A single straight pier is a jetty; a dock you can walk round is a
 *     harbour.
 *   - THE MIDDLE OF THE FRAME HAS A JOB. The cobbled yard is not a path through
 *     grass, it is the working surface, and every crate, barrel, stall and rack
 *     stands on it. The prototype's empty third is gone because the yard took
 *     it, not because bushes were scattered over it.
 *   - THREE BUILDINGS, THREE SILHOUETTES. Stepped gable at the head of the
 *     dock, half-timbered along the yard, pantiled net loft down on the right
 *     where the shore turns. None of them is parallel to another.
 *   - VEGETATION IS A FRAME, NOT A FILLING. Trees and bushes run along the top
 *     and right edges only. Nothing stands free in the middle distance.
 *   - OPEN GROUND CARRIES ALMOST NO TEXTURE. Two variants per material, no
 *     noise, no scatter. Detail belongs on objects.
 *
 * The boundaries between materials ARE drawn properly, as of the editor
 * milestone: the pack supplies no transition tiles, so one re-usable set of
 * twenty stencils is generated and each material's own texture is cut through
 * it. See the fringe section of tools/slice-terrain.mjs. The `edgeFrames` and
 * `cornerFrames` numbers below come from that tool and it prints them.
 *
 * WHAT IS MISSING, and should be read as a limitation rather than a choice:
 *
 *   - THE SEA DOES NOT MOVE. The harbour prototype animates four consecutive
 *     water frames; this tileset gives three water variants that are not a
 *     cycle, so they are laid out as variation rather than animation.
 */

import type { Material } from '../game/systems/terrain.ts';
import type { Placement } from './world.ts';

/*
 *   w  water                  d  water under the dock — looks like sea, walks like a deck
 *   f  foam, where the water meets the shore
 *   s  sand                   c  cobbled yard and the path out
 *   g  grass
 */
export const TERRAIN: string[] = [
  'wwfssggggggggggggccg',
  'wwfssggggggggggggccg',
  'wwfssggggggggggggccg',
  'wwwfssgggggggggggccg',
  'wwwfssgggggggggggccg',
  'wwwwfssccccccccccccg',
  'wwwwwfsscccccccccccg',
  'wwwwwwwfsscccccccccg',
  'wwwwwwwwwfsscccccccg',
  'wwwwddddddddssgggggg',
  'wwwwdddwwwwwwfssgggg',
];

/*
 * Materials by frame number rather than by tile name. The village's materials
 * name their tiles, because this project generated them and knows what they are
 * called; artwork from outside has no names in our tileset, so it is indexed.
 * The order is the contract fixed by TILES in tools/slice-terrain.mjs.
 *
 * `priority` still matters even with no fringes declared: it is what decides
 * which material owns a boundary cell, and getting it backwards puts the sand
 * on top of the buildings' yard.
 */
export const MATERIALS: Record<string, Material> = {
  w: { tile: 'quayWater', frames: [9, 10], priority: 0, walk: false },
  d: {
    // The dock's footing. Drawn as sea — the decking covers it — but walkable,
    // because the planks on top are what you are actually standing on.
    tile: 'quayDeck', frames: [9, 10], priority: 0, walk: true,
  },
  f: { tile: 'quayFoam', frames: [11], priority: 1, walk: false },
  s: {
    tile: 'quaySand',
    frames: [4, 4, 4, 5],
    priority: 2,
    walk: true,
    edgeFrames: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27],
    cornerFrames: [28, 29, 30, 31],
  },
  c: {
    tile: 'quayCobble',
    frames: [6, 6, 7],
    priority: 3,
    walk: true,
    edgeFrames: [32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47],
    cornerFrames: [48, 49, 50, 51],
  },
  g: {
    tile: 'quayGrass',
    frames: [0, 0, 1],
    priority: 4,
    walk: true,
    edgeFrames: [52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67],
    cornerFrames: [68, 69, 70, 71],
  },
};

/*
 * The props. Grouped so a person can read the scene; the order does not affect
 * drawing, depth sorting does.
 */
export const PLACEMENTS: Placement[] = [
  /* the three buildings, along the top of the yard and down the right shore */
  { key: 'q-house-gabled', x: 8, y: 4 },
  { key: 'q-house-timbered', x: 15, y: 4 },
  { key: 'q-house-tiled', x: 16, y: 9 },

  /*
   * The dock. Four pieces: a ramp off the sand, a run out over the water, the
   * corner where it turns, and the end with its piles. They are placed
   * to overlap by a few pixels rather than to meet exactly — each piece carries
   * its own piles, and a seam that overlaps reads as joinery where a seam that
   * gaps reads as a mistake.
   */
  { key: 'q-dock-ramp', x: 11, y: 9 },
  { key: 'q-dock-run-h', x: 8, y: 9 },
  { key: 'q-dock-corner', x: 5, y: 9 },
  { key: 'q-dock-end', x: 5, y: 10 },

  /*
   * Four boats, no two alike and none of them parallel. The two rowing boats are
   * moored inside the dock's elbow where the water is sheltered; the fishing
   * boat lies off the top of the basin and the smack is standing out below.
   */
  { key: 'q-boat-row-oars', x: 8, y: 10 },
  { key: 'q-boat-row-green', x: 3, y: 9, flip: true },
  { key: 'q-boat-fishing', x: 2, y: 6 },
  { key: 'q-boat-sail', x: 12, y: 10 },

  /* the market end of the yard */
  { key: 'q-stall-blue', x: 9, y: 7 },
  { key: 'q-stall-red', x: 13, y: 7 },
  { key: 'q-rack-fillets', x: 11, y: 6 },
  { key: 'q-rack-fish', x: 15, y: 6 },
  { key: 'q-net-floats', x: 8, y: 6 },
  { key: 'q-net-hung', x: 18, y: 7 },

  /*
   * The clutter, gathered where the yard meets the water — which is where a
   * fisherman puts a thing down — and thinning as it goes inland. Grouped in
   * threes and fours, never spaced evenly: regular spacing is the single most
   * reliable way to make a place look laid out by a program.
   */
  { key: 'q-crate-fish-grey', x: 11, y: 8 },
  { key: 'q-crate-fish-silver', x: 12, y: 8 },
  { key: 'q-crate-fish-red', x: 13, y: 8 },
  { key: 'q-basket', x: 10, y: 8 },
  { key: 'q-crate-closed', x: 17, y: 9 },
  { key: 'q-barrel-large', x: 7, y: 6 },
  { key: 'q-barrel-medium', x: 14, y: 6 },
  { key: 'q-pot-tall', x: 13, y: 9 },
  { key: 'q-pot-wide', x: 14, y: 9 },
  { key: 'q-rope-coil', x: 12, y: 9 },
  { key: 'q-rope-loops', x: 10, y: 7 },

  /* bollards down the water's edge, where a boat would actually be made fast */
  { key: 'q-bollard-pair', x: 6, y: 6 },
  { key: 'q-bollard', x: 8, y: 7 },
  { key: 'q-bollard-roped', x: 10, y: 8 },

  /* lamps and signs: the things that say somebody lives here */
  { key: 'q-lamp-small', x: 6, y: 5 },
  { key: 'q-lamp-bracket', x: 12, y: 4 },
  { key: 'q-lamp-iron', x: 18, y: 5 },
  { key: 'q-lamp-brass', x: 19, y: 8 },
  { key: 'q-sign-board', x: 9, y: 5 },
  { key: 'q-signpost', x: 17, y: 4 },

  /*
   * Vegetation: the top edge and the right edge, and nowhere else. Clumped, with
   * the bushes at the trees' feet rather than scattered between them, and a gap
   * left open above the yard so the eye can travel from the path to the dock
   * without a canopy in the way.
   */
  { key: 'q-tree-oak', x: 6, y: 2 },
  { key: 'q-bush', x: 5, y: 1 },
  { key: 'q-tree-birch', x: 9, y: 1, flip: true },
  { key: 'q-bush-flowering', x: 11, y: 1 },
  { key: 'q-tree-blossom', x: 12, y: 2 },
  { key: 'q-bush', x: 14, y: 2, flip: true },
  { key: 'q-tree-oak', x: 15, y: 1, flip: true },
  { key: 'q-bush-flowering', x: 18, y: 2 },
  { key: 'q-tree-birch', x: 19, y: 3 },
  { key: 'q-bush', x: 19, y: 5 },
  { key: 'q-tree-oak', x: 19, y: 7 },
  { key: 'q-bush-flowering', x: 19, y: 9 },

  /* boulders where the shore turns, thinning the planting into the sand */
  { key: 'q-rocks', x: 14, y: 10 },
];

export const QUAY = {
  id: 'quay',
  name: 'Saltvik quay',
  tileset: 'quay-tiles',
  actor: 'actor-quay',
  tileSize: 64,
  terrain: TERRAIN,
  materials: MATERIALS,
  props: PLACEMENTS,
  // where the path from the village enters, at the top of the yard. The middle
  // of the yard is not a spawn: the market stall stands on it.
  spawn: { x: 18, y: 4 },
};
