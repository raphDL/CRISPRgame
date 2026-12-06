/*
 * Building interiors.
 *
 * Small hand-laid rooms in the same character art as the village. Stepping on the
 * exit tile puts you back outside at the door you came in by.
 *
 * Rooms are deliberately 18 x 13 — wide enough to hold furniture along three walls
 * and still fit on screen at x3 without scrolling, which means an interior reads as
 * one room rather than as a corridor you have to explore.
 */

export interface Interior {
  id: string;
  name: string;
  ground: string[];
  objects: string[];
  spawn: { x: number; y: number };
}

const W = 18;
const H = 13;

/**
 * Floor, walls, and a doorway in the bottom wall.
 *
 *   # back wall (two courses, so the room has a far side rather than an edge)
 *   . floorboards   r a rug   x the way out
 */
function shell(doorX: number): string[] {
  const rows: string[] = [];
  rows.push('#'.repeat(W));
  rows.push('#'.repeat(W));
  for (let y = 2; y < H - 1; y += 1) {
    rows.push(`#${'.'.repeat(W - 2)}#`);
  }
  const last = `${'#'.repeat(doorX)}x${'#'.repeat(W - doorX - 1)}`;
  rows.push(last);
  return rows;
}

function room(id: string, name: string, objects: string[], doorX = 9): Interior {
  const ground = shell(doorX);
  const padded = [...objects];
  while (padded.length < H) padded.push(' '.repeat(W));
  return {
    id,
    name,
    ground,
    objects: padded.slice(0, H).map((r) => r.padEnd(W, ' ')),
    spawn: { x: doorX, y: H - 2 },
  };
}

const _ = ' '.repeat(W);

export const INTERIORS: Record<string, Interior> = {
  lodging: room('lodging', 'Your lodging', [
    _,
    '  n     n      n  ',
    ' BE  S  T  S   dX ',
    ' X      c      S  ',
    '                  ',
    '        R         ',
    '                  ',
    '                  ',
    ' h              h ',
    ' T                ',
    ' c              X ',
    '                  ',
  ]),

  tavern: room('tavern', 'The tavern', [
    _,
    '  n    n     n    ',
    ' BE S     S   SS  ',
    ' BB               ',
    ' Tc           Tc  ',
    ' hh           hh  ',
    '                  ',
    '        R         ',
    ' Tc           Tc  ',
    ' hh           hh  ',
    '                  ',
    ' X              X ',
  ]),

  church: room('church', 'The church', [
    _,
    '     n      n     ',
    '      A   A       ',
    '  c     R    c    ',
    '                  ',
    ' hhh  h    h  hhh ',
    '                  ',
    ' hhh  h    h  hhh ',
    '                  ',
    ' hhh  h    h  hhh ',
    '                  ',
    '                  ',
  ], 8),

  smithy: room('smithy', 'The smithy', [
    _,
    '  n          n    ',
    ' XE   T      SS   ',
    ' X    c       S   ',
    '                  ',
    ' B                ',
    ' B             BB ',
    '                  ',
    '                  ',
    ' Tc            X  ',
    ' h             X  ',
    '                  ',
  ]),

  cottage: room('cottage', 'A cottage', [
    _,
    '   n       n      ',
    ' BE   Tc     dX   ',
    ' X            S   ',
    '                  ',
    '        R         ',
    '                  ',
    '                  ',
    ' h              h ',
    '                  ',
    ' X             B  ',
    '                  ',
  ]),

  midwifeHouse: room('midwifeHouse', "Mother Bruun's house", [
    _,
    '  n     n      n  ',
    ' BE  S     S   dX ',
    ' X   S     S   S  ',
    ' Tc               ',
    ' h      R         ',
    '                  ',
    '                  ',
    '               Tc ',
    '               h  ',
    ' X  B             ',
    '                  ',
  ]),
};

/* The interior legends. Walls block, floors do not. */
export const INTERIOR_GROUND = {
  '#': { tile: 'plaster', walk: false },
  // Three boards, scattered by position: one plain, two with a single end-joint.
  '.': { tile: 'floor', walk: true, scatter: ['floor', 'floor', 'floor', 'floor2', 'floor', 'floor3'] },
  x: { tile: 'door', walk: true, exit: true },
} as const;

export const INTERIOR_OBJECTS = {
  n: { tile: 'windowLit', walk: false, glow: 0.5 },
  E: { tile: 'hearth', walk: false, glow: 1.1 },
  T: { tile: 'table', walk: false },
  c: { tile: 'candle0', walk: false, animate: 'candle', glow: 0.45 },
  R: { tile: 'rug', walk: true },
  B: { tile: 'barrel', walk: false },
  X: { tile: 'crate', walk: false },
  S: { tile: 'shelf', walk: false },
  A: { tile: 'altar', walk: false },
  d: { tile: 'bed', walk: false },
  h: { tile: 'bench', walk: false },
} as const;
