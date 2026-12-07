/*
 * Cut the quay's terrain tiles and its character out of the instructor's village
 * sheet.
 *
 *   node tools/slice-terrain.mjs
 *
 * Writes into public/assets/third-party/danish-harbour/. Like slice-pack.mjs this
 * runs once and its output is committed: the rectangles below were measured by
 * hand off the sheet, and keeping them here means they can be re-run and argued
 * with rather than living as magic numbers in the manifest.
 *
 * TWO THINGS HAPPEN HERE, AND THEY ARE NOT THE SAME.
 *
 * The CHARACTER is copied at 1:1. Its frames are about 43 x 80, and they are
 * placed in a 64 x 96 cell with space round them. Not one pixel is resampled.
 *
 * The TERRAIN is resampled, and that is a deliberate exception to the rule that
 * nothing is. The sheet's tiles are about 123 px on an irregular pitch; the quay
 * grid is 64. There is no way to have both, and of the two things that could
 * give, terrain is the right one:
 *
 *   - a 64 px grid at 123 px tiles would be a 2 x 2 block of tiles per logical
 *     cell, which makes every transition and every collision footprint wrong;
 *   - a 123 px grid makes the houses two tiles wide and the barrels a third of
 *     one, and a walkable scene needs about 20 cells across, which at 123 px is
 *     2460 px of map;
 *   - and terrain is texture, not silhouette. A box-filter downscale of a
 *     continuous-tone texture loses nothing the eye was going to notice. The
 *     same downscale applied to a boat would eat its rigging, which is exactly
 *     why the boats are not downscaled.
 *
 * The downscale is an area average, not nearest-neighbour: nearest on a
 * non-integer ratio produces a regular pattern of dropped rows, which reads as a
 * moiré across open ground.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, Canvas } from './png.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const SOURCE = join(root, 'docs/references/Danish Village Terrain and Character Sprite Sheet.png');
const OUT = join(root, 'public/assets/third-party/danish-harbour');

const TILE = 64;
const CELL_W = 64;
const CELL_H = 96;
const COLUMNS = 8;

const src = decodePng(readFileSync(SOURCE));

/* ───────────────────────── terrain ─────────────────────────
 *
 * Frame order is a contract: src/content/quay.ts indexes into it by number, and
 * renumbering it silently repaints the whole scene. APPEND, never reorder.
 */
const TILES = [
  ['grass', 26, 20, 123, 123],
  ['grass-flowers', 26, 153, 122, 120],
  ['dirt', 158, 20, 119, 123],
  ['dirt-stones', 157, 153, 119, 120],
  ['sand', 286, 20, 119, 123],
  ['sand-shell', 284, 153, 120, 120],
  ['cobble', 415, 20, 119, 123],
  ['cobble-moss', 545, 20, 117, 123],
  ['planks', 672, 20, 122, 123],
  ['water-a', 870, 20, 107, 123],
  ['water-b', 992, 20, 109, 123],
  ['water-crest', 1115, 20, 106, 123],
];

/*
 * Every tile on the sheet is drawn as a card: a dark, slightly scalloped contour
 * all the way round it. That contour is right for a sheet you look at and wrong
 * for a tile you lay next to itself — repeated across open ground it draws a
 * grid over the whole scene, which is precisely the failure the prototype was
 * rejected for. So each tile is cropped inside its own border before it is
 * scaled, and the interior is stretched to fill the cell.
 */
const INSET = 9;

/*
 * How wide a band to cross-fade when making a tile wrap. See wrap() below.
 * Twelve pixels of 64: wide enough that the join is not a line, narrow enough
 * that the middle three-quarters of the tile is untouched original.
 */
const BLEND = 12;

/** Area-average a source rectangle down into a w x h square of the output. */
function downscale(raw, w, h) {
  const box = {
    x: raw.x + INSET, y: raw.y + INSET, w: raw.w - INSET * 2, h: raw.h - INSET * 2,
  };
  const c = new Canvas(w, h);
  for (let ty = 0; ty < h; ty += 1) {
    for (let tx = 0; tx < w; tx += 1) {
      const x0 = box.x + Math.floor((tx * box.w) / w);
      const x1 = Math.max(x0 + 1, box.x + Math.floor(((tx + 1) * box.w) / w));
      const y0 = box.y + Math.floor((ty * box.h) / h);
      const y1 = Math.max(y0 + 1, box.y + Math.floor(((ty + 1) * box.h) / h));
      let r = 0; let g = 0; let b = 0; let a = 0; let n = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const s = (y * src.width + x) * 4;
          r += src.data[s]; g += src.data[s + 1]; b += src.data[s + 2]; a += src.data[s + 3];
          n += 1;
        }
      }
      const d = (ty * w + tx) * 4;
      c.data[d] = Math.round(r / n);
      c.data[d + 1] = Math.round(g / n);
      c.data[d + 2] = Math.round(b / n);
      // Terrain is opaque by definition: a tile with a soft edge would show the
      // scene's background through the ground.
      c.data[d + 3] = a / n > 128 ? 255 : 0;
    }
  }
  return c;
}

