/*
 * Stamping a building into the object layer.
 *
 * This is the one piece of engine that knows how a house is put together. It knows
 * nothing about which houses exist, where they are or what they are made of — that
 * is `src/content/buildings.ts` — only that a building is a ridge, an eave, some
 * wall courses and a base, that its ends carry verge boards, and that everything in
 * it sorts as if it stood on its bottom row.
 *
 * Anchors are the whole reason this is worth doing by hand rather than by drawing
 * the tiles into the map: a four-row house has four different anchor values, and
 * getting one wrong is invisible until somebody walks past.
 */

import type { Cell } from './maps';
import type { Building } from '../../content/buildings';

type Lookup = (name: string) => number;

function put(
  cells: Cell[][],
  x: number,
  y: number,
  index: number,
  anchor: number,
  extra: Partial<Cell> = {},
) {
  if (!cells[y] || !cells[y][x]) return;
  cells[y][x] = { index, walk: false, anchor, night: -1, ...extra };
}

/**
 * @param cells  the object layer, already parsed; buildings are stamped over it
 * @param b      the building
 * @param tile   name → tilesheet index, from the generated tile index
 */
export function stampBuilding(cells: Cell[][], b: Building, tile: Lookup) {
  const k = b.style;
  const rows = 3 + b.storeys;
  const bottom = b.y + rows - 1;

  // The ridge. Anchor is the full height below it, so the whole roof sorts with the
  // ground the house stands on.
  for (let dx = 0; dx < b.w; dx += 1) {
    const end = dx === 0 ? 'L' : dx === b.w - 1 ? 'R' : '';
    const smoking = b.chimneys.includes(dx) && !end;
    put(
      cells, b.x + dx, b.y,
      tile(smoking ? `${k}Chimney` : `${k}Ridge${end}`),
      rows - 1,
      smoking ? { smoke: true } : {},
    );
  }

  // The eave.
  for (let dx = 0; dx < b.w; dx += 1) {
    const end = dx === 0 ? 'L' : dx === b.w - 1 ? 'R' : '';
    put(cells, b.x + dx, b.y + 1, tile(`${k}Eave${end}`), rows - 2);
  }

  // The wall courses that carry windows, top one first.
  for (let s = 0; s < b.storeys; s += 1) {
    const y = b.y + 2 + s;
    const windows = new Set(b.windows[s] ?? []);
    for (let dx = 0; dx < b.w; dx += 1) {
      const lit = windows.has(dx);
      put(
        cells, b.x + dx, y,
        tile(lit ? `${k}Win` : `${k}Wall`),
        rows - 3 - s,
        lit ? { night: tile(`${k}WinLit`) } : {},
      );
    }
  }

  // The ground course: plinth, and the door.
  for (let dx = 0; dx < b.w; dx += 1) {
    const isDoor = dx === b.door;
    put(
      cells, b.x + dx, bottom,
      tile(isDoor ? `${k}Door` : `${k}Base`),
      0,
      isDoor ? { walk: true, door: true } : {},
    );
  }
}

export function stampBuildings(cells: Cell[][], list: readonly Building[], tile: Lookup) {
  for (const b of list) stampBuilding(cells, b, tile);
}
