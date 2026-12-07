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
 * Why each step exists
 * --------------------
 *
 * DE-FRINGING. The supplied sheets have soft antialiased edges whose colour is
 * partly the background they were cut from — a warm brown. Composited over
 * turquoise water that shows as a brown-red halo round every object, and it is the
 * single most obvious "this was pasted in" tell there is. The fix is standard: drop
 * the faintest pixels entirely, and for the rest replace the colour with the colour
 * of the nearest solid pixel, keeping the alpha. The edge stays soft; the halo goes.
 *
 * COMPONENT FINDING. The objects are not on a grid — they are laid out by eye, at
 * different sizes. Flood-filling the opaque regions finds them; a merge pass joins
 * the pieces of one object that do not touch, such as a boat and its oars.
 *
 * THE NAME TABLE. Automatic merging gets most of it right and three cases wrong, so
 * the final rectangles are written down rather than inferred. A sheet is a fixed
 * thing: hand-checked rectangles for a known sheet are more honest than a heuristic
 * that will silently mis-slice the next one.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas, decodePng } from './png.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const REPORT = process.argv.includes('--report');

const SOURCE = join(root, 'docs/references/1890s Danish Harbor Pixel Asset Sheet.png');
const OUT = join(root, 'public/assets/third-party/danish-harbour');

/* ───────────────────────── matte repair ───────────────────────── */

const SOLID = 200;    // alpha at or above this is the object proper
const GHOST = 40;     // alpha below this is background bleed, and is discarded

function defringe(img) {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(data);

  // Discard the faintest pixels outright. They carry almost no object and almost
  // all background, which is exactly the halo.
  for (let i = 3; i < out.length; i += 4) if (out[i] < GHOST) { out[i] = 0; }

  /*
   * For what is left of the soft edge, take the colour from the nearest solid
   * pixel. A breadth-first sweep outwards from the solid core does it in one pass:
   * every partial pixel ends up with the colour of the solid pixel it is closest
   * to, which is the colour it would have had if it had not been blended with the
   * background.
   */
  const src = new Int32Array(w * h).fill(-1);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (let p = 0; p < w * h; p += 1) {
    if (data[p * 4 + 3] >= SOLID) { src[p] = p; queue[tail] = p; tail += 1; }
  }
  while (head < tail) {
    const p = queue[head];
    head += 1;
    const x = p % w;
    const y = (p / w) | 0;
    for (let k = 0; k < 4; k += 1) {
      const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const q = ny * w + nx;
      if (src[q] !== -1) continue;
      if (out[q * 4 + 3] === 0) continue;        // transparent: nothing to recolour
      src[q] = src[p];
      queue[tail] = q;
      tail += 1;
    }
  }
  for (let p = 0; p < w * h; p += 1) {
    const s = src[p];
    if (s === -1 || s === p) continue;
    out[p * 4] = data[s * 4];
    out[p * 4 + 1] = data[s * 4 + 1];
    out[p * 4 + 2] = data[s * 4 + 2];
  }
  return { width: w, height: h, data: out };
}

/* ───────────────────────── finding the objects ───────────────────────── */

function components(img, minArea = 200) {
  const { width: w, height: h, data } = img;
  const seen = new Uint8Array(w * h);
  const boxes = [];
  const stack = [];
  for (let y0 = 0; y0 < h; y0 += 1) {
    for (let x0 = 0; x0 < w; x0 += 1) {
      const p0 = y0 * w + x0;
      if (seen[p0] || data[p0 * 4 + 3] < GHOST) continue;
      stack.length = 0;
      stack.push(p0);
      seen[p0] = 1;
      let minx = x0;
      let maxx = x0;
      let miny = y0;
      let maxy = y0;
      let n = 0;
      while (stack.length) {
        const p = stack.pop();
        n += 1;
        const x = p % w;
        const y = (p / w) | 0;
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const q = ny * w + nx;
            if (seen[q] || data[q * 4 + 3] < GHOST) continue;
            seen[q] = 1;
            stack.push(q);
          }
        }
      }
      if (n >= minArea) boxes.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1 });
    }
  }
  return boxes;
}

