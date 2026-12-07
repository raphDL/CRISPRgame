/*
 * An isolated comparison: generated stencil boundaries against the authored
 * border pieces on the supplied sheet.
 *
 *   node tools/compare-terrain.mjs
 *
 * Writes docs/shots/terrain-boundaries.png. It CHANGES NOTHING: no asset is
 * rewritten, no material is touched, and the game draws exactly what it drew
 * before. It exists so that a decision about art direction can be made by
 * looking rather than by reading a description of the problem — AGENTS.md §8
 * says the instructor decides art direction, and this is the thing to decide
 * from.
 *
 * WHAT THE TWO PANELS ARE
 *
 * LEFT — what ships today. A coastline composed by the game's own terrain
 * system: `buildTerrain` from src/game/systems/terrain.ts, the quay's own
 * MATERIALS legend, and the quay's tileset. The fringes are the generated
 * stencils described in STYLE_GUIDE §14: one re-usable set of twenty binary
 * masks, with each material's own texture cut through them.
 *
 * RIGHT — what the supplied sheet offers instead. The source artwork, at the
 * same cell pitch, uncut: a material's 3 x 3 patch inside its own hand-drawn
 * ragged border, with the loose border strips and corner pieces that were
 * never wired in. Shown as it is on the sheet rather than assembled, because
 * assembling it is precisely the work that has not been approved: there is no
 * pixel grid, the pieces are sized to no cell, and there is no bottom strip,
 * so a sixteen-mask set has to be composed from flips and overlays and then
 * judged by eye per material. See tools/slice-coast.mjs.
 *
 * The honest summary of the difference: the stencils give a boundary whose
 * shape has nothing to do with the grid but whose SHAPE REPEATS along a long
 * straight run, because there are twenty of them. The authored pieces do not
 * repeat in the same way and carry drawn detail — tufts, pebbles, a lip of
 * turf — that a stencil cut cannot invent. The cost is the assembly above.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, Canvas } from './png.mjs';
import { buildTerrain } from '../src/game/systems/terrain.ts';
import { MATERIALS } from '../src/content/quay-scene.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const TILESET = join(root, 'public/assets/third-party/danish-harbour/quay-tiles.png');
const SHEET = join(root, 'docs/references/Danish Coastal Village Terrain Tileset.png');
const OUT = join(root, 'docs/shots/terrain-boundaries.png');

const TILE = 64;
const COLUMNS = 8;

/* ───────────────────────── a little drawing ───────────────────────── */

/** Source-over, which `Canvas.blit` does not do: a fringe has soft edges. */
function over(dst, src, sx, sy, sw, sh, dx, dy) {
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const px = sx + x;
      const py = sy + y;
      if (px < 0 || py < 0 || px >= src.width || py >= src.height) continue;
      const tx = dx + x;
      const ty = dy + y;
      if (tx < 0 || ty < 0 || tx >= dst.w || ty >= dst.h) continue;
      const s = (py * src.width + px) * 4;
      const a = src.data[s + 3] / 255;
      if (a === 0) continue;
      const o = (ty * dst.w + tx) * 4;
      const da = dst.data[o + 3] / 255;
      const oa = a + da * (1 - a);
      for (let c = 0; c < 3; c += 1) {
        dst.data[o + c] = Math.round(
          (src.data[s + c] * a + dst.data[o + c] * da * (1 - a)) / oa,
        );
      }
      dst.data[o + 3] = Math.round(oa * 255);
    }
  }
}

/**
 * Area-average a rectangle of a decoded PNG into a canvas of a given size.
 *
 * Pixels under `FRINGE` alpha are dropped rather than averaged, the same
 * de-fringe the slicers do: this sheet carries a halo of near-transparent
 * green, yellow and red around every cut-out piece, and averaging it in paints
 * a garish outline that is an artefact of the file rather than of the artwork.
 * Showing that outline here would be arguing against the authored pieces with a
 * defect nobody would ever ship.
 */
const FRINGE = 40;

function downscale(src, box, w, h) {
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
          if (src.data[s + 3] < FRINGE) continue;
          r += src.data[s]; g += src.data[s + 1]; b += src.data[s + 2]; a += src.data[s + 3];
          n += 1;
        }
      }
      const d = (ty * w + tx) * 4;
      if (!n) continue;
      c.data[d] = Math.round(r / n);
      c.data[d + 1] = Math.round(g / n);
      c.data[d + 2] = Math.round(b / n);
      c.data[d + 3] = Math.round(a / n);
    }
  }
  return c;
}