/*
 * Make a tile wrap.
 *
 * These tiles were drawn as single cards, not as a repeating pattern, so their
 * left edge has nothing to do with their right. Laid out across a basin of open
 * water that shows up as a hard horizontal line every 64 px, and the eye reads
 * the grid rather than the sea.
 *
 * The cure is to scale the source to TILE + BLEND rather than TILE, and then
 * fold the surplus band back over the opposite edge with a linear cross-fade.
 * Column 0 of the result is pure column TILE of the oversized image, and column
 * BLEND is pure column BLEND; in between they mix. So the tile's left edge is
 * literally continuous with its own right edge, and the middle 40 px are
 * untouched. The same again vertically.
 *
 * This is cheap and it is not magic: on a texture with large features — the
 * planks, the cobbles — it softens the join rather than hiding it. On noise,
 * which is what water, grass and sand are, it is invisible.
 */
function wrap(big) {
  const c = new Canvas(TILE, TILE);
  const at = (x, y) => (y * big.w + x) * 4;
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const fx = x < BLEND ? x / BLEND : 1;
      const fy = y < BLEND ? y / BLEND : 1;
      const d = (y * TILE + x) * 4;
      /*
       * Only sample the surplus band where it is actually mixed in. Reading it
       * everywhere and multiplying by a zero weight looks equivalent and is not:
       * past x = BLEND the partner column is off the end of `big`, so the read
       * is undefined, and 0 * undefined is NaN, which writes a black pixel.
       */
      for (let k = 0; k < 3; k += 1) {
        const row = (yy) => (fx === 1
          ? big.data[at(x, yy) + k]
          : big.data[at(x, yy) + k] * fx + big.data[at(x + TILE, yy) + k] * (1 - fx));
        c.data[d + k] = Math.round(fy === 1 ? row(y) : row(y) * fy + row(y + TILE) * (1 - fy));
      }
      c.data[d + 3] = 255;
    }
  }
  return c;
}

const rows = Math.ceil(TILES.length / COLUMNS);
const sheet = new Canvas(COLUMNS * TILE, rows * TILE);
TILES.forEach(([, x, y, w, h], i) => {
  sheet.blit(
    wrap(downscale({ x, y, w, h }, TILE + BLEND, TILE + BLEND)),
    (i % COLUMNS) * TILE,
    ((i / COLUMNS) | 0) * TILE,
  );
});
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'quay-tiles.png'), sheet.toPng());

console.log(`quay-tiles.png  ${sheet.w} x ${sheet.h}`
  + `  ${TILES.length} tiles, ${COLUMNS} columns, ${TILE}px`);
TILES.forEach(([name], i) => console.log(`  ${String(i).padStart(2)}  ${name}`));

/* ───────────────────────── the character ─────────────────────────
 *
 * The sheet gives three poses per facing in four rows, in the order back, left,
 * right, front. The engine's contract is four rows of six — down, left, right,
 * up; four walk frames then two idle — so the rows are reordered and the three
 * poses are walked out and back again. Ping-ponging a three-pose cycle is what
 * makes it read as a stride rather than a stutter: pose 1 is the contact pose on
 * both halves of the step.
 */
/*
 * Rectangles per sheet row, because the rows do not line up: the poses are laid
 * out by eye and drift two to six pixels between rows. Taking one column
 * position for the whole sheet leaves a sliver of the pose next door down the
 * side of every frame, which reads in motion as a flicker at the character's
 * shoulder.
 *
 * Sheet row order is back, left, right, front.
 */
const SHEET_ROWS = [
  { y: 664, h: 82, cols: [[240, 39], [289, 39], [337, 39]] },
  { y: 747, h: 80, cols: [[234, 41], [284, 41], [334, 42]] },
  { y: 828, h: 78, cols: [[234, 42], [284, 42], [334, 41]] },
  { y: 909, h: 84, cols: [[234, 43], [283, 43], [332, 43]] },
];
/** sheet row index for each engine row: down, left, right, up */
const FACING = [3, 1, 2, 0];
/** pose index for each of the six frames: four walk, then two idle */
const POSES = [0, 1, 2, 1, 1, 1];

const actor = new Canvas(6 * CELL_W, 4 * CELL_H);
FACING.forEach((sheetRow, engineRow) => {
  const row = SHEET_ROWS[sheetRow];
  POSES.forEach((pose, frame) => {
    const [sx, sw] = row.cols[pose];
    const ox = frame * CELL_W + ((CELL_W - sw) >> 1);
    const oy = (engineRow + 1) * CELL_H - row.h;
    for (let y = 0; y < row.h; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const s = ((row.y + y) * src.width + sx + x) * 4;
        if (src.data[s + 3] < 24) continue;
        const d = ((oy + y) * actor.w + ox + x) * 4;
        actor.data[d] = src.data[s];
        actor.data[d + 1] = src.data[s + 1];
        actor.data[d + 2] = src.data[s + 2];
        actor.data[d + 3] = src.data[s + 3];
      }
    }
  });
});
writeFileSync(join(OUT, 'quay-actor.png'), actor.toPng());
console.log(`\nquay-actor.png  ${actor.w} x ${actor.h}`
  + `  ${CELL_W}x${CELL_H} frames, 6 columns, 4 rows (down, left, right, up)`);
