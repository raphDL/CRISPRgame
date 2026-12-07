/*
 * Cut supplied artwork sheets into individual sprites.
 *
 *   node tools/slice-pack.mjs --report     write an indexed overlay, change nothing
 *   node tools/slice-pack.mjs              write the sprites and print manifest rows
 *
 * This is ASSET INTEGRATION, not artwork creation. It does not draw anything: it
 * reads a sheet the instructor supplied, repairs its matte, finds the objects in
 * it, and writes each one out as its own file.
 *
 * De-fringing, component finding and cutting live in tools/sheet.mjs, shared
 * with the other supplied sheets. What lives HERE is this sheet's name table:
 * automatic merging got 36 of these right and three wrong, so the final
 * rectangles are written down rather than inferred.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas, decodePng } from './png.mjs';
import { defringe, components, mergeBoxes, isolate } from './sheet.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const REPORT = process.argv.includes('--report');

const SOURCE = join(root, 'docs/references/1890s Danish Harbor Pixel Asset Sheet.png');
const OUT = join(root, 'public/assets/third-party/danish-harbour');

/* ───────────────────────── the name table ─────────────────────────
 *
 * Hand-checked rectangles for this sheet, read off a magnified render with a
 * 20 px grid over it. Automatic detection found 36 of these on its own; three of
 * its boxes contained two objects that genuinely touch in the source, and those
 * were measured by eye and split here.
 *
 * Rectangles may be generous and may overlap a neighbour: each crop keeps only
 * its largest connected shape, so a few pixels of the object next door are
 * discarded rather than baked in.
 */
const SPRITES = [
  // buildings
  ['house-tiled', 54, 3, 465, 295],
  ['house-timbered', 557, 5, 394, 293],
  ['house-gabled', 995, 34, 497, 263],

  // docks — these interconnect, which is the whole reason this sheet is usable
  ['dock-run-h', 19, 357, 238, 96],
  ['dock-run-v', 279, 312, 80, 168],
  ['dock-corner', 390, 325, 165, 150],
  ['dock-tee', 568, 330, 180, 148],
  ['dock-cross', 768, 313, 164, 162],
  ['dock-ramp', 960, 329, 125, 144],
  ['dock-steps', 1109, 344, 128, 111],
  ['dock-curve', 1267, 337, 133, 104],
  ['dock-end', 1421, 352, 95, 87],

  // boats
  ['boat-fishing', 440, 468, 285, 155],
  ['boat-sail', 1159, 465, 261, 155],
  ['boat-row-oars', 111, 519, 241, 89],
  ['boat-row-green', 815, 522, 247, 88],

  // the working harbour
  ['net-floats', 42, 626, 179, 103],
  ['net-hung', 251, 629, 162, 109],
  ['rack-fish', 435, 627, 162, 112],
  ['rack-fillets', 627, 631, 181, 105],
  ['crate-open', 853, 641, 111, 84],
  ['crate-closed', 992, 641, 97, 87],
  ['crate-fish-silver', 1117, 641, 117, 84],
  ['crate-fish-red', 1251, 641, 118, 84],
  ['crate-fish-grey', 1390, 641, 115, 84],
  ['barrel-large', 54, 744, 87, 109],
  ['barrel-medium', 183, 757, 72, 92],
  ['barrel-small', 291, 773, 58, 75],
  ['rope-coil', 398, 774, 104, 74],
  ['rope-ring', 527, 784, 70, 45],
  ['rope-loops', 618, 780, 73, 51],
  ['basket', 745, 757, 72, 87],
  ['pot-wide', 848, 771, 74, 65],
  ['pot-tall', 945, 756, 95, 91],
  ['stall-blue', 9, 874, 188, 145],
  ['stall-red', 214, 877, 169, 142],
  ['signpost', 401, 896, 105, 114],
  ['sign-board', 521, 925, 76, 85],
  ['bollard', 620, 939, 37, 64],
  ['bollard-roped', 684, 939, 42, 66],
  ['bollard-pair', 756, 935, 112, 70],
  ['rocks', 889, 942, 71, 68],

  // lamps
  ['lamp-bracket', 1087, 757, 59, 86],
  ['lamp-brass', 1187, 764, 49, 78],
  ['lamp-iron', 1286, 757, 47, 85],
  ['lamp-small', 1387, 755, 47, 75],

  // planting
  ['bush', 976, 949, 78, 62],
  ['bush-flowering', 1061, 930, 87, 80],
  ['tree-oak', 1152, 860, 131, 152],
  ['tree-blossom', 1290, 857, 130, 156],
  ['tree-birch', 1423, 846, 108, 166],
];

/* ───────────────────────── output ───────────────────────── */

const raw = decodePng(readFileSync(SOURCE));
const clean = defringe(raw);
const found = mergeBoxes(components(clean), 5);

if (REPORT) {
  const c = new Canvas(raw.width, raw.height);
  c.data.set(clean.data);
  found.forEach((b, i) => {
    for (let x = b.x; x < b.x + b.w; x += 1) {
      c.px(x, b.y, '#FF00FF');
      c.px(x, b.y + b.h - 1, '#FF00FF');
    }
    for (let y = b.y; y < b.y + b.h; y += 1) {
      c.px(b.x, y, '#FF00FF');
      c.px(b.x + b.w - 1, y, '#FF00FF');
    }
    // index, as a row of ticks: readable without a font
    for (let k = 0; k <= i % 10; k += 1) c.rect(b.x + 2 + k * 4, b.y + 2, 3, 6, '#FFFF00');
    for (let k = 0; k < Math.floor(i / 10); k += 1) c.rect(b.x + 2 + k * 4, b.y + 10, 3, 6, '#00FFFF');
  });
  mkdirSync(join(root, 'docs/references'), { recursive: true });
  const path = join(root, 'docs/references/_slices.png');
  writeFileSync(path, c.toPng());
  console.log(`${found.length} objects\n`);
  found.forEach((b, i) => console.log(
    `  ${String(i).padStart(2)}  x=${String(b.x).padStart(4)} y=${String(b.y).padStart(4)}`
    + `  ${String(b.w).padStart(4)} x ${String(b.h).padStart(3)}`,
  ));
  console.log(`\noverlay: ${path}`);
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const TILE = 64;
const rows = [];
for (const [name, x, y, w, h] of SPRITES) {
  const got = isolate(clean, { x, y, w, h });
  if (!got) { console.log(`  !! ${name}: nothing in that rectangle`); continue; }
  writeFileSync(join(OUT, `${name}.png`), got.canvas.toPng());
  rows.push({ name, w: got.width, h: got.height });
}
console.log(`\nwrote ${rows.length} sprite(s) to public/assets/third-party/danish-harbour/\n`);
console.log('  name                     size        tiles at 64px');
for (const r of rows) {
  console.log(`  ${r.name.padEnd(22)} ${String(r.w).padStart(4)} x ${String(r.h).padStart(3)}`
    + `   ${(r.w / TILE).toFixed(1)} x ${(r.h / TILE).toFixed(1)}`);
}