function mergeBoxes(boxes, gap) {
  let list = boxes.map((b) => ({ ...b }));
  for (;;) {
    let merged = false;
    const out = [];
    for (const b of list) {
      const hit = out.find((o) => b.x - gap <= o.x + o.w && o.x - gap <= b.x + b.w
        && b.y - gap <= o.y + o.h && o.y - gap <= b.y + b.h);
      if (!hit) { out.push(b); continue; }
      const x2 = Math.max(hit.x + hit.w, b.x + b.w);
      const y2 = Math.max(hit.y + hit.h, b.y + b.h);
      hit.x = Math.min(hit.x, b.x);
      hit.y = Math.min(hit.y, b.y);
      hit.w = x2 - hit.x;
      hit.h = y2 - hit.y;
      merged = true;
    }
    list = out;
    if (!merged) break;
  }
  return list.sort((a, b) => (Math.round(a.y / 60) - Math.round(b.y / 60)) || (a.x - b.x));
}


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

/**
 * Keep only the biggest shape in a crop, and trim to it.
 *
 * The objects on this sheet are laid out by eye and some of them touch, so a
 * rectangle round one of them can clip the corner of the next. Keeping the
 * largest connected shape throws those fragments away, and means the rectangles
 * above can be generous rather than surgical.
 */
function isolate(img, box) {
  const { width: W, data } = img;
  const seen = new Uint8Array(box.w * box.h);
  let best = null;
  const stack = [];
  for (let sy = 0; sy < box.h; sy += 1) {
    for (let sx = 0; sx < box.w; sx += 1) {
      const p0 = sy * box.w + sx;
      if (seen[p0] || data[((box.y + sy) * W + box.x + sx) * 4 + 3] < GHOST) continue;
      stack.length = 0;
      stack.push(p0);
      seen[p0] = 1;
      const cell = [];
      let minx = sx;
      let maxx = sx;
      let miny = sy;
      let maxy = sy;
      while (stack.length) {
        const p = stack.pop();
        cell.push(p);
        const x = p % box.w;
        const y = (p / box.w) | 0;
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= box.w || ny >= box.h) continue;
            const q = ny * box.w + nx;
            if (seen[q]) continue;
            if (data[((box.y + ny) * W + box.x + nx) * 4 + 3] < GHOST) continue;
            seen[q] = 1;
            stack.push(q);
          }
        }
      }
      if (!best || cell.length > best.cell.length) best = { cell, minx, maxx, miny, maxy };
    }
  }
  if (!best) return null;
  const w = best.maxx - best.minx + 1;
  const h = best.maxy - best.miny + 1;
  const c = new Canvas(w, h);
  for (const p of best.cell) {
    const x = p % box.w;
    const y = (p / box.w) | 0;
    const s = ((box.y + y) * W + box.x + x) * 4;
    const d = ((y - best.miny) * w + (x - best.minx)) * 4;
    c.data[d] = data[s];
    c.data[d + 1] = data[s + 1];
    c.data[d + 2] = data[s + 2];
    c.data[d + 3] = data[s + 3];
  }
  return { canvas: c, width: w, height: h };
}

/* ───────────────────────── output ───────────────────────── */

function crop(img, box) {
  const c = new Canvas(box.w, box.h);
  for (let y = 0; y < box.h; y += 1) {
    for (let x = 0; x < box.w; x += 1) {
      const s = ((box.y + y) * img.width + (box.x + x)) * 4;
      const d = (y * box.w + x) * 4;
      c.data[d] = img.data[s];
      c.data[d + 1] = img.data[s + 1];
      c.data[d + 2] = img.data[s + 2];
      c.data[d + 3] = img.data[s + 3];
    }
  }
  return c;
}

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
