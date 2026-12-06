/*
 * The tileset.
 *
 * 16 × 16 tiles on one sheet, 8 columns wide. Every tile is drawn here in code and
 * written out as an ordinary PNG, so public/assets/tiles.png can be opened in Aseprite
 * and painted over without touching a line of game logic. The tile *indices* are the
 * contract — see TILES below and src/content/tiles.ts, which must agree.
 *
 * Water, hearth-smoke and foliage have several frames; they are laid out on consecutive
 * indices so the animation is `start .. start + frames - 1`.
 */

import { Canvas, mix, rng } from './png.mjs';

export const T = 16;        // tile size
export const COLS = 8;

// Kept in step with src/content/palette.ts by tools/check-palette.mjs.
const C = {
  soil: '#4A3B2E', soilDark: '#3A2E24', soilLit: '#5C4A39', mud: '#564433',
  cobble: '#6B6256', cobbleDark: '#564E45', cobbleLit: '#7E7466',
  grass: '#4E5A33', grassDark: '#3C4728', grassLit: '#626E3E',
  leaf: '#3E4F2E', leafLit: '#55683C', trunk: '#453527',
  thatch: '#8A6F42', thatchDark: '#6B5433', thatchLit: '#A4874F',
  plaster: '#9A8C72', plasterDark: '#7A6E59', plasterLit: '#B5A687',
  timber: '#4C3A2A', timberDark: '#3A2C20',
  stone: '#756E62', stoneDark: '#5A544A',
  water: '#3C5059', waterDark: '#2E3E46', waterLit: '#4E6670',
  smoke: '#8E8A80', ash: '#6E6A62',
  night: '#101A2A', lamp: '#E0A94E', lampPale: '#F2D28C', shadow: '#1C1710',
};

/* ───────────────────────── individual tiles ─────────────────────────
 *
 * Each painter gets a fresh 16×16 canvas. `seed` is fixed per tile so the grass has
 * the same blades every build; a tileset that changes between runs is unreviewable.
 */

function grass(variant = 0) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.grass);
  const r = rng(1000 + variant);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    c.px(x, y, r() > 0.5 ? C.grassDark : C.grassLit);
  }
  // a few blades, which is what stops it reading as noise
  for (let i = 0; i < 4 + variant; i += 1) {
    const x = Math.floor(r() * (T - 2)) + 1;
    const y = Math.floor(r() * (T - 4)) + 2;
    c.vline(x, y, 2, C.grassLit);
    c.px(x + 1, y + 1, C.grassDark);
  }
  return c;
}

function soil() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.soil);
  const r = rng(2001);
  for (let i = 0; i < 30; i += 1) {
    c.px(Math.floor(r() * T), Math.floor(r() * T), r() > 0.5 ? C.soilDark : C.soilLit);
  }
  return c;
}

function cobble() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.cobbleDark);
  // Four rows of staggered stones. Staggering matters: a straight grid reads as tiling.
  const r = rng(3002);
  for (let row = 0; row < 4; row += 1) {
    const offset = row % 2 ? 2 : 0;
    for (let col = -1; col < 4; col += 1) {
      const x = col * 4 + offset;
      const y = row * 4;
      const tone = r() > 0.6 ? C.cobbleLit : C.cobble;
      c.rect(x, y, 3, 3, tone);
      c.hline(x, y, 3, mix(tone, '#ffffff', 0.18));
    }
  }
  return c;
}

/** The sea wall / quay edge, which is also what the water laps against. */
function stoneWall() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.stoneDark);
  for (let row = 0; row < 4; row += 1) {
    const offset = row % 2 ? 3 : 0;
    for (let col = -1; col < 5; col += 1) {
      const x = col * 6 + offset;
      c.rect(x, row * 4, 5, 3, C.stone);
      c.hline(x, row * 4, 5, mix(C.stone, '#ffffff', 0.2));
    }
  }
  return c;
}

/** Water, `frame` of 4. The highlights travel; the base does not. */
function water(frame) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.water);
  // two bands of swell
  for (let y = 0; y < T; y += 1) {
    const k = Math.sin((y + frame * 1.6) * 0.8);
    if (k > 0.55) c.hline(0, y, T, C.waterLit);
    else if (k < -0.6) c.hline(0, y, T, C.waterDark);
  }
  // glints, moving across
  const r = rng(4000 + frame);
  for (let i = 0; i < 5; i += 1) {
    const x = (Math.floor(r() * T) + frame * 3) % T;
    const y = Math.floor(r() * T);
    c.hline(x, y, 2, mix(C.waterLit, '#ffffff', 0.35));
  }
  return c;
}

