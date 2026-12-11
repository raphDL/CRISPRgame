/*
 * Cut the Imperial Russian character sheets into walking cast sheets.
 *
 *   node tools/slice-imperial.mjs
 *
 * Writes nineteen actor sheets into public/assets/third-party/imperial-russia,
 * in the cast's 64 x 96 cell and the engine's row order (down, left, right,
 * up). Supplied on 11 December 2026 with four building and prop sheets that
 * are not cut yet; see that pack's LICENCE.txt.
 *
 * THREE SHEETS, THREE LAYOUTS, CHECKED BY LOOKING
 *
 * The row order of each sheet was read off renders at 4x by which way the
 * nose points, not guessed from the order on the page. They do not agree with
 * each other and none of them is the engine's order:
 *
 *   Officials   one row per man: a large standing pose, then four groups of
 *               six walking poses — front, back, facing RIGHT, facing LEFT.
 *   Family      a block of 4 x 4 per person: rows front, back, LEFT, RIGHT.
 *   Villagers   the same 4 x 4 as the family, eight people along the bottom
 *               half. The top half repeats the family at this smaller size
 *               and is not cut: the Family sheet draws them larger.
 *
 * THIS TOOL RESAMPLES, AND THAT IS A DECISION
 *
 * The Danish cast is copied at 1:1, its adults 68-82 px tall. These sheets
 * draw their adults at about 106 px (Officials) and 93 px (Family), which does
 * not fit the 96 px cell and would stand a head taller than everybody on the
 * quay. Each sheet is therefore area-averaged down by ONE factor for the whole
 * sheet, chosen so its tallest adult comes out at the cast's 78 px, which keeps
 * the people on one sheet in proportion to each other — the boy stays shorter
 * than his father.
 *
 * Downscale only, as STYLE_GUIDE §12 rule 30 says: an upscale invents pixels.
 * That is why the Villagers are copied at 1:1 and come out short — their
 * adults are 56-60 px, a quarter shorter than the cast, and enlarging them
 * would turn soft illustration into mush. A full-size copy of that sheet is the
 * fix; the reduced copy is all this project was given.
 *
 * WHAT ELSE IS DIFFERENT FROM tools/slice-characters.mjs
 *
 * - Touching poses. Several neighbours on these sheets share a pixel or two,
 *   so a gap-only detector finds 24 poses where there are 25. `split()` asks
 *   for an exact count and cuts the widest run at its thinnest column until it
 *   has it; a wrong count still stops the tool.
 * - The Officials give one standing pose, facing the viewer, drawn bigger than
 *   their walk. It becomes column 0 of the down row, scaled to the walk's
 *   height. The other three rows have no standing pose, so their column 0 is
 *   the walking pose with its feet closest together (the narrowest one). That
 *   is a choice made here and is printed when the tool runs.
 * - The Family and Villagers draw four poses per facing and no standing
 *   pose at all. Their sheets are FIVE columns: the four walking poses in
 *   columns 1-4, and in column 0 a copy of the narrowest of them, to stand on.
 *   That is the seven-column cast's shape with a shorter cycle, so the engine
 *   needs no third rule — see actorFrames() in src/game/systems/motion.ts.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, Canvas } from './png.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const REF = join(root, 'docs/references');
const OUT = join(root, 'public/assets/third-party/imperial-russia');

const CELL_W = 64;
const CELL_H = 96;
const ALPHA = 40;
/** The cast's adult height on the quay, which the scaled sheets are fitted to. */
const CAST_ADULT = 78;

/** Engine rows: 0 down, 1 left, 2 right, 3 up. */
const DOWN = 0; const LEFT = 1; const RIGHT = 2; const UP = 3;

function load(name) {
  const src = decodePng(readFileSync(join(REF, name)));
  src.drawn = (x, y) => src.data[(y * src.width + x) * 4 + 3] >= ALPHA;
  return src;
}

/** How many drawn pixels in each column (axis 'x') or row ('y') of a box. */
function profile(src, box, axis) {
  const out = [];
  if (axis === 'x') {
    for (let x = box.x0; x <= box.x1; x += 1) {
      let n = 0;
      for (let y = box.y0; y <= box.y1; y += 1) if (src.drawn(x, y)) n += 1;
      out.push(n);
    }
  } else {
    for (let y = box.y0; y <= box.y1; y += 1) {
      let n = 0;
      for (let x = box.x0; x <= box.x1; x += 1) if (src.drawn(x, y)) n += 1;
      out.push(n);
    }
  }
  return out;
}

/**
 * Exactly `n` runs out of a coverage profile.
 *
 * Runs are separated by at least `gap` empty entries; runs shorter than
 * `minRun` are matte and dropped. If that finds too few, the widest run is cut
 * at its thinnest point in its middle half until there are `n`. Too many is an
 * error: the sheet is not what this tool was written for.
 */
