/*
 * Cut the village character sheet into walking cast sheets.
 *
 *   node tools/slice-characters.mjs
 *
 * Writes seven 4 x 7 actor sheets into the danish-harbour pack. They replace
 * six of the nine characters tools/slice-terrain.mjs used to cut, and add one
 * the older sheet did not have.
 *
 * WHY THERE IS A SECOND CHARACTER TOOL
 *
 * The first supplied sheet gave THREE poses per facing. Three poses is not a
 * walk: the engine had to ping-pong them (0,1,2,1,1,1) and the result reads as
 * a stutter, with the same contact pose doing duty for both halves of a stride
 * and three of the six frames standing still. This sheet gives SEVEN poses per
 * facing — one standing, six walking — which is a real cycle, so the fix is
 * artwork rather than cleverness.
 *
 * `docs/references/Danish Village Character Sprite Sheet.png`, supplied on
 * 7 December 2026 by the same author as the other sheets, laid out as seven
 * blocks of four rows (down, left, right, up) by seven columns (stand, then
 * six walk poses). The row order is the engine's own order, checked by
 * rendering the rows at 4x and looking at which way the nose points — the
 * first pass at the OTHER sheet guessed it from the row order and shipped a
 * woman who faced the way she had just come from.
 *
 * NOTHING IS RESAMPLED. The poses are 45-53 px wide and 68-82 tall and are
 * copied at 1:1 into the cast's existing 64 x 96 cell, so this sheet's people
 * stand exactly as tall as the three who still come from the older one.
 *
 * ALIGNMENT. Each pose is centred on its own bounding box and sat on the floor
 * of its cell. Measured across a row, the bounding-box centres of the seven
 * poses vary by one to two pixels and the tops by at most two: the artist drew
 * them on a consistent grid, so centring cannot introduce a sway that is not
 * in the drawing. The feet are what the eye tracks and they are planted.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, Canvas } from './png.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const SOURCE = join(root, 'docs/references/Danish Village Character Sprite Sheet.png');
const OUT = join(root, 'public/assets/third-party/danish-harbour');

/** The cast's cell, shared with the three characters slice-terrain.mjs still cuts. */
const CELL_W = 64;
const CELL_H = 96;
/** Below this a pixel is matte, not drawing. The same figure every slicer uses. */
const ALPHA = 40;
/*
 * Blocks are separated by far more empty space than poses are — but not as
 * much as you would guess from looking. The widest gap between two rows of the
 * SAME character is 9 px; the narrowest between two blocks is 38, where the
 * middle band of characters nearly touches the bottom one. 24 is the middle of
 * that, and the detector's count check is what catches it if a future sheet is
 * laid out tighter.
 */
const BLOCK_GAP = 24;
const POSE_GAP = 3;
/** Narrower than this and it is a speck of matte, not a person. */
const MIN_RUN = 8;

const ROWS = 4;     // down, left, right, up
const POSES = 7;    // stand, then six walk poses

/**
 * Left to right, top to bottom. Named for what they are WEARING, not for a
 * job: the sheet does not say who these people are, and a name like "midwife"
 * baked into a filename is a casting decision the artwork did not make. Who
 * somebody IS lives in src/content/npcs.ts.
 *
 * Six of the seven replace a character of the same description from the older
 * sheet and keep that character's filename, so every map, every placed
 * villager and the quay's own player get the better walk without a single
 * content file changing.
 *
 * `braids` is new. The older sheet's girl in the blue dress wore a straw hat
 * and this one does not, so she is not the same character and must not take
 * that file: `actor-folk-strawhat` is still the girl in the straw hat, cut
 * from the older sheet, and still has three poses.
 */