/** Where water meets land: water on top, a wet lip of sand at the bottom. */
function shore(frame) {
  const c = water(frame);
  c.rect(0, 11, T, 5, C.mud);
  c.hline(0, 11, T, mix(C.waterLit, C.mud, 0.5));
  const r = rng(4500 + frame);
  for (let i = 0; i < 8; i += 1) c.px(Math.floor(r() * T), 12 + Math.floor(r() * 4), C.soilDark);
  return c;
}

function plasterWall() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.plaster);
  c.hline(0, 0, T, C.plasterLit);
  c.hline(0, T - 1, T, C.plasterDark);
  const r = rng(5003);
  for (let i = 0; i < 14; i += 1) {
    c.px(Math.floor(r() * T), Math.floor(r() * T), r() > 0.5 ? C.plasterDark : C.plasterLit);
  }
  return c;
}

/** Half-timbered wall: the village's signature surface. */
function timberWall() {
  const c = plasterWall();
  c.vline(1, 0, T, C.timber);
  c.vline(T - 2, 0, T, C.timber);
  c.hline(0, 0, T, C.timber);
  c.hline(0, T - 1, T, C.timber);
  // a diagonal brace
  for (let i = 0; i < T; i += 1) c.px(2 + i * 0.75, i, C.timberDark);
  return c;
}

function window_(lit) {
  const c = timberWall();
  c.rect(4, 4, 8, 8, lit ? C.lamp : '#24282C');
  if (lit) {
    c.rect(5, 5, 6, 6, C.lampPale);
    c.rect(6, 7, 2, 4, mix(C.lamp, C.shadow, 0.4));   // someone at the window
  }
  c.frame(3, 3, 10, 10, C.timberDark);
  c.vline(8, 4, 8, C.timberDark);
  c.hline(4, 8, 8, C.timberDark);
  return c;
}

function door() {
  const c = timberWall();
  c.rect(4, 3, 8, 13, C.timberDark);
  c.rect(5, 4, 6, 12, mix(C.timber, C.thatch, 0.25));
  for (let x = 5; x < 11; x += 2) c.vline(x, 4, 12, C.timberDark);
  c.px(10, 10, C.lampPale);      // the latch
  return c;
}

function thatchRoof(edge) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.thatch);
  const r = rng(6004);
  // Strands run DOWN the slope, not across it. Horizontal banding made the roof read
  // as decking laid flat — the direction of the texture is the whole difference
  // between thatch and a floor.
  for (let x = 0; x < T; x += 2) {
    c.vline(x, 0, T, C.thatchDark);
    c.vline(x + 1, 0, T, C.thatch);
  }
  for (let i = 0; i < 22; i += 1) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    c.vline(x, y, 2 + Math.floor(r() * 3), r() > 0.45 ? C.thatchLit : C.thatchDark);
  }
  // A couple of darker courses across, where the bundles are tied down.
  c.hline(0, 5, T, C.thatchDark + 'aa');
  c.hline(0, 11, T, C.thatchDark + 'aa');
  if (edge) {
    // the ragged overhanging lip, and the shadow it throws on the wall below
    for (let x = 0; x < T; x += 1) {
      const d = (x * 7919) % 3;
      c.vline(x, T - 4, 2 + d, C.thatchLit);
    }
    c.rect(0, T - 2, T, 2, C.shadow + 'bb');
  }
  return c;
}

function roofRidge() {
  const c = thatchRoof(false);
  c.rect(0, 0, T, 3, C.thatchLit);
  c.hline(0, 0, T, mix(C.thatchLit, '#ffffff', 0.25));
  return c;
}

function tree(frame) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.grass);
  const r = rng(7005);
  for (let i = 0; i < 18; i += 1) c.px(Math.floor(r() * T), Math.floor(r() * T), C.grassDark);
  c.rect(7, 10, 3, 6, C.trunk);
  // The canopy breathes by one pixel. More than that and a tree looks like it is waving.
  const sway = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  c.disc(8 + sway, 7, 5, C.leaf);
  c.disc(6 + sway, 5, 3, C.leafLit);
  c.disc(11 + sway, 8, 3, C.leafLit);
  const r2 = rng(7105 + frame);
  for (let i = 0; i < 10; i += 1) {
    c.px(3 + Math.floor(r2() * 11) + sway, 2 + Math.floor(r2() * 10), C.leafLit);
  }
  return c;
}

function bush(frame) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.grass);
  const sway = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  c.disc(8, 10, 4, C.leaf);
  c.disc(6 + sway, 8, 3, C.leafLit);
  c.disc(10 + sway, 9, 2, C.leafLit);
  return c;
}

