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
import { decodePng, Canvas, rng } from './png.mjs';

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

/* ───────────────────── fringes, from reusable masks ─────────────────────
 *
 * THE QUESTION: does a material need its own hand-drawn transition tiles, or
 * can ONE set of stencils be re-used to cut any material's own texture into a
 * fringe?
 *
 * THE ANSWER: one set is enough, and this is it.
 *
 * `src/game/systems/terrain.ts` draws a boundary by letting the higher material
 * spill over the lower one, using sixteen pieces — one per combination of the
 * four sides it arrives from — plus four corners. Authored by hand that is 20
 * images PER MATERIAL, and the supplied pack has none of them, which is why
 * every boundary in the quay was a stair-step.
 *
 * A fringe, though, is not new artwork. It is the material's own texture with a
 * ragged bite taken out of it. So: generate 20 binary stencils once, and for
 * each material composite stencil x that material's base tile. Twenty stencils
 * cover every material there will ever be, and every pixel that reaches the
 * screen is still the instructor's.
 *
 * Two details make it work rather than nearly work:
 *
 *   - The fringe samples the base tile at the SAME pixel coordinates it would
 *     have had as a full tile, so the spill looks like a continuation of the
 *     neighbouring tile rather than a separate stamp.
 *   - The edge profile is built from whole-number harmonics over the width of a
 *     tile, so it is periodic: the left edge of the profile equals the right
 *     edge, and two fringe tiles side by side join without a step. The shape
 *     does repeat along a long coast. That is the honest cost of one stencil
 *     set, and it is a great deal less visible than a staircase.
 *
 * The alpha is binary. The artwork is already soft-edged, and a soft stencil on
 * top of a soft edge gives a smear rather than a coastline.
 */

/** How far the spill reaches in, at a 64 px tile: 9 px, plus or minus 7. */
const REACH = 9;
const WOBBLE = 7;

/** A periodic, irregular profile along one edge. Repeats exactly per tile. */
function profile(seed) {
  const r = rng(seed);
  const harmonics = [1, 2, 3].map((k) => ({ k, amp: 0.3 + r() * 0.7, phase: r() * Math.PI * 2 }));
  const total = harmonics.reduce((n, h) => n + h.amp, 0);
  return (t) => {
    let v = 0;
    for (const h of harmonics) v += h.amp * Math.sin(h.phase + 2 * Math.PI * h.k * t);
    return REACH + (v / total) * WOBBLE;
  };
}

/**
 * The twenty stencils: masks 0-15 by side, then NE, SE, SW, NW.
 *
 * Generated once and shared by every material, which is the whole point.
 */
function stencils() {
  const sides = [0, 1, 2, 3].map((i) => profile(0x5A17 + i * 977));
  const out = [];
  for (let mask = 0; mask < 16; mask += 1) {
    const a = new Uint8Array(TILE * TILE);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const u = (x + 0.5) / TILE;
        const v = (y + 0.5) / TILE;
        const inside = ((mask & 1) && y < sides[0](u))          // N
          || ((mask & 2) && TILE - 1 - x < sides[1](v))          // E
          || ((mask & 4) && TILE - 1 - y < sides[2](u))          // S
          || ((mask & 8) && x < sides[3](v));                    // W
        a[y * TILE + x] = inside ? 255 : 0;
      }
    }
    out.push(a);
  }
  // Corners: a blob reaching in from one corner only, for a material that
  // touches diagonally. Without these a diagonal boundary has a bite out of it
  // at every step, which is the most visible autotiling failure there is.
  const corner = profile(0x5A17 + 4 * 977);
  for (const [cx, cy] of [[1, 0], [1, 1], [0, 1], [0, 0]]) {
    const a = new Uint8Array(TILE * TILE);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const dx = cx ? TILE - 1 - x : x;
        const dy = cy ? TILE - 1 - y : y;
        const d = Math.hypot(dx, dy);
        a[y * TILE + x] = d < corner(Math.atan2(dy, dx || 1) / (Math.PI / 2)) ? 255 : 0;
      }
    }
    out.push(a);
  }
  return out;
}

/** Materials that spill, and which base frame each is cut from. */
const FRINGED = [
  ['sand', 4],
  ['cobble', 6],
  ['grass', 0],
];

const MASKS = stencils();
const fringeStart = {};
const extra = [];
for (const [name, baseFrame] of FRINGED) {
  fringeStart[name] = TILES.length + extra.length;
  for (const m of MASKS) extra.push({ name, baseFrame, mask: m });
}

const total = TILES.length + extra.length;
const rows = Math.ceil(total / COLUMNS);
const sheet = new Canvas(COLUMNS * TILE, rows * TILE);

const baseTiles = TILES.map(([, x, y, w, h]) => wrap(downscale({ x, y, w, h },
  TILE + BLEND, TILE + BLEND)));
baseTiles.forEach((c, i) => {
  sheet.blit(c, (i % COLUMNS) * TILE, ((i / COLUMNS) | 0) * TILE);
});

extra.forEach((f, k) => {
  const i = TILES.length + k;
  const src2 = baseTiles[f.baseFrame];
  const ox = (i % COLUMNS) * TILE;
  const oy = ((i / COLUMNS) | 0) * TILE;
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (!f.mask[y * TILE + x]) continue;
      const s = (y * TILE + x) * 4;
      const d = ((oy + y) * sheet.w + ox + x) * 4;
      sheet.data[d] = src2.data[s];
      sheet.data[d + 1] = src2.data[s + 1];
      sheet.data[d + 2] = src2.data[s + 2];
      sheet.data[d + 3] = 255;
    }
  }
});

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'quay-tiles.png'), sheet.toPng());

console.log(`quay-tiles.png  ${sheet.w} x ${sheet.h}`
  + `  ${total} frames, ${COLUMNS} columns, ${TILE}px`);
TILES.forEach(([name], i) => console.log(`  ${String(i).padStart(2)}  ${name}`));
console.log('\n  fringes — paste these into MATERIALS in src/content/quay-scene.ts:');
for (const [name] of FRINGED) {
  const f = fringeStart[name];
  console.log(`    ${name}:`);
  console.log(`      edgeFrames: [${Array.from({ length: 16 }, (_, i) => f + i).join(', ')}],`);
  console.log(`      cornerFrames: [${Array.from({ length: 4 }, (_, i) => f + 16 + i).join(', ')}],`);
}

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
 * Sheet row order is back, RIGHT, LEFT, front — checked by rendering the rows
 * at 6x and looking at which way the nose points, after a first pass guessed
 * left-then-right from the row order and shipped a character who faced the way
 * she had just come from.
 */
const SHEET_ROWS = [
  { y: 664, h: 82, cols: [[240, 39], [289, 39], [337, 39]] },
  { y: 747, h: 80, cols: [[234, 41], [284, 41], [334, 42]] },
  { y: 828, h: 78, cols: [[234, 42], [284, 42], [334, 41]] },
  { y: 909, h: 84, cols: [[234, 43], [283, 43], [332, 43]] },
];
/** sheet row index for each engine row: down, left, right, up */
const FACING = [3, 2, 1, 0];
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