const CAST = [
  { file: 'actor-folk-skipper.png', what: 'navy cap, white beard, pea jacket' },
  { file: 'quay-actor.png', what: 'white coif, brown dress, cream apron' },
  { file: 'actor-folk-lad.png', what: 'brown flat cap, beard, waistcoat' },
  { file: 'actor-folk-goodwife.png', what: 'blonde hair, red shawl, cream apron' },
  { file: 'actor-folk-boy.png', what: 'child, grey flat cap, braces' },
  { file: 'actor-folk-braids.png', what: 'blonde braids, blue dress, cream apron' },
  { file: 'actor-folk-coat.png', what: 'glasses, hair up, white laboratory coat' },
];

/*
 * TWO FRAMES OF THE SUPPLIED SHEET ARE DRAWN WRONG, and are repaired here by
 * copying another frame of the same character, mirrored. Both are reported in
 * the tool's output every time it runs, so the repair is visible rather than a
 * secret the pipeline keeps; deleting an entry puts the sheet's own pixels
 * back. They are the only two, found by rendering all 196 poses and looking.
 *
 *   quay-actor, facing right, pose 4 — drawn in TROUSERS, with no apron. It is
 *     the boy's costume on her body, one frame out of twenty-eight. Replaced
 *     with her own left-facing pose 4, mirrored.
 *   quay-actor, facing up, pose 1 — a back view wearing a FRONT apron, which
 *     flashes white once per stride as you walk away. Replaced with her
 *     back-facing pose 4, mirrored: in a six-frame cycle 1 and 4 are the two
 *     contact poses, so the mirror is the pose that belongs there.
 *
 * Mirroring is not new artwork: it is the supplied pixels, reversed, which is
 * how most sprite sheets get their second side anyway.
 */
const REPAIRS = [
  {
    file: 'quay-actor.png', row: 2, pose: 4, from: { row: 1, pose: 4 },
    why: 'the sheet draws her in the boy\u2019s trousers here',
  },
  {
    file: 'quay-actor.png', row: 3, pose: 1, from: { row: 3, pose: 4 },
    why: 'the sheet gives this back view a front apron, which flashes',
  },
];

const src = decodePng(readFileSync(SOURCE));
const drawn = (x, y) => src.data[(y * src.width + x) * 4 + 3] >= ALPHA;

/**
 * Runs of drawn pixels along one axis, separated by at least `gap` empty ones.
 *
 * `gap` is what tells a block from a pose and a pose from its neighbour: the
 * blocks on this sheet are 90 px apart and the poses inside one are touching
 * in places, so one threshold cannot do both jobs.
 */
function runs(from, to, gap, test) {
  const out = [];
  let start = -1;
  let blank = 0;
  for (let i = from; i <= to; i += 1) {
    if (test(i)) {
      if (start < 0) start = i;
      blank = 0;
    } else if (start >= 0) {
      blank += 1;
      if (blank >= gap) {
        const end = i - blank;
        if (end - start + 1 >= MIN_RUN) out.push([start, end]);
        start = -1;
        blank = 0;
      }
    }
  }
  if (start >= 0 && to - start + 1 >= MIN_RUN) out.push([start, to]);
  return out;
}

const anyInColumn = (x, y0, y1) => {
  for (let y = y0; y <= y1; y += 1) if (drawn(x, y)) return true;
  return false;
};
const anyInRow = (y, x0, x1) => {
  for (let x = x0; x <= x1; x += 1) if (drawn(x, y)) return true;
  return false;
};

/*
 * The blocks are FOUND rather than listed. Seven blocks of four rows of seven
 * poses is 196 rectangles, and a table of 196 numbers has no way of noticing
 * that the sheet changed. A detector that insists on exactly 7 x 4 x 7 stops
 * with a message instead of quietly cutting somebody in half.
 */
const blockRows = runs(0, src.height - 1, BLOCK_GAP, (y) => anyInRow(y, 0, src.width - 1));
const blocks = [];
for (const [y0, y1] of blockRows) {
  for (const [x0, x1] of runs(0, src.width - 1, BLOCK_GAP, (x) => anyInColumn(x, y0, y1))) {
    blocks.push({ x0, x1, y0, y1 });
  }
}
if (blocks.length !== CAST.length) {
  throw new Error(`found ${blocks.length} character blocks, expected ${CAST.length}. `
    + 'The sheet has changed; look at it before changing this number.');
}