/* ───────────────────────── the left panel ─────────────────────────
 *
 * A bay: water, foam, sand, cobble and grass, arranged so that every kind of
 * boundary the stencils produce is in the picture at least twice — which is the
 * point, since the complaint about them is that they repeat.
 */
const SCENE = [
  'ggggggggggcccc',
  'ggggggggccccccc'.slice(0, 14),
  'ggggggggcccccc',
  'gggggsssscccccc'.slice(0, 14),
  'ggsssssssssccc',
  'gsssffffsssscc',
  'ssffwwwwffssss',
  'sffwwwwwwwffss',
  'ffwwwwwwwwwwff',
  'wwwwwwwwwwwwww',
];

function shipped() {
  const sheet = decodePng(readFileSync(TILESET));
  const grid = buildTerrain(SCENE, MATERIALS, (name) => {
    throw new Error(`the quay's legend should give frames, not the name "${name}"`);
  });
  const w = SCENE[0].length;
  const h = SCENE.length;
  const out = new Canvas(w * TILE, h * TILE);
  const blit = (frame, x, y) => {
    if (frame < 0) return;
    over(
      out, sheet,
      (frame % COLUMNS) * TILE, Math.floor(frame / COLUMNS) * TILE, TILE, TILE,
      x * TILE, y * TILE,
    );
  };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) blit(grid.cells[y][x].base, x, y);
  // Fringes in a second pass, exactly as the game and the editor do it: a
  // fringe belongs to the material spilling IN, so it lands on a neighbour that
  // may not have been drawn yet.
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      for (const o of grid.cells[y][x].overlays) blit(o, x, y);
    }
  }
  return out;
}

/* ───────────────────────── the right panel ─────────────────────────
 *
 * Two regions of the source sheet, cut at the pitch that makes one patch cell
 * 64 px, so the two panels are at the same scale and the comparison is of the
 * artwork rather than of the zoom.
 *
 * The boxes are the grass and sand patches from slice-coast.mjs, widened to
 * take in the loose strips and corner pieces drawn beside them. They are
 * coordinates into the master sheet and they move if the sheet is ever
 * replaced; the tool prints what it took so a wrong box is visible rather than
 * silent.
 */
const REGIONS = [
  // name, x, y, w, h, source pixels per cell
  ['grass, with its border strips', 10, 8, 560, 230, 80],
  ['sand, with its border strips', 10, 636, 540, 176, 68],
];

function authored() {
  const src = decodePng(readFileSync(SHEET));
  const panels = REGIONS.map(([name, x, y, w, h, pitch]) => {
    const k = TILE / pitch;
    const c = downscale(src, { x, y, w, h }, Math.round(w * k), Math.round(h * k));
    console.log(`  took ${name}: ${w}x${h} at ${pitch} px per cell -> ${c.w}x${c.h}`);
    return c;
  });
  const w = Math.max(...panels.map((p) => p.w));
  const gap = 16;
  const h = panels.reduce((n, p) => n + p.h, 0) + gap * (panels.length - 1);
  const out = new Canvas(w, h);
  let y = 0;
  for (const p of panels) {
    out.blit(p, 0, y);
    y += p.h + gap;
  }
  return out;
}

/* ───────────────────────── side by side ───────────────────────── */

console.log('composing the comparison');
const left = shipped();
const right = authored();

const PAD = 24;
const GAP = 32;
const w = PAD * 2 + GAP + left.w + right.w;
const h = PAD * 2 + Math.max(left.h, right.h);
const out = new Canvas(w, h);
out.rect(0, 0, w, h, '#10151C');
out.blit(left, PAD, PAD);
out.blit(right, PAD + left.w + GAP, PAD);
// A hairline between the panels, because without one the eye reads the two as
// one wide picture and compares the wrong things.
out.rect(PAD + left.w + GAP / 2, PAD, 1, Math.max(left.h, right.h), '#2A3340');

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out.toPng());
console.log(`wrote ${OUT} (${w} x ${h})`);
console.log('LEFT: the generated stencil boundaries, as shipped.');
console.log('RIGHT: the authored border pieces on the sheet, uncut and unused.');
