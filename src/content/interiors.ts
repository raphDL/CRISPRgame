/*
 * Building interiors.
 *
 * Small rooms, hand-laid in the same character art as the village. Each is its own
 * little map with its own exit; stepping on the exit tile puts you back outside at the
 * door you came in by.
 *
 * Same legend as the village, plus 'x' for the way out.
 */

export interface Interior {
  id: string;
  name: string;
  ground: string[];
  objects: string[];
  /** Where you stand on arriving. */
  spawn: { x: number; y: number };
}

const EMPTY = '                ';

/** A plain room: plaster walls, a floor, a door at the bottom. */
function room(name: string, id: string, objects: string[]): Interior {
  const w = 16;
  const h = 12;
  const ground: string[] = [];
  for (let y = 0; y < h; y += 1) {
    if (y === 0 || y === 1) ground.push('P'.repeat(w));              // back wall
    else if (y === h - 1) ground.push(`${'P'.repeat(7)}x${'P'.repeat(w - 8)}`);
    else ground.push(`P${'B'.repeat(w - 2)}P`);                       // boards
  }
  while (objects.length < h) objects.push(EMPTY);
  return { id, name, ground, objects: objects.slice(0, h), spawn: { x: 7, y: h - 2 } };
}

export const INTERIORS: Record<string, Interior> = {
  lodging: room('Your lodging', 'lodging', [
    EMPTY,
    '   n        n   ',
    EMPTY,
    EMPTY,
    '     L          ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
  tavern: room('The tavern', 'tavern', [
    EMPTY,
    '  n          n  ',
    EMPTY,
    '   C      C     ',
    EMPTY,
    '      C   C     ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
  church: room('The church', 'church', [
    EMPTY,
    '   n      n     ',
    EMPTY,
    '      L         ',
    EMPTY,
    '  C          C  ',
    EMPTY,
    '  C          C  ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
  smithy: room('The smithy', 'smithy', [
    EMPTY,
    '    n       n   ',
    EMPTY,
    '  C             ',
    EMPTY,
    EMPTY,
    '          C     ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
  cottage: room('A cottage', 'cottage', [
    EMPTY,
    '   n        n   ',
    EMPTY,
    EMPTY,
    '      L         ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
  midwifeHouse: room('Mother Bruun\'s house', 'midwifeHouse', [
    EMPTY,
    '   n        n   ',
    EMPTY,
    '  C         C   ',
    EMPTY,
    '      L         ',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
  ]),
};

/** Interior-only legend. */
export const INTERIOR_GROUND = {
  P: { tile: 'plaster', walk: false },
  B: { tile: 'floor', walk: true },
  x: { tile: 'door', walk: true, exit: true },
} as const;

export const INTERIOR_OBJECTS = {
  n: { tile: 'windowLit', walk: false },
  C: { tile: 'candle0', walk: false, animate: 'candle' },
  L: { tile: 'crate', walk: false },
} as const;
