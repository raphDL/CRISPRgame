/*
 * The village of Saltvik: 32 x 32 tiles of it.
 *
 * TWO LAYERS AND A LIST. The ground is what you walk on, the object layer is what is
 * standing on it, and the BUILDINGS in `./buildings.ts` are stamped over both by the
 * engine. Houses used to be drawn into the object layer tile by tile, which is why
 * they were all the same house; now a building is one line of data and the object
 * layer carries only the things people leave about.
 *
 * Both layers are character art, because a map you can read is a map you can edit.
 *
 * ANCHORS
 * ───────
 * `anchor` is how many rows below this tile the object it belongs to actually stands.
 * The renderer sorts by (row + anchor) and the player by (row + 0.5). That is the
 * whole trick behind walking behind a tree: the canopy and the trunk both sort at the
 * trunk's row.
 *
 * THE SHAPE OF THE PLACE
 * ──────────────────────
 * Open water along the north edge, then the quay and the harbour apron with the
 * boats drawn up on it. The street leaves the quay, wanders — it is not a straight
 * line and must never become one — and opens into the square, which is three
 * overlapping cobbled aprons rather than a rectangle, with the well at its middle
 * and market stalls round it. The tavern faces the harbour; the lodging and the
 * smithy sit east; the cottage west; the church at the foot of the village behind
 * its hedge, reached by a lane that goes round it. Fields and fences at the bottom.
 *
 * The layout is generated, checked and pasted in: every door is proven reachable
 * from the spawn by a flood fill before this file is written.
 */

export const WIDTH = 32;
export const HEIGHT = 32;

export { BUILDINGS, DOORS } from './buildings';

/* eslint-disable */
// prettier-ignore
export const GROUND = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  'ssssssssssssssssssssssssssssssss',
  'QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ',
  'dddddddddddddddccddddddddddddddd',
  'dddddddddddddddcccdddddddddddddd',
  '................cc..............',
  '.................cc.............',
  '.................cc.............',
  '................ccc.............',
  '..............cccccccc..........',
  '.....ccccc..ccccccccccccccc.....',
  '......c..ccc.ccccccccccc.c......',
  '..........cccccccccccc..........',
  '..........ccccccccccccc.........',
  '.........cccccccccccc.cc........',
  '..........ccccccccccc..c........',
  '........cccccccccccccc..........',
  '...........c..cccccc......ccc...',
  '....ccc.........cc.c.......c....',
  '.....c......cc.ccc..............',
  '...........cc..cc...............',
  '.........cc.....................',
  '.........c...........cc.........',
  '.........c............c.........',
  '.........c..............ccc.....',
  '........ccc..............c......',
  '..........ccccccc...............',
  '.,,...,,,...,,,...,,,...,,,...,.',
  ',,,...,,,...,,,...,,,...,,,...,,',
];

// prettier-ignore
export const OBJECTS = [
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '  M     M    M      M     M   M ',
  '   O   N   O       N   O    N S ',
  ' B   X   B  X       a B   X   B ',
  '                                ',
  '                                ',
  'T                               ',
  't         Bb        T B      X  ',
  ' p        TL         Lp       B ',
  ' g        t h                p T',
  '   o    o    K                gt',
  '      b  T         K  T  b   o  ',
  ' g o   ogt h    U               ',
  '        P          W          P ',
  '                    h           ',
  ' y        L  K       L          ',
  '              h    h          T ',
  ' eeE   ee             g      yt ',
  ' T      pg        L   p    b p  ',
  ' t                  o           ',
  '   X                 B       o  ',
  ' B  b     e        e            ',
  ' g      T e        e          g ',
  '  o     t e        e Tee   EeeB ',
  '                   e t          ',
  '                                ',
  ' ffffFffff  X       a fffFffffF ',
  ' g g g g g g g g g g g g g g g  ',
];
/* eslint-enable */

export const GROUND_LEGEND = {
  '~': { tile: 'water0', walk: false, animate: 'water' },
  s: { tile: 'shore0', walk: false, animate: 'shore' },
  Q: { tile: 'quay', walk: true },
  d: { tile: 'sand', walk: true },
  '.': { tile: 'grass', walk: true, scatter: ['grass', 'grass2', 'grass3'] },
  ',': { tile: 'soil', walk: true, scatter: ['soil', 'track'] },
  c: { tile: 'cobble', walk: true, scatter: ['cobble', 'cobble2'] },
} as const;

/*
 * The object legend.
 *
 * No building parts here any more — see ./buildings.ts. Everything in this table is
 * a thing standing on the ground, and adding one means a tile, a character and a
 * line. `anchor` is only needed for things taller than their own tile.
 */
export const OBJECT_LEGEND = {
  // ── vegetation. A tree canopy is walkable: that is how you get behind it. ──
  T: { tile: 'tree0', walk: true, anchor: 1, animate: 'tree' },
  t: { tile: 'trunk0', walk: false, animate: 'trunk' },
  b: { tile: 'bush0', walk: true, animate: 'bush' },
  g: { tile: 'garden0', walk: true, animate: 'garden' },
  o: { tile: 'flowers0', walk: true, animate: 'flowers' },
  e: { tile: 'hedge', walk: false },
  E: { tile: 'hedge2', walk: false },

  // ── things people put down ──
  B: { tile: 'barrel', walk: false },
  X: { tile: 'crate', walk: false },
  h: { tile: 'bench', walk: false },
  p: { tile: 'flowerpot', walk: false },
  a: { tile: 'cart', walk: false },
  S: { tile: 'sign', walk: false },
  K: { tile: 'stall', walk: false, anchor: 1 },
  P: { tile: 'woodpile', walk: false },
  y: { tile: 'laundry', walk: false, anchor: 1 },
  W: { tile: 'waystone', walk: false },
  L: { tile: 'lampDark', walk: false, night: 'lampLit', glow: 1 },
  M: { tile: 'mooring', walk: false },
  N: { tile: 'nets', walk: false },
  O: { tile: 'boat', walk: false },
  U: { tile: 'well', walk: false },
  f: { tile: 'fence', walk: false },
  F: { tile: 'fencePost', walk: false },
} as const;

/** Where the investigator is standing when the game opens: the harbour apron. */
export const SPAWN = { x: 16, y: 7 };