function split(prof, n, { gap = 1, minRun = 8, what = 'runs' } = {}) {
  let runs = [];
  let start = -1;
  let blank = 0;
  for (let i = 0; i < prof.length; i += 1) {
    if (prof[i] > 0) {
      if (start < 0) start = i;
      blank = 0;
    } else if (start >= 0) {
      blank += 1;
      if (blank >= gap) {
        const end = i - blank;
        if (end - start + 1 >= minRun) runs.push([start, end]);
        start = -1;
        blank = 0;
      }
    }
  }
  if (start >= 0 && prof.length - start >= minRun) runs.push([start, prof.length - 1]);

  while (runs.length < n && runs.length > 0) {
    let wi = 0;
    runs.forEach((r, i) => { if (r[1] - r[0] > runs[wi][1] - runs[wi][0]) wi = i; });
    const [a, b] = runs[wi];
    const lo = a + Math.floor((b - a) / 4);
    const hi = b - Math.floor((b - a) / 4);
    let cut = lo;
    for (let i = lo; i <= hi; i += 1) if (prof[i] < prof[cut]) cut = i;
    runs.splice(wi, 1, [a, cut - 1], [cut + 1, b]);
  }
  if (runs.length !== n) {
    throw new Error(`found ${runs.length} ${what}, expected ${n}. The sheet has `
      + 'changed; look at it before changing this number.');
  }
  return runs;
}

/**
 * Which drawn pixels in a pose's box belong to the pose.
 *
 * Where two poses touch, the cut between them leaves a toe or a heel of the
 * neighbour inside the box. Those are separate specks, much smaller than the
 * figure: anything under a twentieth of the largest connected piece is
 * dropped. A figure's own detached bits (a hand, a hat's tip) are bigger
 * than that on every pose of these sheets, checked on the contact sheet.
 */
function ownPixels(src, box) {
  const w = box.x1 - box.x0 + 1; const h = box.y1 - box.y0 + 1;
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (label[y * w + x] >= 0 || !src.drawn(box.x0 + x, box.y0 + y)) continue;
      const id = sizes.length; let n = 0; const stack = [y * w + x];
      label[y * w + x] = id;
      while (stack.length) {
        const i = stack.pop(); n += 1;
        const cx = i % w; const cy = (i - cx) / w;
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (label[j] >= 0 || !src.drawn(box.x0 + nx, box.y0 + ny)) continue;
          label[j] = id; stack.push(j);
        }
      }
      sizes.push(n);
    }
  }
  const keep = Math.max(...sizes) / 20;
  return (x, y) => {
    const l = label[(y - box.y0) * w + (x - box.x0)];
    return l >= 0 && sizes[l] >= keep;
  };
}

/** The tight box of the pose's own pixels inside a box. */
function tight(src, box) {
  const own = ownPixels(src, box);
  let x0 = box.x1; let x1 = box.x0; let y0 = box.y1; let y1 = box.y0;
  for (let y = box.y0; y <= box.y1; y += 1) {
    for (let x = box.x0; x <= box.x1; x += 1) {
      if (!own(x, y)) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, own };
}

/**
 * A pose, area-averaged down by `k` (k <= 1) into a new RGBA buffer.
 *
 * Box filter with fractional coverage, averaged in premultiplied alpha so the
 * transparent matte does not darken the edges. Pixels below ALPHA in the
 * source are matte and count as empty. k === 1 is an exact copy.
 */
function shrink(src, box, k) {
  if (k > 1) throw new Error('upscaling invents pixels — see STYLE_GUIDE §12');
  const w = Math.max(1, Math.round(box.w * k));
  const h = Math.max(1, Math.round(box.h * k));
  const out = new Uint8Array(w * h * 4);
  const sx = box.w / w; const sy = box.h / h;
  for (let y = 0; y < h; y += 1) {
    const fy0 = y * sy; const fy1 = fy0 + sy;
    for (let x = 0; x < w; x += 1) {
      const fx0 = x * sx; const fx1 = fx0 + sx;
      let r = 0; let g = 0; let b = 0; let a = 0; let area = 0;
      for (let py = Math.floor(fy0); py < Math.ceil(fy1); py += 1) {
        const cy = Math.min(fy1, py + 1) - Math.max(fy0, py);
        for (let px = Math.floor(fx0); px < Math.ceil(fx1); px += 1) {
          const cx = Math.min(fx1, px + 1) - Math.max(fx0, px);
          const c = cx * cy;
          area += c;
          const i = ((box.y0 + py) * src.width + box.x0 + px) * 4;
          const al = box.own(box.x0 + px, box.y0 + py) ? src.data[i + 3] / 255 : 0;
          r += src.data[i] * al * c; g += src.data[i + 1] * al * c;
          b += src.data[i + 2] * al * c; a += al * c;
        }
      }
      const o = (y * w + x) * 4;
      const al = a / area;
      if (al * 255 < ALPHA) continue;
      out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a);
      out[o + 2] = Math.round(b / a); out[o + 3] = Math.round(al * 255);
    }
  }
  return { w, h, data: out };
}

