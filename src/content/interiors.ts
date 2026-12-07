/*
 * Building interiors.
 *
 * Small hand-laid rooms in the same character art as the village. Stepping on the
 * exit tile puts you back outside at the door you came in by.
 *
 * Rooms are 13 x 10, which leaves eleven by seven tiles of floor.
 *
 * They were 18 x 13 and that was too big: a cottage with a hundred and sixty tiles of
 * floor in it cannot be furnished out of this tileset without looking like a barn,
 * and the player spent the whole visit walking across emptiness. Smaller is also
 * truer — a fisherman's cottage in 1895 was one room you could cross in four steps.
 *
 * The shape is fixed for every building. A room that needs to be bigger should be two
 * rooms.
 */

export interface Interior {
  id: string;
  name: string;
  ground: string[];
  objects: string[];
  spawn: { x: number; y: number };
}

const W = 13;
const H = 10;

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

function room(id: string, name: string, objects: string[], doorX = 6): Interior {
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
    '  n   n   d  ',
    '  E       X  ',
    '  i   T      ',
    '      c      ',
    '     R       ',
    '  h       S  ',
    '          S  ',
    '  B          ',
    _,
  ]),

  tavern: room('tavern', 'The tavern', [
    _,
    '  n  n   n   ',
    '  E K   S S  ',
    '    B        ',
    ' Tc      Tc  ',
    ' ss      ss  ',
    '     R       ',
    ' Tc      Tc  ',
    ' ss      ss  ',
    _,
  ]),

  church: room('church', 'The church', [
    _,
    '   n     n   ',
    '   c A c     ',
    '     p       ',
    '  hh     hh  ',
    _,
    '  hh     hh  ',
    _,
    '  hh     hh  ',
    _,
  ]),

  smithy: room('smithy', 'The smithy', [
    _,
    '  F      S   ',
    '         S   ',
    '      X      ',
    '  v      BB  ',
    '      s      ',
    '  X          ',
    '  B      T   ',
    '         c   ',
    _,
  ]),

  cottage: room('cottage', 'A cottage', [
    _,
    '   n    n    ',
    '   E    l    ',
    '   u    w    ',
    '   T         ',
    '   c R       ',
    '  s          ',
    '        d    ',
    '  C     X    ',
    _,
  ]),

  midwifeHouse: room('midwifeHouse', "Mother Bruun's house", [
    _,
    '  n   n   n  ',
    '  E H   H S  ',
    '  u       S  ',
    '  T    k     ',
    '  c R  s     ',
    _,
    '  C      T   ',
    '  B  d   c   ',
    _,
  ]),
};

/* The interior legends. Walls block, floors do not. */
export const INTERIOR_GROUND = {
  '#': { tile: 'plaster', walk: false },
  // Three boards, scattered by position: one plain, two with a single end-joint.
  '.': { tile: 'floor', walk: true, scatter: ['floor', 'floor', 'floor', 'floor2', 'floor', 'floor3'] },
  x: { tile: 'door', walk: true, exit: true },
} as const;

/*
 * The interior legend.
 *
 * The first block is furniture anyone might own. The second is the point of this
 * table: objects that belong to exactly one person, so that walking into a room
 * tells you whose room it is before anybody speaks.
 */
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
  s: { tile: 'stool', walk: false },
  C: { tile: 'chest', walk: false },
  k: { tile: 'crockery', walk: false, anchor: 1 },

  // ── whose room this is ──
  i: { tile: 'caseOpen', walk: false, glow: 0.35 },   // the investigator's, and only his
  F: { tile: 'forge', walk: false, anchor: 1, glow: 0.9 },
  v: { tile: 'anvil', walk: false },
  l: { tile: 'loom', walk: false, anchor: 1 },
  w: { tile: 'spinningWheel', walk: false },
  u: { tile: 'cauldron', walk: false, glow: 0.4 },
  H: { tile: 'herbs', walk: false, anchor: 1 },
  p: { tile: 'pulpit', walk: false, anchor: 1 },
  K: { tile: 'cradle', walk: false },
  h: { tile: 'bench', walk: false },
} as const;
