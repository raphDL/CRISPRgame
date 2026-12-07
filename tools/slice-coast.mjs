/*
 * Cut the coastal tileset into a second terrain sheet.
 *
 *   node tools/slice-coast.mjs
 *
 * Writes public/assets/third-party/danish-harbour/coast-tiles.png and prints
 * the `frames`, `edgeFrames` and `cornerFrames` numbers to paste into a world's
 * MATERIALS legend. Same pipeline as slice-terrain.mjs — downscale, wrap,
 * stencil fringes — on a different sheet; the shared half is tools/terrain.mjs.
 *
 * WHAT THIS SHEET IS, AND WHAT IS TAKEN FROM IT
 *
 * Eleven materials, each drawn as a 3 x 3 patch of fill variants inside one
 * ragged border, with loose border strips and corner pieces beside it. The
 * patch is the useful part and it is what is taken: the CENTRE cell of each
 * patch, which is the only one of the nine with no border drawn into it.
 *
 * The loose strips and corners are authored transition pieces — the thing
 * STYLE_GUIDE §14 says a hand-drawn set would be — and they are NOT used yet.
 * Wiring them in is not a slicing job: the sheet has no pixel grid (its cells
 * come out 80 x 67 here, 65 x 45 there), the pieces are sized to no cell at
 * all, and there is no bottom strip, so the sixteen masks would have to be
 * composed from flips and overlays and then looked at, per material, against a
 * real coastline. That is a milestone with a visual verdict in it, not an
 * import, and it would change how the quay looks. Until it happens these
 * materials fringe with the generated stencils, the same as the quay's.
 *
 * SCALE. The patches' cells are ~60-80 px and the grid is 64, so the fills are
 * area-averaged down. That is the same deliberate exception slice-terrain.mjs
 * makes and for the same reason: terrain is texture, not silhouette.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, Canvas } from './png.mjs';
import { downscaler, wrapper, stencils } from './terrain.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const SOURCE = join(root, 'docs/references/Danish Coastal Village Terrain Tileset.png');
const OUT = join(root, 'public/assets/third-party/danish-harbour');

const TILE = 64;
const COLUMNS = 8;
/*
 * Smaller than slice-terrain's 9. There the inset had to clear a drawn card
 * border round every tile; here it only has to clear the thin seam between two
 * cells of one patch, and 9 would throw away a tenth of the texture.
 */
const INSET = 5;
const BLEND = 12;

const src = decodePng(readFileSync(SOURCE));
const downscale = downscaler(src, INSET);
const wrap = wrapper(TILE, BLEND);

/*
 * The 3 x 3 patches, found by component detection and checked by eye against a
 * magnified render. Frame order is a contract — a world's legend indexes into
 * it by number — so APPEND, never reorder.
 */
const PATCHES = [
  ['grass', 23, 18, 240, 201],
  ['grass-tall', 595, 19, 196, 197],
  ['grass-flowers', 821, 18, 192, 197],
  ['dirt', 22, 245, 222, 184],
  ['dirt-stones', 1046, 253, 182, 172],
  ['sand-pale', 555, 250, 198, 178],
  ['sand', 22, 646, 205, 152],
  ['cobble', 21, 452, 217, 175],
  ['stone-wall', 569, 453, 226, 176],
  ['water-shallow', 21, 814, 196, 135],
  ['water-deep', 509, 813, 198, 136],
];

/** The centre cell of a 3 x 3 patch: the one with no border drawn into it. */
function centreCell([, x, y, w, h]) {
  return {
    x: x + Math.round(w / 3), y: y + Math.round(h / 3),
    w: Math.round(w / 3), h: Math.round(h / 3),
  };
}

/** Materials that spill over a lower one, and the base frame each is cut from. */
const FRINGED = ['grass', 'dirt', 'sand', 'cobble', 'stone-wall'];

const MASKS = stencils(TILE);
const fringeStart = {};
const extra = [];
for (const name of FRINGED) {
  const baseFrame = PATCHES.findIndex(([n]) => n === name);
  if (baseFrame < 0) throw new Error(`FRINGED names ${name}, which is not a patch`);
  fringeStart[name] = PATCHES.length + extra.length;
  for (const m of MASKS) extra.push({ baseFrame, mask: m });
}

const total = PATCHES.length + extra.length;
const rows = Math.ceil(total / COLUMNS);
const sheet = new Canvas(COLUMNS * TILE, rows * TILE);

const baseTiles = PATCHES.map((p) => wrap(downscale(centreCell(p), TILE + BLEND, TILE + BLEND)));
baseTiles.forEach((c, i) => {
  sheet.blit(c, (i % COLUMNS) * TILE, ((i / COLUMNS) | 0) * TILE);
});

extra.forEach((f, k) => {
  const i = PATCHES.length + k;
  const base = baseTiles[f.baseFrame];
  const ox = (i % COLUMNS) * TILE;
  const oy = ((i / COLUMNS) | 0) * TILE;
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (!f.mask[y * TILE + x]) continue;
      const s = (y * TILE + x) * 4;
      const d = ((oy + y) * sheet.w + ox + x) * 4;
      sheet.data[d] = base.data[s];
      sheet.data[d + 1] = base.data[s + 1];
      sheet.data[d + 2] = base.data[s + 2];
      sheet.data[d + 3] = 255;
    }
  }
});

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'coast-tiles.png'), sheet.toPng());

console.log(`coast-tiles.png  ${sheet.w} x ${sheet.h}`
  + `  ${total} frames, ${COLUMNS} columns, ${TILE}px`);
PATCHES.forEach(([name], i) => console.log(`  ${String(i).padStart(2)}  ${name}`));
console.log('\n  fringes — paste these into a world\'s MATERIALS legend:');
for (const name of FRINGED) {
  const f = fringeStart[name];
  console.log(`    ${name}:`);
  console.log(`      edgeFrames: [${Array.from({ length: 16 }, (_, i) => f + i).join(', ')}],`);
  console.log(`      cornerFrames: [${Array.from({ length: 4 }, (_, i) => f + 16 + i).join(', ')}],`);
}
