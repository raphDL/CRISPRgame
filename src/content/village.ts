/*
 * The village of Saltvik: 32 x 32 tiles of it.
 *
 * Written as character art rather than a numeric array, because a map you can read is
 * a map you can edit. One character is one tile; the legends below say which tile,
 * whether you can walk on it, and where its *base* is.
 *
 * ANCHORS, and why they matter
 * ────────────────────────────
 * A house is four tiles tall and a tree is two, but each is one object standing in one
 * place. `anchor` is how many rows below this tile that object's feet are, and the
 * renderer sorts by (row + anchor). That is the whole trick behind walking behind a
 * tree: the canopy and the trunk both sort as if they were at the trunk's row, so the
 * player is drawn in front when they are below it and behind when they are above.
 *
 * NIGHT
 * ─────
 * `night` names a tile to swap in after dark. Windows light up, street lamps come on.
 * Nothing else about the tile changes.
 *
 * Layout: open sea along the north edge, then the quay and the harbour apron with the
 * boats drawn up on it; a row of houses behind that; the square with its well in the
 * middle; the church to the south; fields and fences at the bottom.
 */

export const WIDTH = 32;
export const HEIGHT = 32;

/* eslint-disable */
// prettier-ignore
export const GROUND = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  'ssssssssssssssssssssssssssssssss',
  'QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ',
  'dddddddddddddddddddddddddddddddd',
  'dddddddddddddddddddddddddddddddd',
  '................................',
  '................................',
  '................................',
  '................................',
  'cccccccccccccccccccccccccccccccc',
  '..,,,,,,cccccccccccccccc,,,,,,..',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........c......cc......c........',
  '........cccccccccccccccc........',
  'cccccccccccccccccccccccccccccccc',
  '...............cc...............',
  '...............cc...............',
  '...............cc...............',
  '...............cc...............',
  '...............cc...............',
  ',,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,',
  '...............,,...............',
  '...,,,,,,,,,,..,,..,,,,,,,,,,...',
];

// prettier-ignore
export const OBJECTS = [
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '   O    N           O    N   S  ',
  '      BX    XB    a   B     X   ',
  '  [HRRR]    [RRRRH]    [RRRH]   ',
  '  {VVVV}    {VVVVV}    {VVVV}   ',
  '  WnWWnW    WnWWWnW    WnWWnW   ',
  '  wwDwww    wwwDwww    wwwDww   ',
  '     p   B h  p      B     p    ',
  '  gg  gg    o  o        gg  gg  ',
  '      o  L  T o  o T  L  o      ',
  '    b     o t      t o     b    ',
  ' T    p    h        h    p    T ',
  ' t       B      U      X      t ',
  '      o   b    a     b   o      ',
  '  [RRHR]   hT      Th   [HRRR]  ',
  '  {VVVV}    t      t    {VVVV}  ',
  '  WnWWnW L   b    b   L WnWWnW  ',
  '  wwDwww                wwDwww  ',
  ' T p    SB   h       B  X  p  T ',
  ' t  b   o          o      b   t ',
  '           [RHRRRRR]            ',
  '           {VVVVVVV}            ',
  '           WnWWWWWnW            ',
  ' T         wwwwDwwww          T ',
  ' t   b    b   o  o   b    b   t ',
  '  FffffFfffffF    FfffffFffffF  ',
  '    g g g g         g g g g     ',
];
/* eslint-enable */

export const GROUND_LEGEND = {
  '~': { tile: 'water0', walk: false, animate: 'water' },
  s: { tile: 'shore0', walk: false, animate: 'shore' },
  Q: { tile: 'quay', walk: false },
  d: { tile: 'sand', walk: true },
  '.': { tile: 'grass', walk: true, scatter: ['grass', 'grass2', 'grass3'] },
  ',': { tile: 'soil', walk: true, scatter: ['soil', 'track'] },
  c: { tile: 'cobble', walk: true, scatter: ['cobble', 'cobble2'] },
} as const;

export const OBJECT_LEGEND = {
  // ── buildings: ridge, eave, upper wall, lower wall ──
  // Two variants of each roof course, picked by position. Six identical eave tiles
  // in a row read as planking; two alternating do not.
  R: { tile: 'roofRidge', walk: false, anchor: 3, scatter: ['roofRidge', 'roofRidge2'] },
  V: { tile: 'roofEave', walk: false, anchor: 2, scatter: ['roofEave', 'roofEave2'] },
  // the verge boards that close a roof off at each end of a building
  '[': { tile: 'roofRidgeL', walk: false, anchor: 3 },
  ']': { tile: 'roofRidgeR', walk: false, anchor: 3 },
  '{': { tile: 'roofEaveL', walk: false, anchor: 2 },
  '}': { tile: 'roofEaveR', walk: false, anchor: 2 },
  W: { tile: 'wallMid', walk: false, anchor: 1 },
  w: { tile: 'wallBase', walk: false, anchor: 0 },
  n: { tile: 'windowDark', walk: false, anchor: 1, night: 'windowLit', glow: 0.55 },
  D: { tile: 'door', walk: true, anchor: 0, door: true },
  H: { tile: 'chimney', walk: false, anchor: 3, smoke: true },

  // ── vegetation. The canopy is walkable: that is how you get behind it. ──
  T: { tile: 'tree0', walk: true, anchor: 1, animate: 'tree' },
  t: { tile: 'trunk0', walk: false, animate: 'trunk' },
  b: { tile: 'bush0', walk: true, animate: 'bush' },
  g: { tile: 'garden0', walk: true, animate: 'garden' },
  o: { tile: 'flowers0', walk: true, animate: 'flowers' },

  // ── things people put down ──
  B: { tile: 'barrel', walk: false },
  X: { tile: 'crate', walk: false },
  h: { tile: 'bench', walk: false },
  p: { tile: 'flowerpot', walk: false },
  a: { tile: 'cart', walk: false },
  S: { tile: 'sign', walk: false },
  L: { tile: 'lampDark', walk: false, night: 'lampLit', glow: 1 },
  N: { tile: 'nets', walk: false },
  O: { tile: 'boat', walk: false },
  U: { tile: 'well', walk: false },
  f: { tile: 'fence', walk: false },
  F: { tile: 'fencePost', walk: false },
} as const;

/** Where each door leads, keyed by "x,y" of the door tile. */
export const DOORS: Record<string, string> = {
  '4,11': 'lodging',
  '15,11': 'tavern',
  '26,11': 'smithy',
  '4,22': 'cottage',
  '26,22': 'midwifeHouse',
  '15,28': 'church',
};

/** Where the investigator is standing when the game opens: the harbour apron. */
export const SPAWN = { x: 16, y: 12 };