/** Sit a pose on the floor of cell (col, row), centred across it. */
function place(sheet, pose, col, row, file) {
  if (pose.w > CELL_W || pose.h > CELL_H) {
    throw new Error(`${file} row ${row} column ${col}: ${pose.w}x${pose.h} does not `
      + `fit the ${CELL_W}x${CELL_H} cell`);
  }
  const ox = col * CELL_W + ((CELL_W - pose.w) >> 1);
  const oy = (row + 1) * CELL_H - pose.h;
  for (let y = 0; y < pose.h; y += 1) {
    for (let x = 0; x < pose.w; x += 1) {
      const s = (y * pose.w + x) * 4;
      if (pose.data[s + 3] === 0) continue;
      const d = ((oy + y) * sheet.w + ox + x) * 4;
      for (let c = 0; c < 4; c += 1) sheet.data[d + c] = pose.data[s + c];
    }
  }
}

const written = [];
function save(sheet, file, what) {
  writeFileSync(join(OUT, file), sheet.toPng());
  written.push(file);
  console.log(`  ${file.padEnd(30)} ${what}`);
}

mkdirSync(OUT, { recursive: true });

/* ---------------------------------------------------------------- Officials */
{
  const src = load('Imperial Russian Officials Character Sheet.png');
  const MEN = [
    { file: 'actor-imp-general.png', what: 'green uniform, peaked cap, gold epaulettes' },
    { file: 'actor-imp-guard.png', what: 'white cap, navy tunic, crossed white belts' },
    { file: 'actor-imp-cossack.png', what: 'tall fur hat, long dark coat' },
    { file: 'actor-imp-officer.png', what: 'red tunic, dark peaked cap' },
    { file: 'actor-imp-scholar.png', what: 'grey hair, glasses, brown frock coat' },
  ];
  /** Groups along a row, left to right, and the engine row each one becomes. */
  const GROUPS = [DOWN, UP, RIGHT, LEFT];
  const all = { x0: 0, y0: 0, x1: src.width - 1, y1: src.height - 1 };
  const bands = split(profile(src, all, 'y'), MEN.length, { gap: 6, what: 'rows of officials' });

  // Every walking pose, measured first, so the scale is fitted to the sheet.
  const people = bands.map(([y0, y1]) => {
    const band = { x0: 0, y0, x1: src.width - 1, y1 };
    const cols = split(profile(src, band, 'x'), 1 + 6 * GROUPS.length,
      { what: `poses in the row at y=${y0}` });
    const boxes = cols.map(([a, b]) => tight(src, { x0: a, y0, x1: b, y1 }));
    return { stand: boxes[0], walk: boxes.slice(1) };
  });
  const tallest = Math.max(...people.flatMap((p) => p.walk.map((b) => b.h)));
  const k = Math.min(1, CAST_ADULT / tallest);
  console.log(`officials   ${MEN.length} x 7 columns, area-averaged x${k.toFixed(3)} `
    + `(tallest walk ${tallest} px -> ${CAST_ADULT})`);

  people.forEach((p, i) => {
    const sheet = new Canvas(7 * CELL_W, 4 * CELL_H);
    GROUPS.forEach((row, g) => {
      const poses = p.walk.slice(g * 6, g * 6 + 6);
      poses.forEach((box, j) => place(sheet, shrink(src, box, k), j + 1, row, MEN[i].file));
      if (row === DOWN) {
        // The standing pose is drawn larger than the walk: bring it to the
        // walk's median height, then to the cast's.
        const hs = poses.map((b) => b.h).sort((a, b) => a - b);
        const median = hs[hs.length >> 1];
        place(sheet, shrink(src, p.stand, k * (median / p.stand.h)), 0, row, MEN[i].file);
      } else {
        let n = 0;
        poses.forEach((b, j) => { if (b.w < poses[n].w) n = j; });
        place(sheet, shrink(src, poses[n], k), 0, row, MEN[i].file);
      }
    });
    save(sheet, MEN[i].file, MEN[i].what);
  });
  console.log('  column 0: down row = the sheet’s standing pose; left, right and '
    + 'up = the narrowest walking pose (the sheet draws no standing pose there)');
}