/** Hearth smoke, drifting up and thinning. Drawn on transparent, laid over a roof. */
function smoke(frame) {
  const c = new Canvas(T, T);
  const r = rng(8006);
  for (let i = 0; i < 5; i += 1) {
    const age = ((frame / 4) + i / 5) % 1;
    const y = 14 - age * 13;
    const x = 8 + Math.sin(age * 6 + i) * 3;
    const s = 1 + Math.round(age * 3);
    const a = Math.round((1 - age) * 150).toString(16).padStart(2, '0');
    c.rect(x - s / 2, y, s, s, C.smoke + a);
    if (r() > 0.7) c.px(x + 2, y - 1, C.ash + a);
  }
  return c;
}

/** A candle flame in a window or on a table. Transparent background. */
function candle(frame) {
  const c = new Canvas(T, T);
  c.rect(7, 9, 2, 6, '#E8E0C8');          // the stick
  c.rect(7, 14, 2, 2, C.stoneDark);        // the holder
  const tall = frame % 2 === 0;
  c.px(7, tall ? 6 : 7, C.lampPale);
  c.rect(7, tall ? 7 : 8, 2, tall ? 2 : 1, C.lamp);
  c.px(8, tall ? 6 : 7, C.lampPale);
  return c;
}

function fence() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.grass);
  c.rect(0, 6, T, 2, C.timber);
  c.rect(0, 11, T, 2, C.timber);
  c.rect(3, 3, 2, 12, C.timberDark);
  c.rect(11, 3, 2, 12, C.timberDark);
  return c;
}

function well() {
  const c = cobble();
  c.disc(8, 9, 6, C.stoneDark);
  c.disc(8, 9, 5, C.stone);
  c.disc(8, 9, 3, '#15191C');
  c.rect(2, 2, 2, 8, C.timber);
  c.rect(12, 2, 2, 8, C.timber);
  c.rect(1, 1, 14, 2, C.timberDark);
  return c;
}

/** Interior floorboards, laid along one axis. */
function floorBoards() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.timber);
  const r = rng(9007);
  for (let y = 0; y < T; y += 4) {
    c.hline(0, y, T, C.timberDark);
    for (let i = 0; i < 5; i += 1) {
      c.px(Math.floor(r() * T), y + 1 + Math.floor(r() * 3), mix(C.timber, C.thatch, 0.3));
    }
  }
  // a plank join, offset so the floor does not read as a single board
  c.vline(9, 0, 4, C.timberDark);
  c.vline(4, 8, 4, C.timberDark);
  return c;
}

function crate() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.soil);
  c.rect(2, 4, 12, 11, C.timber);
  c.frame(2, 4, 12, 11, C.timberDark);
  c.hline(2, 9, 12, C.timberDark);
  c.rect(3, 5, 10, 2, mix(C.timber, C.thatch, 0.3));
  return c;
}

/* ───────────────────────── the sheet ─────────────────────────
 *
 * Index order is the contract with src/content/tiles.ts. Append, never reorder:
 * a map already drawn against these numbers will scramble if they move.
 */

export const TILES = [
  ['empty', () => new Canvas(T, T)],
  ['grass', () => grass(0)],
  ['grass2', () => grass(1)],
  ['grass3', () => grass(2)],
  ['soil', soil],
  ['cobble', cobble],
  ['stoneWall', stoneWall],
  ['fence', fence],

  ['water0', () => water(0)],
  ['water1', () => water(1)],
  ['water2', () => water(2)],
  ['water3', () => water(3)],
  ['shore0', () => shore(0)],
  ['shore1', () => shore(1)],
  ['shore2', () => shore(2)],
  ['shore3', () => shore(3)],

  ['plaster', plasterWall],
  ['timber', timberWall],
  ['windowDark', () => window_(false)],
  ['windowLit', () => window_(true)],
  ['door', door],
  ['roof', () => thatchRoof(false)],
  ['roofEdge', () => thatchRoof(true)],
  ['roofRidge', roofRidge],

  ['tree0', () => tree(0)],
  ['tree1', () => tree(1)],
  ['tree2', () => tree(2)],
  ['tree3', () => tree(3)],
  ['bush0', () => bush(0)],
  ['bush1', () => bush(1)],
  ['bush2', () => bush(2)],
  ['bush3', () => bush(3)],

  ['smoke0', () => smoke(0)],
  ['smoke1', () => smoke(1)],
  ['smoke2', () => smoke(2)],
  ['smoke3', () => smoke(3)],
  ['candle0', () => candle(0)],
  ['candle1', () => candle(1)],
  ['well', well],
  ['crate', crate],
  ['floor', floorBoards],
];

export function buildTileset() {
  const rows = Math.ceil(TILES.length / COLS);
  const sheet = new Canvas(COLS * T, rows * T);
  TILES.forEach(([, paint], i) => {
    sheet.blit(paint(), (i % COLS) * T, Math.floor(i / COLS) * T);
  });
  return sheet;
}