mkdirSync(OUT, { recursive: true });
console.log(`characters  ${CAST.length} x ${CELL_W}x${CELL_H}, `
  + `${POSES} columns, ${ROWS} rows (down, left, right, up)`);

blocks.forEach((block, person) => {
  const who = CAST[person];
  const bands = runs(block.y0, block.y1, POSE_GAP, (y) => anyInRow(y, block.x0, block.x1));
  if (bands.length !== ROWS) {
    throw new Error(`${who.file}: found ${bands.length} rows, expected ${ROWS}`);
  }

  const sheet = new Canvas(POSES * CELL_W, ROWS * CELL_H);
  bands.forEach(([by0, by1], row) => {
    const columns = runs(block.x0, block.x1, POSE_GAP,
      (x) => anyInColumn(x, by0, by1));
    if (columns.length !== POSES) {
      throw new Error(`${who.file} row ${row}: found ${columns.length} poses, `
        + `expected ${POSES}`);
    }
    columns.forEach(([cx0, cx1], pose) => {
      // The pose's own bounding box, not the detector's run: the run is the
      // width of the drawing but says nothing about where it starts vertically.
      let top = by1; let bottom = by0; let left = cx1; let right = cx0;
      for (let y = by0; y <= by1; y += 1) {
        for (let x = cx0; x <= cx1; x += 1) {
          if (!drawn(x, y)) continue;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
      const w = right - left + 1;
      const h = bottom - top + 1;
      if (w > CELL_W || h > CELL_H) {
        throw new Error(`${who.file} row ${row} pose ${pose}: ${w}x${h} does not `
          + `fit the ${CELL_W}x${CELL_H} cell. Scaling the cast is a decision, `
          + 'not a slicing detail — see STYLE_GUIDE §12.');
      }
      const ox = pose * CELL_W + ((CELL_W - w) >> 1);
      const oy = (row + 1) * CELL_H - h;
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const s = ((top + y) * src.width + left + x) * 4;
          if (src.data[s + 3] < ALPHA) continue;
          const d = ((oy + y) * sheet.w + ox + x) * 4;
          sheet.data[d] = src.data[s];
          sheet.data[d + 1] = src.data[s + 1];
          sheet.data[d + 2] = src.data[s + 2];
          sheet.data[d + 3] = src.data[s + 3];
        }
      }
    });
  });

  for (const fix of REPAIRS.filter((r) => r.file === who.file)) {
    const copy = new Uint8Array(CELL_W * CELL_H * 4);
    for (let y = 0; y < CELL_H; y += 1) {
      for (let x = 0; x < CELL_W; x += 1) {
        const s = ((fix.from.row * CELL_H + y) * sheet.w
          + fix.from.pose * CELL_W + (CELL_W - 1 - x)) * 4;
        const d = (y * CELL_W + x) * 4;
        for (let c = 0; c < 4; c += 1) copy[d + c] = sheet.data[s + c];
      }
    }
    for (let y = 0; y < CELL_H; y += 1) {
      for (let x = 0; x < CELL_W; x += 1) {
        const s = (y * CELL_W + x) * 4;
        const d = ((fix.row * CELL_H + y) * sheet.w + fix.pose * CELL_W + x) * 4;
        for (let c = 0; c < 4; c += 1) sheet.data[d + c] = copy[s + c];
      }
    }
    console.log(`  REPAIR ${who.file} row ${fix.row} pose ${fix.pose} <- row `
      + `${fix.from.row} pose ${fix.from.pose} mirrored: ${fix.why}`);
  }

  writeFileSync(join(OUT, who.file), sheet.toPng());
  console.log(`  ${who.file.padEnd(28)} ${who.what}`);
});

console.log('\nFrame layout per row: 0 standing, 1-6 the walk cycle.');
console.log('The engine reads that from `columns` in the manifest — see');
console.log('actorFrames() in src/game/systems/motion.ts.');