/** A sheet of 4 x 4 blocks: rows front, back, left, right on the page. */
function fourByFour(src, blocks, people, label) {
  const PAGE_ROWS = [DOWN, UP, LEFT, RIGHT];
  const cut = blocks.map((block) => {
    const rows = split(profile(src, block, 'y'), 4, { what: `rows in ${label} block` });
    return rows.map(([a, b]) => {
      const band = { x0: block.x0, y0: block.y0 + a, x1: block.x1, y1: block.y0 + b };
      const cols = split(profile(src, band, 'x'), 4 * block.people,
        { what: `poses in a ${label} row` });
      return cols.map(([c, d]) => tight(src, {
        x0: block.x0 + c, y0: band.y0, x1: block.x0 + d, y1: band.y1,
      }));
    });
  });
  // Flatten to one entry per person: rows[pageRow][pose].
  const persons = [];
  cut.forEach((rows, bi) => {
    for (let p = 0; p < blocks[bi].people; p += 1) {
      persons.push(rows.map((r) => r.slice(p * 4, p * 4 + 4)));
    }
  });
  if (persons.length !== people.length) {
    throw new Error(`${label}: found ${persons.length} people, expected ${people.length}`);
  }
  const tallest = Math.max(...persons.flat(2).map((b) => b.h));
  const k = Math.min(1, CAST_ADULT / tallest);
  console.log(`${label.padEnd(11)} ${people.filter((p) => p.file).length} x 5 columns, `
    + (k < 1 ? `area-averaged x${k.toFixed(3)} (tallest ${tallest} px -> ${CAST_ADULT})`
      : `copied 1:1 (tallest ${tallest} px; NOT enlarged, see the header)`));
  persons.forEach((rows, i) => {
    if (!people[i].file) return;
    const sheet = new Canvas(5 * CELL_W, 4 * CELL_H);
    rows.forEach((poses, pageRow) => {
      poses.forEach((box, j) => place(sheet, shrink(src, box, k), j + 1, PAGE_ROWS[pageRow],
        people[i].file));
      let n = 0;
      poses.forEach((b, j) => { if (b.w < poses[n].w) n = j; });
      place(sheet, shrink(src, poses[n], k), 0, PAGE_ROWS[pageRow], people[i].file);
    });
    save(sheet, people[i].file, people[i].what);
  });
}

/* ------------------------------------------------------------------- Family */
{
  const src = load('Imperial Russian Family Character Sheet.png');
  const top = { y0: 0, y1: 429 };
  const bottom = { y0: 430, y1: src.height - 1 };
  const blocks = [];
  for (const half of [top, bottom]) {
    const box = { x0: 0, x1: src.width - 1, ...half };
    for (const [a, b] of split(profile(src, box, 'x'), half === top ? 3 : 4,
      { gap: 20, what: 'family blocks' })) {
      const t = tight(src, { ...box, x0: a, x1: b });
      blocks.push({ x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1, people: 1 });
    }
  }
  fourByFour(src, blocks, [
    { file: 'actor-imp-epaulettes.png', what: 'bearded man, navy uniform, gold epaulettes' },
    { file: 'actor-imp-tiara.png', what: 'tiara, cream gown, lilac sash' },
    { file: 'actor-imp-girl-bow.png', what: 'girl, large white bow, blue sash' },
    { file: 'actor-imp-girl-lilac.png', what: 'girl, white headband, lilac sash' },
    { file: 'actor-imp-girl-pink.png', what: 'girl, pink bow and sash' },
    { file: 'actor-imp-girl-bows.png', what: 'girl, two white bows, pale blue sash' },
    { file: 'actor-imp-sailor-boy.png', what: 'boy, sailor collar, navy shorts' },
  ], 'family');
}

/* ---------------------------------------------------------------- Villagers */
{
  const src = load('Imperial Russian Villagers Character Sheet.png');
  // The bottom half only; the top half is the family again, smaller.
  const t = tight(src, { x0: 0, x1: src.width - 1, y0: 340, y1: src.height - 1 });
  fourByFour(src, [{ ...t, people: 8 }], [
    // The sailor boy again, at this sheet's size: the Family sheet's is larger.
    { file: null, what: 'boy, sailor collar' },
    { file: 'actor-imp-satchel.png', what: 'beard, glasses, cream coat, satchel' },
    { file: 'actor-imp-peasant.png', what: 'flat cap, beard, belted smock' },
    { file: 'actor-imp-headscarf.png', what: 'pink headscarf, cream apron' },
    { file: 'actor-imp-maid.png', what: 'white cap, dark dress, white apron' },
    { file: 'actor-imp-merchant.png', what: 'fur hat, beard, long red coat' },
    { file: 'actor-imp-soldier.png', what: 'green tunic, red-banded cap, white belts' },
    { file: 'actor-imp-shawl.png', what: 'grey hair, brown fringed shawl' },
  ], 'villagers');
}

console.log(`\n${written.length} sheets written to ${OUT.slice(root.length + 1)}`);
