/*
 * The village: 32 × 32 tiles of it.
 *
 * Written as character art rather than a numeric array, because a map you can read is
 * a map you can edit. One character is one tile; LEGEND below maps each to a tile name
 * from the generated tile index, and says whether you can walk on it.
 *
 * Layout, roughly:
 *
 *      N          the sea along the north edge, a quay wall, the harbour
 *   W     E       the square and the well in the middle
 *      S          fields and the churchyard to the south
 *
 * Buildings are drawn as solid blocks with a door tile; the door's `to` is in DOORS.
 * Nothing here is logic — Village.ts reads this and knows nothing about what a house is.
 */

export const WIDTH = 32;
export const HEIGHT = 32;

/* eslint-disable */
// prettier-ignore
export const GROUND = [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  'ssssssssss~~~~~~ssssssssssssssss',
  'QQQQQQQQQQssssssQQQQQQQQQQQQQQQQ',
  '..........QQQQQQ................',
  '...,,,,...................,,,...',
  '...,,,,......ccccc........,,,...',
  '.............ccccc..............',
  '....ccccccccccccccccccccccc.....',
  '....c.....................c.....',
  '....c.....................c.....',
  '....c.......ccccccc.......c.....',
  '....c.......c.....c.......c.....',
  '....c.......c..W..c.......c.....',
  '....c.......c.....c.......c.....',
  '....c.......ccccccc.......c.....',
  '....c.....................c.....',
  '....c.....................c.....',
  '....ccccccccccccccccccccccc.....',
  '..............ccc...............',
  ',,,,..........ccc...........,,,,',
  ',,,,..........ccc...........,,,,',
  ',,,,..........ccc...........,,,,',
  '..............ccc...............',
  '....,,,,,.....ccc.....,,,,,.....',
  '....,,,,,.....ccc.....,,,,,.....',
  '....,,,,,.....ccc.....,,,,,.....',
  '..............ccc...............',
  '................................',
  '................................',
  '................................',
];

/**
 * Everything standing on the ground. Space means nothing is here.
 * Buildings are blocks of wall with roof above them and one door.
 */
// prettier-ignore
export const OBJECTS = [
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '  RRRRR        RRRRRR     RRRRR ',
  '  EEEEE        EEEEEE     EEEEE ',
  '  WWdWW        WWWdWW     WWdWW ',
  '       b            b           ',
  '        T       b      T        ',
  ' T    T                   T    T',
  '      b              T       T  ',
  '  T      b                      ',
  '                                ',
  ' b                            b ',
  '       T                b       ',
  '                                ',
  '          b         b        T  ',
  '  T                             ',
  '    b      b         b      b   ',
  '        T       b       T       ',
  '  RRRRR                  RRRRRR ',
  '  EEEEE                  EEEEEE ',
  '  WWdWW                  WWWdWW ',
  '         b           b          ',
  '          RRRRRRRRR             ',
  '          EEEEEEEEE             ',
  '          WWWWdWWWW             ',
  '         f           f          ',
  ' T  b                     b   T ',
  '  b    b              b     b   ',
];
/* eslint-enable */

/** What each ground character is. `walk` false means it blocks. */
export const GROUND_LEGEND = {
  '~': { tile: 'water0', walk: false, animate: 'water' },
  s: { tile: 'shore0', walk: false, animate: 'shore' },
  Q: { tile: 'stoneWall', walk: false },
  '.': { tile: 'grass', walk: true, scatter: ['grass', 'grass2', 'grass3'] },
  ',': { tile: 'soil', walk: true },
  c: { tile: 'cobble', walk: true },
  W: { tile: 'well', walk: false },
} as const;

/** What each object character is. Objects sit above the ground layer. */
export const OBJECT_LEGEND = {
  R: { tile: 'roof', walk: false, roof: true },
  E: { tile: 'roofEdge', walk: false, roof: true },
  W: { tile: 'timber', walk: false },
  d: { tile: 'door', walk: true, door: true },
  T: { tile: 'tree0', walk: false, animate: 'tree' },
  b: { tile: 'bush0', walk: true, animate: 'bush' },
  f: { tile: 'fence', walk: false },
} as const;

/**
 * Where each door leads. Keyed by "x,y" of the door tile.
 * The interior id is looked up in interiors.ts.
 */
export const DOORS: Record<string, string> = {
  '4,8': 'lodging',      // where the investigator is staying
  '18,8': 'tavern',
  '28,8': 'smithy',
  '14,28': 'church',
  '4,24': 'cottage',
  '28,24': 'midwifeHouse',
};

/** Chimneys that smoke. One per inhabited roof. */
export const CHIMNEYS: Array<[number, number]> = [
  [4, 6], [18, 6], [28, 6], [4, 22], [28, 22], [14, 26],
];

/** Where the investigator is standing when the game opens. */
export const SPAWN = { x: 16, y: 20 };
