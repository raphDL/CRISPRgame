/*
 * Turning character-art maps into something Phaser can draw.
 *
 * The content files are 32 rows of text. This is the only place that knows how to read
 * them, so a map stays a thing a person can edit in a text editor.
 */

import { TILE, TILE_SIZE } from '../../content/tile-index';
import type { TileName } from '../../content/tile-index';

export interface Cell {
  /** Tile index on the sheet, or -1 for nothing. */
  index: number;
  walk: boolean;
  /** Animation family, if this cell animates. */
  animate?: string;
  door?: boolean;
  exit?: boolean;
  roof?: boolean;
}

export interface LegendEntry {
  tile: string;
  walk: boolean;
  animate?: string;
  door?: boolean;
  exit?: boolean;
  roof?: boolean;
  scatter?: readonly string[];
}

export interface ParsedMap {
  width: number;
  height: number;
  ground: Cell[][];
  objects: Cell[][];
  /** True where the player may stand. Ground and objects both have to allow it. */
  passable: boolean[][];
}

function tileIndex(name: string): number {
  const i = (TILE as Record<string, number>)[name];
  if (i === undefined) throw new Error(`unknown tile "${name}" — run \`npm run assets\``);
  return i;
}

/**
 * A fixed scatter. Grass that reshuffles between visits reads as a bug rather than as
 * weather, so the variant is a function of position and nothing else.
 */
function scatterPick(options: readonly string[], x: number, y: number): string {
  const h = (x * 73856093) ^ (y * 19349663);
  return options[Math.abs(h) % options.length];
}

function parseLayer(
  rows: readonly string[],
  legend: Record<string, LegendEntry>,
  width: number,
  height: number,
): Cell[][] {
  const out: Cell[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: Cell[] = [];
    const line = rows[y] ?? '';
    for (let x = 0; x < width; x += 1) {
      const ch = line[x] ?? ' ';
      const entry = legend[ch];
      if (!entry) {
        // A space means "nothing here", which is legitimate on the object layer.
        if (ch !== ' ') {
          throw new Error(`map legend has no entry for "${ch}" at ${x},${y}`);
        }
        row.push({ index: -1, walk: true });
        continue;
      }
      const name = entry.scatter ? scatterPick(entry.scatter, x, y) : entry.tile;
      row.push({
        index: tileIndex(name),
        walk: entry.walk,
        animate: entry.animate,
        door: entry.door,
        exit: entry.exit,
        roof: entry.roof,
      });
    }
    out.push(row);
  }
  return out;
}

export function parseMap(
  groundRows: readonly string[],
  objectRows: readonly string[],
  groundLegend: Record<string, LegendEntry>,
  objectLegend: Record<string, LegendEntry>,
): ParsedMap {
  const height = groundRows.length;
  const width = Math.max(...groundRows.map((r) => r.length));

  if (objectRows.length !== height) {
    throw new Error(`object layer is ${objectRows.length} rows, ground is ${height}`);
  }
  for (const [i, r] of groundRows.entries()) {
    if (r.length !== width) throw new Error(`ground row ${i} is ${r.length} wide, expected ${width}`);
  }

  const ground = parseLayer(groundRows, groundLegend, width, height);
  const objects = parseLayer(objectRows, objectLegend, width, height);

  const passable: boolean[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: boolean[] = [];
    for (let x = 0; x < width; x += 1) {
      row.push(ground[y][x].walk && objects[y][x].walk);
    }
    passable.push(row);
  }

  return { width, height, ground, objects, passable };
}

export { TILE_SIZE };
export type { TileName };
