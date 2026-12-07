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
import { downscaler, wrapper, stencils } from './terrain.mjs';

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

const downscale = downscaler(src, INSET);
const wrap = wrapper(TILE, BLEND);

/** Materials that spill, and which base frame each is cut from. */
const FRINGED = [
  ['sand', 4],
  ['cobble', 6],
  ['grass', 0],
];

const MASKS = stencils(TILE);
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
 * The sheet holds NINE characters side by side, each three poses wide, in four
 * bands. The bands are hand-measured and shared by everybody; the columns are
 * found by looking, because the poses are laid out by eye and drift two to six
 * pixels between rows. Taking one column position for the whole sheet leaves a
 * sliver of the pose next door down the side of every frame, which reads in
 * motion as a flicker at the character's shoulder.
 *
 * Finding the columns rather than listing 108 rectangles is not laziness: the
 * detector either returns exactly 27 runs per band or the script stops, so a
 * mis-detection is a crash rather than a character cut in half. A table of 108
 * numbers has no such property.
 *
 * Sheet row order is back, RIGHT, LEFT, front — checked by rendering the rows
 * at 6x and looking at which way the nose points, after a first pass guessed
 * left-then-right from the row order and shipped a character who faced the way
 * she had just come from.
 */
const BANDS = [
  { y: 664, h: 82 },
  { y: 747, h: 80 },
  { y: 828, h: 78 },
  { y: 909, h: 84 },
];

/**
 * The nine people on this sheet, left to right. Named for what they are
 * WEARING, not for a job: the sheet does not say who these people are, and a
 * name like "midwife" baked into a filename is a casting decision the artwork
 * did not make.
 *
 * SIX OF THEM ARE NO LONGER CUT FROM HERE. The second character sheet, added
 * on 7 December 2026, draws the same six people with a real seven-pose walk
 * instead of three poses, and tools/slice-characters.mjs cuts them to the same
 * filenames. Cutting them here as well would overwrite the better artwork with
 * the stiffer one, depending on which tool `npm run assets:slice` ran last —
 * so they are marked `superseded` and skipped, and their column position is
 * kept, because the detector finds all nine and indexes into them.
 *
 * The three that are still taken are the three the newer sheet does not draw.
 */
const CAST = [
  { file: 'actor-folk-skipper.png', superseded: true },
  { file: 'quay-actor.png', superseded: true },
  { file: 'actor-folk-lad.png', superseded: true },
  { file: 'actor-folk-goodwife.png', superseded: true },
  { file: 'actor-folk-boy.png', superseded: true },
  { file: 'actor-folk-strawhat.png', what: 'straw hat, blue dress, white apron' },
  { file: 'actor-folk-elder.png', what: 'bald, white beard, brown suit' },
  { file: 'actor-folk-maid.png', what: 'white coif, dark dress, white apron' },
  { file: 'actor-folk-coat.png', superseded: true },
];

/** sheet row index for each engine row: down, left, right, up */
const FACING = [3, 2, 1, 0];
/** pose index for each of the six frames: four walk, then two idle */
const POSES = [0, 1, 2, 1, 1, 1];
/** Below this a pixel is matte, not drawing. The same figure the slicer uses. */
const ALPHA = 24;

/** The runs of drawn pixels across one band: one per pose, 27 of them. */
function columnsIn(band) {
  const runs = [];
  let run = null;
  for (let x = 0; x < src.width; x += 1) {
    let any = false;
    for (let y = band.y; y < band.y + band.h && !any; y += 1) {
      if (src.data[(y * src.width + x) * 4 + 3] >= ALPHA) any = true;
    }
    if (any) {
      if (run) run.x1 = x;
      else run = { x0: x, x1: x };
    } else if (run) {
      // Ten pixels of drawing or it is a speck of matte, not a person.
      if (run.x1 - run.x0 >= 10) runs.push(run);
      run = null;
    }
  }
  if (run && run.x1 - run.x0 >= 10) runs.push(run);
  return runs;
}

const COLUMNS_PER_BAND = CAST.length * POSES.length / 2; // 3 poses each
const bandCols = BANDS.map((b) => {
  const runs = columnsIn(b);
  if (runs.length !== COLUMNS_PER_BAND) {
    throw new Error(`band at y=${b.y}: found ${runs.length} poses, expected `
      + `${COLUMNS_PER_BAND}. The sheet has changed; re-measure BANDS.`);
  }
  return runs;
});

const taken = CAST.filter((c) => !c.superseded);
console.log(`\ncharacters  ${taken.length} of ${CAST.length} x ${CELL_W}x${CELL_H}, `
  + '6 columns, 4 rows (down, left, right, up)');
console.log('  the other six come from tools/slice-characters.mjs, '
  + 'which draws them walking');

CAST.forEach((who, person) => {
  if (who.superseded) return;
  const actor = new Canvas(6 * CELL_W, 4 * CELL_H);
  FACING.forEach((sheetRow, engineRow) => {
    const band = BANDS[sheetRow];
    POSES.forEach((pose, frame) => {
      const run = bandCols[sheetRow][person * 3 + pose];
      const sx = run.x0;
      const sw = run.x1 - run.x0 + 1;
      const ox = frame * CELL_W + ((CELL_W - sw) >> 1);
      const oy = (engineRow + 1) * CELL_H - band.h;
      for (let y = 0; y < band.h; y += 1) {
        for (let x = 0; x < sw; x += 1) {
          const s = ((band.y + y) * src.width + sx + x) * 4;
          if (src.data[s + 3] < ALPHA) continue;
          const d = ((oy + y) * actor.w + ox + x) * 4;
          actor.data[d] = src.data[s];
          actor.data[d + 1] = src.data[s + 1];
          actor.data[d + 2] = src.data[s + 2];
          actor.data[d + 3] = src.data[s + 3];
        }
      }
    });
  });
  writeFileSync(join(OUT, who.file), actor.toPng());
  console.log(`  ${who.file.padEnd(28)} ${who.what}`);
});
