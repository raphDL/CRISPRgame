/*
 * Terrain: materials, and the fringes between them.
 *
 * The 16 px village draws its ground one tile at a time — a cell says "grass" and a
 * grass tile appears. That is why its coastline is a staircase: every boundary in
 * the village falls exactly on a tile edge, because there is nowhere else for it to
 * fall.
 *
 * Here a cell still names a material, but a boundary is drawn by the HIGHER material
 * spilling over the lower one. Each material has sixteen fringe tiles — one per
 * combination of the four directions it can arrive from — drawn with an irregular
 * edge and transparent everywhere else, so they composite over whatever is beneath.
 * Four diagonal corner pieces handle the case where a material touches only at a
 * corner.
 *
 * The result: grass that runs over the edge of a path, sand that meets water with
 * foam on it, and a coastline whose shape has nothing to do with the grid.
 *
 * This system knows nothing about the harbour, the village, or what the materials
 * are called. It is given a grid of letters and a table, and it returns indices.
 */

export interface Material {
  /** The base tile name, or the first of a run of animation frames. */
  tile: string;
  /**
   * Higher draws over lower. Materials of equal priority never fringe each other,
   * which is how three sand variants stay one material.
   */
  priority: number;
  walk: boolean;
  /** Extra base tiles, chosen by position so a field is not one repeated stamp. */
  variants?: readonly string[];
  /**
   * Prefix for this material's sixteen fringe tiles: `${edge}0` … `${edge}15`.
   * A material with no fringe simply never spills — water, for instance, is the
   * lowest thing there is and everything spills onto it.
   */
  edge?: string;
  /** Prefix for the four corner pieces: NE, SE, SW, NW. */
  corner?: string;
  /**
   * Frame numbers per mask, as an alternative to `edge`.
   *
   * THIS IS WHAT LETS A BOUGHT TILESET BE USED AS SUPPLIED. Our own generator
   * names its fringes `grassEdge0` … `grassEdge15` because it wrote them; nobody
   * else's does. A third-party pack has the same sixteen pieces somewhere in its
   * grid, in whatever order its author chose, and the honest way to use it is a
   * lookup table in content rather than renaming somebody else's art or
   * re-exporting their sheet.
   *
   * Sixteen entries, indexed by the mask (bit 1 N, 2 E, 4 S, 8 W). `-1` means the
   * pack has no piece for that combination, and the fringe is skipped.
   */
  edgeFrames?: readonly number[];
  /** Four entries — NE, SE, SW, NW — as an alternative to `corner`. */
  cornerFrames?: readonly number[];
  /** Frame numbers for the base tile and its variants, instead of names. */
  frames?: readonly number[];
  /** An animation family, if this material moves. */
  animate?: string;
}

export interface TerrainCell {
  base: number;
  /** Fringe tiles to draw over the base, in priority order. */
  overlays: number[];
  walk: boolean;
  animate?: string;
}

export interface TerrainGrid {
  width: number;
  height: number;
  cells: TerrainCell[][];
}

/** bit 1 N, 2 E, 4 S, 8 W — the directions the higher material arrives from. */
const SIDES: Array<[number, number, number]> = [
  [0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8],
];
/** NE, SE, SW, NW, in the order the corner tiles are generated. */
const DIAGONALS: Array<[number, number]> = [[1, -1], [1, 1], [-1, 1], [-1, -1]];

/** Fixed, position-derived variant choice. Ground that reshuffles reads as a bug. */
function pick(options: readonly string[], x: number, y: number): string {
  const h = (x * 73856093) ^ (y * 19349663);
  return options[Math.abs(h) % options.length];
}

export function buildTerrain(
  rows: readonly string[],
  legend: Record<string, Material>,
  tile: (name: string) => number,
): TerrainGrid {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  for (const [i, r] of rows.entries()) {
    if (r.length !== width) {
      throw new Error(`terrain row ${i} is ${r.length} wide, expected ${width}`);
    }
  }

  const matAt = (x: number, y: number): Material | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    const ch = rows[y][x];
    const m = legend[ch];
    if (!m) throw new Error(`terrain legend has no entry for "${ch}" at ${x},${y}`);
    return m;
  };

  const cells: TerrainCell[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: TerrainCell[] = [];
    for (let x = 0; x < width; x += 1) {
      const self = matAt(x, y)!;
      // A pack-supplied material gives frame numbers; ours gives names.
      const base = self.frames
        ? self.frames[Math.abs((x * 73856093) ^ (y * 19349663)) % self.frames.length]
        : tile(self.variants ? pick([self.tile, ...self.variants], x, y) : self.tile);

      /*
       * Collect every higher-priority material touching this cell, and which way it
       * lies. Keyed by the material's own tile name so that two cells of the same
       * material on different sides produce ONE fringe with two bits set, not two
       * overlapping fringes — which would double the foam and show a seam.
       */
      const spill = new Map<string, { m: Material; mask: number; corners: number[] }>();
      const note = (m: Material, bit: number, diag: number) => {
        if (m.priority <= self.priority) return;
        if (!m.edge && !m.edgeFrames) return;
        const e = spill.get(m.tile) ?? { m, mask: 0, corners: [] };
        if (bit) e.mask |= bit;
        else if (diag >= 0) e.corners.push(diag);
        spill.set(m.tile, e);
      };
      for (const [dx, dy, bit] of SIDES) {
        const m = matAt(x + dx, y + dy);
        if (m) note(m, bit, -1);
      }
      DIAGONALS.forEach(([dx, dy], i) => {
        const m = matAt(x + dx, y + dy);
        if (m) note(m, 0, i);
      });

      const overlays: number[] = [];
      for (const e of [...spill.values()].sort((a, b) => a.m.priority - b.m.priority)) {
        if (e.mask) {
          const f = e.m.edgeFrames
            ? e.m.edgeFrames[e.mask] ?? -1
            : tile(`${e.m.edge}${e.mask}`);
          if (f >= 0) overlays.push(f);
          continue;
        }
        // Touching only at a corner. Without these a diagonal boundary has a bite
        // out of it at every step, which is the most visible autotiling failure.
        if (!e.m.corner && !e.m.cornerFrames) continue;
        for (const ci of e.corners) {
          const f = e.m.cornerFrames
            ? e.m.cornerFrames[ci] ?? -1
            : tile(`${e.m.corner}${ci}`);
          if (f >= 0) overlays.push(f);
        }
      }

      row.push({
        base,
        overlays,
        walk: self.walk,
        animate: self.animate,
      });
    }
    cells.push(row);
  }

  return { width, height, cells };
}
