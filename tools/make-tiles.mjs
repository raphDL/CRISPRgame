/*
 * The tileset. 16 × 16, eight to a row.
 *
 * Drawing rules, all from STYLE_GUIDE.md and all load-bearing:
 *
 *   · Three tones per material, never two. Base, a lit edge, a shadowed edge. Two
 *     tones is a flat colour with a line on it; three is a surface.
 *   · Light comes from the upper left. Every top and left edge is the lit tone, every
 *     bottom and right edge the shadow tone, without exception — the moment one tile
 *     disagrees the whole street looks wrong and nobody can say why.
 *   · Nothing is a rectangle. Cobbles are irregular, thatch is ragged, grass grows in
 *     clumps. Repeated geometric shapes are what make a tileset look generated, and
 *     that is the specific thing this pass exists to fix.
 *   · No anti-aliasing and no gradients. Dither if a transition is needed.
 *
 * Tile index order is a CONTRACT with src/content/*.ts. Append, never reorder.
 */

import { Canvas, mix, rng } from './png.mjs';

export const T = 16;
export const COLS = 8;

/* Danish coast, late autumn, overcast. Nothing here is saturated. */
const C = {
  soil: '#4A3B2E', soilDark: '#352A20', soilLit: '#604D3A',
  sand: '#8A7A5E', sandDark: '#6B5E47', sandLit: '#A39374',

  cobble: '#796F60', cobbleDark: '#5B5349', cobbleLit: '#8E8474',
  cobble2: '#847A69', cobble3: '#6D6456',
  cobbleJoint: '#5E564A', cobbleJointLit: '#6B6254',
  stone: '#756E62', stoneDark: '#524C43', stoneLit: '#8E8778',
  mortar: '#413B33',

  grass: '#4E5A33', grassDark: '#3A452A', grassLit: '#657341',
  grass2: '#56633A', grass3: '#44502E',
  leaf: '#3E4F2E', leafLit: '#5A6E3E', leafDeep: '#2C3A22',
  trunk: '#4A3828', trunkDark: '#33261B', trunkLit: '#5E4934',
  bloom: '#C4766A', bloom2: '#D8B45E',

  thatch: '#A98C55', thatchDark: '#7C6336', thatchLit: '#C8AC72',
  tile: '#7A4A3C', tileDark: '#56332A', tileLit: '#96604E',
  plaster: '#A89878', plasterDark: '#7E7159', plasterLit: '#C6B694',
  board: '#8A6A47', boardDark: '#6B5034', boardLit: '#A68560', boardJoint: '#53402B',
  timber: '#4C3A2A', timberDark: '#2F241A', timberLit: '#634D37',
  glass: '#2A3238', glassLit: '#44525A',
  lamp: '#E8B45A', lampPale: '#F6DDA0', lampDeep: '#B7822F',

  water: '#3C5059', waterDark: '#2B3B44', waterLit: '#51686F',
  foam: '#A8BDBE', foamDim: '#7C9497',

  brick: '#7A4F3E', brickDark: '#55362A', brickJoint: '#8E7A68',
  iron: '#4A4A4C', ironLit: '#6E6E70', rust: '#73472F',
  rope: '#8A7550', cloth: '#9A5A4A',
  oak: '#7E5F3C', oakDark: '#5A4229', oakLit: '#9A7A50',
  linen: '#C3B8A0', linenDark: '#9C9079', linenLit: '#DCD3BC',
  wool: '#7A4F4A', woolDark: '#573733',
  shadow: '#1C1710', smoke: '#8E8A80', ash: '#6E6A62',
};

/** An irregular blob, for cobbles and stones. Never a rectangle. */
function blob(c, x, y, w, h, fill, lit, dark) {
  for (let j = 0; j < h; j += 1) {
    const inset = (j === 0 || j === h - 1) ? 1 : 0;
    c.rect(x + inset, y + j, w - inset * 2, 1, fill);
  }
  c.hline(x + 1, y, w - 2, lit);
  c.px(x, y + 1, lit);
  c.hline(x + 1, y + h - 1, w - 2, dark);
  c.px(x + w - 1, y + h - 2, dark);
}

/* ───────────────────────── ground ───────────────────────── */

function grass(variant) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.grass);
  const r = rng(1000 + variant);
  // Clumps, not noise. Evenly speckled grass reads as television static.
  for (let i = 0; i < 7; i += 1) {
    const cx = Math.floor(r() * T);
    const cy = Math.floor(r() * T);
    const tone = r() > 0.5 ? C.grass2 : C.grass3;
    for (let j = 0; j < 5; j += 1) {
      c.px(cx + Math.floor(r() * 3) - 1, cy + Math.floor(r() * 3) - 1, tone);
    }
  }
  for (let i = 0; i < 5 + variant * 2; i += 1) {
    const x = 1 + Math.floor(r() * (T - 2));
    const y = 2 + Math.floor(r() * (T - 4));
    c.vline(x, y, 2, C.grassLit);
    c.px(x, y + 2, C.grassDark);
  }
  if (variant === 2) {
    for (let i = 0; i < 3; i += 1) {
      const x = 2 + Math.floor(r() * (T - 4));
      const y = 2 + Math.floor(r() * (T - 4));
      c.px(x, y, r() > 0.5 ? C.bloom : C.bloom2);
      c.px(x, y + 1, C.grassDark);
    }
  }
  return c;
}

function soil(variant) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.soil);
  const r = rng(2000 + variant);
  for (let i = 0; i < 10; i += 1) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    c.rect(x, y, 1 + Math.floor(r() * 2), 1, r() > 0.5 ? C.soilDark : C.soilLit);
  }
  if (variant === 1) {
    c.hline(0, 5, T, C.soilDark);
    c.hline(0, 6, T, mix(C.soil, C.soilLit, 0.4));
    c.hline(0, 10, T, C.soilDark);
  }
  return c;
}

/**
 * Cobbles — the most visible surface in the village, so it gets the most care.
 * Irregular stones in four tones, staggered course to course and jittered within the
 * course, on dark uneven mortar. A regular grid of identical rounded rectangles is
 * precisely what "generated from repeated geometric shapes" means.
 */
function cobble(variant) {
  const c = new Canvas(T, T);
  // The mortar is only a little darker than the stone. An earlier version used a
  // near-black joint, and at four-times zoom that read as a masonry WALL seen from
  // the front rather than as a street seen from above: the eye takes strong dark
  // outlines as depth. A street is flat. Keep it flat.
  c.rect(0, 0, T, T, C.cobbleJoint);
  const r = rng(3000 + variant);
  const tones = [C.cobble, C.cobble2, C.cobble3];
  let y = -1;
  let row = 0;
  while (y < T) {
    const h = 3 + (r() > 0.7 ? 1 : 0);
    let x = -2 - row * 2 - Math.floor(r() * 2);
    while (x < T) {
      const w = 3 + Math.floor(r() * 3);
      const tone = tones[Math.floor(r() * tones.length)];
      // One lit pixel row along the top of each stone and nothing along the bottom.
      // That is enough to say "rounded", and any more says "raised block".
      for (let j = 0; j < h; j += 1) {
        const inset = j === 0 || j === h - 1 ? 1 : 0;
        c.rect(x + inset, y + j, w - inset * 2, 1, tone);
      }
      c.rect(x + 1, y, w - 2, 1, mix(tone, '#ffffff', 0.1));
      x += w + 1;
    }
    y += h + 1;
    row += 1;
  }
  // Wear: the odd pale stone, and grit in the joints. Sparse, so it does not pattern.
  for (let i = 0; i < 6 + variant * 4; i += 1) {
    c.px(Math.floor(r() * T), Math.floor(r() * T), mix(C.cobbleLit, '#ffffff', 0.12));
  }
  for (let i = 0; i < 5; i += 1) {
    c.px(Math.floor(r() * T), Math.floor(r() * T), C.cobbleJointLit);
  }
  return c;
}

/** Where cobble meets grass: ragged, with blades growing over the stone. */
function cobbleEdge() {
  const c = cobble(0);
  const r = rng(3300);
  for (let x = 0; x < T; x += 1) {
    const d = 1 + Math.floor(r() * 3);
    c.rect(x, T - d, 1, d, C.grass);
    if (r() > 0.5) c.px(x, T - d - 1, C.grassDark);
    if (r() > 0.7) c.px(x, T - d, C.grassLit);
  }
  return c;
}

function sand() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.sand);
  const r = rng(3500);
  for (let i = 0; i < 26; i += 1) {
    c.px(Math.floor(r() * T), Math.floor(r() * T), r() > 0.5 ? C.sandDark : C.sandLit);
  }
  for (let i = 0; i < 3; i += 1) {
    const x = 2 + Math.floor(r() * (T - 4));
    const y = 2 + Math.floor(r() * (T - 4));
    c.rect(x, y, 2, 1, C.stone);
    c.px(x, y, C.stoneLit);
  }
  return c;
}

/* ───────────────────────── water ───────────────────────── */

function water(frame) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.water);
  // Two swells at different rates, so the surface never pulses in unison.
  for (let y = 0; y < T; y += 1) {
    const a = Math.sin((y + frame * 1.4) * 0.72);
    const b = Math.sin((y * 0.5 - frame * 0.9) * 1.1);
    if (a > 0.6) c.hline(0, y, T, C.waterLit);
    else if (a < -0.65) c.hline(0, y, T, C.waterDark);
    if (b > 0.85) {
      const x = (Math.floor(Math.abs(b) * 9) + frame * 4) % T;
      c.hline(x, y, 3, mix(C.waterLit, C.foam, 0.45));
    }
  }
  return c;
}

/** Water against the shore, with foam that advances and retreats. */
function shore(frame) {
  const c = water(frame);
  const lap = [0, 1, 2, 1][frame];
  c.rect(0, 10 + lap, T, T - 10 - lap, C.sand);
  const r = rng(4500);
  for (let x = 0; x < T; x += 1) {
    const d = (x * 3 + frame) % 3;
    c.px(x, 10 + lap + d - 1, C.foam);
    if (r() > 0.6) c.px(x, 10 + lap + d, C.foamDim);
  }
  for (let i = 0; i < 7; i += 1) {
    c.px(Math.floor(r() * T), 12 + Math.floor(r() * 4), C.sandDark);
  }
  return c;
}

/** The quay: dressed stone, properly coursed. */
function quay() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.stoneDark);
  const r = rng(3700);
  let y = 0;
  let row = 0;
  while (y < T) {
    let x = row % 2 ? -3 : 0;
    while (x < T) {
      const w = 6 + Math.floor(r() * 2);
      c.rect(x, y, w - 1, 3, C.stone);
      c.hline(x, y, w - 1, C.stoneLit);
      c.vline(x, y, 3, mix(C.stone, '#ffffff', 0.1));
      c.hline(x, y + 2, w - 1, mix(C.stone, '#000000', 0.22));
      x += w;
    }
    y += 4;
    row += 1;
  }
  return c;
}

/* ───────────────────────── walls ───────────────────────── */

function plasterWall(variant) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.plaster);
  const r = rng(5000 + variant);
  // Limewash over clay: patchy, stained from the ground up, flaking near the top.
  // Without this the infill panels are flat cream rectangles and a row of houses
  // reads as a row of cupboard doors.
  for (let i = 0; i < 9; i += 1) {
    const x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    c.rect(x, y, 2 + Math.floor(r() * 4), 1 + Math.floor(r() * 2),
      mix(C.plaster, C.plasterDark, 0.35 + r() * 0.5));
  }
  for (let x = 0; x < T; x += 1) {
    if (r() > 0.6) c.px(x, T - 1 - Math.floor(r() * 3), mix(C.plaster, C.soilDark, 0.3));
  }
  for (let i = 0; i < 10; i += 1) c.px(Math.floor(r() * T), Math.floor(r() * T), C.plasterLit);
  c.hline(0, 0, T, C.plasterLit);
  return c;
}

/** Half-timbered: the posts and rails of a Danish bindingsværk wall. */
function timberWall(kind) {
  const c = plasterWall(1);
  c.vline(0, 0, T, C.timber);
  c.vline(1, 0, T, C.timberDark);
  c.vline(T - 2, 0, T, C.timber);
  c.vline(T - 1, 0, T, C.timberDark);
  c.px(0, 0, C.timberLit);
  if (kind === 'top') {
    c.rect(0, 0, T, 3, C.timber);
    c.hline(0, 0, T, C.timberLit);
    c.hline(0, 2, T, C.timberDark);
  }
  if (kind === 'mid') {
    // The head rail under the eaves and the mid rail at waist height. Two horizontal
    // timbers are what turn a cream rectangle into a wall of a building.
    c.rect(0, 0, T, 2, C.timber);
    c.hline(0, 0, T, C.timberLit);
    c.rect(0, 10, T, 2, C.timber);
    c.hline(0, 10, T, C.timberLit);
    c.hline(0, 11, T, C.timberDark);
  }
  if (kind === 'base') {
    c.rect(0, 0, T, 2, C.timber);
    c.hline(0, 1, T, C.timberDark);
    c.rect(0, T - 4, T, 4, C.stone);
    c.hline(0, T - 4, T, C.stoneLit);
    for (let x = 0; x < T; x += 5) c.vline(x, T - 3, 3, C.stoneDark);
    c.hline(0, T - 1, T, C.stoneDark);
  }
  if (kind === 'brace') {
    for (let i = 2; i < T - 2; i += 1) {
      c.px(1 + i * 0.85, i, C.timber);
      c.px(2 + i * 0.85, i, C.timberDark);
    }
  }
  return c;
}

function windowTile(lit) {
  const c = timberWall('mid');
  // A deep reveal: the frame is inset, which is what gives a flat wall thickness.
  c.rect(3, 3, 10, 10, C.timberDark);
  c.rect(4, 4, 8, 8, lit ? C.lamp : C.glass);
  if (lit) {
    c.rect(4, 4, 8, 4, C.lampPale);
    c.rect(6, 7, 3, 5, C.lampDeep);
    c.rect(4, 11, 8, 1, C.lampDeep);
  } else {
    c.rect(4, 4, 8, 3, C.glassLit);
    c.px(5, 5, mix(C.glassLit, '#ffffff', 0.4));
  }
  c.vline(8, 4, 8, C.timberDark);
  c.hline(4, 8, 8, C.timberDark);
  c.rect(2, 13, 12, 2, C.timberLit);
  c.hline(2, 14, 12, C.timberDark);
  return c;
}

function doorTile() {
  const c = timberWall('mid');
  c.rect(3, 2, 10, 14, C.timberDark);
  c.rect(4, 3, 8, 13, mix(C.timber, C.thatch, 0.35));
  for (let x = 5; x < 12; x += 3) c.vline(x, 3, 13, C.timberDark);
  c.hline(4, 3, 8, C.timberLit);
  c.px(10, 9, C.lampPale);
  c.rect(2, 1, 12, 2, C.timber);
  c.hline(2, 1, 12, C.timberLit);
  c.rect(3, 15, 10, 1, C.stoneLit);
  return c;
}

/* ───────────────────────── roofs ─────────────────────────
 *
 * Four pieces, which is what gives a building a shape instead of a slab: a ridge
 * along the top, a slope below it, an eave that overhangs, and gable ends.
 */

/*
 * Thatch.
 *
 * The hard part is that a thatched roof seen from this angle is neither a wall nor a
 * floor, and it is very easy to draw one that reads as either. Two rules keep it on
 * the right side:
 *
 *   - Strands run DOWN the slope, never across it. Horizontal banding turns a roof
 *     into decking immediately.
 *   - The strands must not be a regular comb. An earlier version put a dark line on
 *     every third column, and a roof with evenly spaced vertical bars is a fence.
 *     Widths here are 1-3 pixels and the tone of each is drawn from a mix.
 *
 * `shade` darkens the whole tile, so the ridge, the slope and the eave are the same
 * material at three distances from the light rather than three different materials.
 */
function thatchBody(c, seed, shade = 0, band = 0) {
  const r = rng(seed);
  const base = shade ? mix(C.thatch, '#000000', shade) : C.thatch;
  c.rect(0, 0, T, T, base);

  // Form before texture. The roof is a surface turning away from the light, so it
  // darkens down the tile — `band` continues that gradient from the tile above, which
  // is what makes two stacked tiles read as one slope rather than two boards.
  for (let y = 0; y < T; y += 1) {
    const t = band + (y / T) * 0.5;
    c.hline(0, y, T, mix(base, C.thatchDark, Math.min(0.45, t * 0.3)));
  }

  // Texture second, and sparse. Grooves between bundles, not a stripe on every
  // column: evenly spaced vertical lines at this scale are a palisade, and that is
  // the mistake every earlier version of this tile made.
  let x = Math.floor(r() * 4);
  while (x < T) {
    const depth = r();
    const tone = depth > 0.62
      ? mix(base, C.thatchLit, 0.4)
      : mix(base, C.thatchDark, 0.25 + depth * 0.25);
    const y0 = Math.floor(r() * 4);
    const y1 = T - Math.floor(r() * 4);
    c.rect(x, y0, 1, y1 - y0, tone);
    x += 3 + Math.floor(r() * 4);
  }
  // loose ends catching the light
  for (let i = 0; i < 10; i += 1) {
    const fx = Math.floor(r() * T);
    const fy = Math.floor(r() * T);
    c.vline(fx, fy, 1 + Math.floor(r() * 2),
      r() > 0.45 ? mix(base, C.thatchLit, 0.5) : mix(base, C.thatchDark, 0.35));
  }
}

/**
 * The ridge.
 *
 * A capping bundle lies along the spine and is DARKER than the roof below it —
 * weathered sedge over fresh reed, and more usefully, a dark line along the top of
 * every house so the eye reads a roof edge against the sky. An earlier version put
 * pale pegged spars across it at regular intervals and the whole village grew a
 * picket fence along its rooftops.
 */
function roofRidge(seed = 6001) {
  const c = new Canvas(T, T);
  thatchBody(c, seed, 0.02, 0);
  const cap = mix(C.thatch, C.thatchDark, 0.55);
  c.rect(0, 0, T, 4, cap);
  c.hline(0, 0, T, mix(cap, '#000000', 0.35));
  c.hline(0, 1, T, mix(cap, C.thatchLit, 0.3));
  // the capping is bundled, not extruded: nick it irregularly
  for (let x = 0; x < T; x += 1) {
    if (((x + seed) * 13) % 5 < 2) c.px(x, 2, mix(cap, '#000000', 0.25));
    if (((x + seed) * 29) % 7 < 2) c.px(x, 3, mix(cap, C.thatchLit, 0.25));
  }
  c.hline(0, 4, T, mix(C.thatch, '#000000', 0.3));
  c.hline(0, 5, T, mix(C.thatch, '#000000', 0.12));
  return c;
}

/** The open slope. Slightly darker than the ridge: it is further from the sky. */
function roofSlope() {
  const c = new Canvas(T, T);
  thatchBody(c, 6002, 0.04, 0.25);
  return c;
}

/** The ragged overhang and the shadow it throws down the wall below. */
function roofEave(seed = 6003) {
  const c = new Canvas(T, T);
  thatchBody(c, seed, 0.06, 0.5);
  const r = rng(seed + 100);
  // The cut edge of the thatch is pale — sawn ends, not weathered surface — and it
  // is never straight.
  // The sawn ends of the reed are the palest thing on the roof, and immediately
  // below them is the darkest: the overhang's own shadow. That pair of lines is what
  // tells the eye the roof stands proud of the wall.
  for (let x = 0; x < T; x += 1) {
    const d = 4 + Math.floor(r() * 3);
    c.vline(x, T - d, d - 3, mix(C.thatchLit, '#ffffff', 0.2));
    c.px(x, T - 4, mix(C.thatch, C.thatchDark, 0.5));
    c.px(x, T - 3, mix(C.thatchDark, '#000000', 0.25));
  }
  c.hline(0, T - 2, T, C.shadow + 'dd');
  c.hline(0, T - 1, T, C.shadow + 'aa');
  return c;
}

/**
 * The verge: where a roof stops at the end of a building.
 *
 * Without it a terrace of cottages is one continuous band of straw, and the eye has
 * nothing to count buildings by. A verge is a sawn board (vindskede) pegged over the
 * cut end of the thatch, with the roof overhanging it by a pixel and throwing a line
 * of shadow down the wall below.
 *
 * @param {'ridge'|'eave'} row which course this tile sits in
 * @param {'left'|'right'} side which end of the building
 */
function roofVerge(row, side) {
  const c = row === 'ridge' ? roofRidge(6011) : roofEave(6013);
  const left = side === 'left';
  const o = (i) => (left ? i : T - 1 - i);
  // the cut ends of the reed, pale, then the board over them
  c.vline(o(2), 0, T, mix(C.thatchLit, '#ffffff', 0.1));
  c.vline(o(1), 0, T, C.timber);
  c.vline(o(0), 0, T, C.timberDark);
  c.px(o(1), 0, C.timberLit);
  c.px(o(1), T - 1, C.timberDark);
  // pegs
  for (let y = 3; y < T; y += 6) c.px(o(1), y, mix(C.timberLit, '#ffffff', 0.2));
  // the shadow the overhang throws back onto its own thatch
  c.vline(o(3), 0, T, mix(C.thatchDark, '#000000', 0.2) + 'aa');
  return c;
}

/** The sloping end of a roof, for the left and right edges of a building. */
function roofGable(side) {
  const c = new Canvas(T, T);
  thatchBody(c, 6004, 0.05, 0.3);
  const left = side === 'left';
  for (let y = 0; y < T; y += 1) {
    const cut = Math.round((1 - y / T) * T);
    for (let x = 0; x < cut; x += 1) c.clear(left ? x : T - 1 - x, y);
    const edge = left ? cut : T - 1 - cut;
    c.px(edge, y, mix(C.thatchLit, '#ffffff', 0.15));
    c.px(edge + (left ? 1 : -1), y, C.thatchDark);
  }
  return c;
}

/** Pantiles, for the one or two grander buildings. */
function tileRoof() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.tileDark);
  for (let y = 0; y < T; y += 4) {
    const off = (y / 4) % 2 ? 2 : 0;
    for (let x = -2; x < T; x += 5) {
      c.rect(x + off, y, 4, 3, C.tile);
      c.hline(x + off, y, 4, C.tileLit);
      c.vline(x + off + 4, y, 3, C.tileDark);
    }
    c.hline(0, y + 3, T, C.tileDark);
  }
  return c;
}

/**
 * A brick stack standing on the ridge.
 *
 * Narrow, and its base is buried in thatch rather than sitting on top of it. The
 * first version was a full-width stone box and read as a filing cabinet on the roof.
 */
function chimney() {
  const c = new Canvas(T, T);
  // thatch around the base, so the stack grows out of the roof
  thatchBody(c, 6001, 0.02, 0);
  c.rect(0, 0, T, 4, mix(C.thatch, C.thatchDark, 0.55));
  c.hline(0, 4, T, mix(C.thatch, '#000000', 0.3));

  const x0 = 5;
  const w = 6;
  c.rect(x0, 1, w, 13, C.brick);
  c.vline(x0, 1, 13, mix(C.brick, '#ffffff', 0.16));
  c.vline(x0 + w - 1, 1, 13, C.brickDark);
  // courses, offset every other row
  for (let y = 2; y < 14; y += 3) {
    c.hline(x0, y, w, C.brickJoint);
    c.px(x0 + ((y / 3) % 2 ? 2 : 4), y + 1, C.brickJoint);
  }
  // the cap, overhanging on both sides, and the flue going dark into the house
  c.rect(x0 - 1, 0, w + 2, 2, C.stoneDark);
  c.rect(x0 - 1, 0, w + 2, 1, C.stone);
  c.rect(x0 + 1, 1, w - 2, 2, '#14100D');
  c.px(x0 + 2, 2, '#241A14');
  // soot streak on the sheltered side
  c.vline(x0 + w - 2, 3, 9, mix(C.brickDark, '#000000', 0.3));
  return c;
}

/* ───────────────────────── vegetation ───────────────────────── */

const SWAY = [0, 1, 0, -1];

/** A tree in two tiles: canopy above, trunk below. Sways by one pixel. */
function treeCanopy(frame) {
  const c = new Canvas(T, T);
  const s = SWAY[frame];
  const r = rng(7000);
  c.disc(8 + s, 10, 7, C.leafDeep);
  c.disc(7 + s, 9, 6, C.leaf);
  c.disc(6 + s, 7, 4, C.leafLit);
  c.disc(11 + s, 8, 3, C.leafLit);
  // broken edge, so the canopy is not a circle
  for (let i = 0; i < 26; i += 1) {
    const a = r() * Math.PI * 2;
    const d = 5 + r() * 2.5;
    c.px(Math.round(8 + s + Math.cos(a) * d), Math.round(9 + Math.sin(a) * d),
      r() > 0.45 ? C.leaf : C.leafLit);
  }
  for (let i = 0; i < 12; i += 1) {
    c.px(3 + Math.floor(r() * 11) + s, 3 + Math.floor(r() * 9), C.leafLit);
  }
  return c;
}

function treeTrunk(frame) {
  const c = new Canvas(T, T);
  const s = SWAY[frame];
  c.disc(8 + s, 1, 6, C.leafDeep);      // the canopy's underside hangs into this tile
  c.rect(6, 3, 4, 13, C.trunk);
  c.vline(6, 3, 13, C.trunkLit);
  c.vline(9, 3, 13, C.trunkDark);
  c.px(7, 8, C.trunkDark);
  c.px(8, 11, C.trunkDark);
  c.rect(4, 14, 8, 2, C.trunkDark);
  c.rect(3, 15, 11, 1, C.shadow + '66');
  return c;
}

function bush(frame) {
  const c = new Canvas(T, T);
  const s = SWAY[frame];
  const r = rng(7500);
  c.rect(3, 14, 10, 2, C.shadow + '55');
  c.disc(8, 11, 5, C.leafDeep);
  c.disc(7 + s, 10, 4, C.leaf);
  c.disc(10 + s, 11, 3, C.leaf);
  c.disc(6 + s, 9, 2, C.leafLit);
  for (let i = 0; i < 10; i += 1) {
    c.px(3 + Math.floor(r() * 10) + s, 7 + Math.floor(r() * 6), C.leafLit);
  }
  return c;
}

/** A kitchen garden: turned earth in rows with something growing in it. */
function gardenBed(frame) {
  const c = soil(0);
  const s = SWAY[frame];
  for (let y = 3; y < T; y += 5) {
    c.hline(0, y, T, C.soilDark);
    c.hline(0, y + 1, T, C.soilLit);
    for (let x = 1; x < T; x += 4) {
      c.vline(x + s, y - 2, 2, C.leaf);
      c.px(x + s, y - 3, C.leafLit);
    }
  }
  return c;
}

function flowers(frame) {
  const c = new Canvas(T, T);
  const s = SWAY[frame];
  const r = rng(7700);
  for (let i = 0; i < 7; i += 1) {
    const x = 2 + Math.floor(r() * 12);
    const y = 7 + Math.floor(r() * 7);
    c.vline(x, y, 4, C.leaf);
    const tone = r() > 0.5 ? C.bloom : C.bloom2;
    c.px(x + s, y - 1, tone);
    c.px(x + s, y - 2, mix(tone, '#ffffff', 0.3));
  }
  return c;
}

/* ───────────────────────── props ───────────────────────── */

/**
 * A barrel.
 *
 * The previous one was a straight-sided box with three bands across it, which is a
 * crate with hoops on. What makes a barrel a barrel is the BULGE: narrow at the top
 * and the foot, widest at the belly, with an elliptical rim you are looking down
 * into. Two pixels of taper at each end is enough to carry it at this size.
 */
function barrel() {
  const c = new Canvas(T, T);
  c.rect(3, 15, 11, 1, C.shadow + '66');

  // the silhouette, row by row: half-width as a function of height
  const top = 3;
  const bot = 15;
  const widthAt = (y) => {
    const t = (y - top) / (bot - top);          // 0 at the rim, 1 at the foot
    const bulge = Math.sin(t * Math.PI);        // widest in the middle
    return 3 + Math.round(bulge * 1.8);
  };
  for (let y = top; y < bot; y += 1) {
    const hw = widthAt(y);
    c.rect(8 - hw, y, hw * 2, 1, C.oak);
    c.px(8 - hw, y, mix(C.oak, C.oakLit, 0.8));
    c.px(8 + hw - 1, y, C.oakDark);
    c.px(8 + hw - 2, y, mix(C.oak, C.oakDark, 0.5));
  }
  // staves: vertical, and they follow the taper, so they bow outward slightly
  for (const dx of [-3, -1, 1, 3]) {
    for (let y = top + 1; y < bot - 1; y += 1) {
      const hw = widthAt(y);
      const x = 8 + Math.round((dx / 4) * (hw - 0.5));
      c.px(x, y, mix(C.oak, dx < 0 ? C.oakLit : C.oakDark, 0.3));
    }
  }
  // two iron hoops, and they are wider than the wood they sit on
  for (const y of [top + 3, bot - 4]) {
    const hw = widthAt(y);
    c.rect(8 - hw, y, hw * 2, 1, C.iron);
    c.rect(8 - hw, y + 1, hw * 2, 1, mix(C.iron, '#000000', 0.35));
    c.px(8 - hw, y, C.ironLit);
  }
  // the rim, seen from above: a flattened ellipse with the lid inside it
  const rhw = widthAt(top);
  c.rect(8 - rhw, top - 1, rhw * 2, 3, C.oakLit);
  c.rect(8 - rhw + 1, top, rhw * 2 - 2, 1, mix(C.oak, C.oakDark, 0.45));
  c.hline(8 - rhw, top - 1, rhw * 2, mix(C.oakLit, '#ffffff', 0.3));
  return c;
}

function crate() {
  const c = new Canvas(T, T);
  c.rect(2, 15, 13, 1, C.shadow + '66');
  c.rect(2, 4, 12, 11, C.timber);
  c.hline(2, 4, 12, C.timberLit);
  c.vline(2, 4, 11, C.timberLit);
  c.vline(13, 4, 11, C.timberDark);
  c.hline(2, 14, 12, C.timberDark);
  c.hline(3, 9, 10, C.timberDark);
  for (let i = 0; i < 10; i += 1) c.px(3 + i, 6 + ((i * 5) % 3), C.timberLit);
  return c;
}

function bench() {
  const c = new Canvas(T, T);
  c.rect(1, 14, 14, 1, C.shadow + '66');
  c.rect(1, 8, 14, 3, C.timber);
  c.hline(1, 8, 14, C.timberLit);
  c.hline(1, 10, 14, C.timberDark);
  c.rect(1, 4, 14, 2, C.timber);
  c.hline(1, 4, 14, C.timberLit);
  c.rect(2, 11, 2, 4, C.timberDark);
  c.rect(12, 11, 2, 4, C.timberDark);
  c.rect(2, 5, 1, 4, C.timberDark);
  c.rect(13, 5, 1, 4, C.timberDark);
  return c;
}

function flowerpot() {
  const c = new Canvas(T, T);
  c.rect(4, 15, 9, 1, C.shadow + '66');
  c.rect(5, 9, 7, 6, C.rust);
  c.hline(5, 9, 7, mix(C.rust, '#ffffff', 0.3));
  c.rect(4, 8, 9, 2, mix(C.rust, '#ffffff', 0.15));
  c.vline(11, 10, 5, mix(C.rust, '#000000', 0.3));
  c.disc(8, 6, 3, C.leaf);
  c.disc(6, 5, 2, C.leafLit);
  c.px(9, 4, C.bloom);
  c.px(6, 3, C.bloom2);
  return c;
}

function cart() {
  const c = new Canvas(T, T);
  c.rect(0, 14, T, 2, C.shadow + '55');
  c.rect(1, 5, 14, 7, C.timber);
  c.hline(1, 5, 14, C.timberLit);
  c.hline(1, 11, 14, C.timberDark);
  for (let x = 2; x < 15; x += 3) c.vline(x, 6, 5, C.timberDark);
  c.rect(2, 2, 12, 3, mix(C.cloth, '#000000', 0.15));
  c.hline(2, 2, 12, C.cloth);
  for (const wx of [3, 11]) {
    c.disc(wx, 13, 3, C.timberDark);
    c.disc(wx, 13, 2, C.timber);
    c.px(wx, 13, C.iron);
  }
  return c;
}

function sign() {
  const c = new Canvas(T, T);
  c.rect(6, 15, 5, 1, C.shadow + '66');
  c.rect(7, 7, 2, 9, C.timberDark);
  c.vline(7, 7, 9, C.timber);
  c.rect(1, 2, 14, 6, C.timber);
  c.hline(1, 2, 14, C.timberLit);
  // Lettering suggested, not spelled: a legible word at 16px would be invented text.
  for (let i = 0; i < 4; i += 1) c.rect(3 + i * 3, 4, 2, 1, C.plasterLit);
  c.rect(3, 6, 8, 1, C.plasterDark);
  return c;
}

function fence(kind) {
  const c = new Canvas(T, T);
  c.rect(0, 14, T, 1, C.shadow + '55');
  if (kind === 'post') {
    c.rect(6, 2, 3, 13, C.timber);
    c.vline(6, 2, 13, C.timberLit);
    c.vline(8, 2, 13, C.timberDark);
    c.hline(6, 2, 3, C.timberLit);
  }
  for (const y of [5, 10]) {
    c.rect(0, y, T, 2, C.timber);
    c.hline(0, y, T, C.timberLit);
    c.hline(0, y + 1, T, C.timberDark);
  }
  return c;
}

function well() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '66');
  c.disc(8, 10, 6, C.stoneDark);
  c.disc(8, 10, 5, C.stone);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    c.px(Math.round(8 + Math.cos(a) * 5), Math.round(10 + Math.sin(a) * 5), C.stoneDark);
  }
  c.disc(8, 10, 3, '#12161A');
  c.disc(8, 10, 2, C.waterDark);
  c.px(7, 9, C.waterLit);
  c.rect(2, 1, 2, 9, C.timber);
  c.rect(12, 1, 2, 9, C.timber);
  c.vline(2, 1, 9, C.timberLit);
  c.rect(1, 0, 14, 2, C.timberDark);
  c.rect(4, 3, 8, 2, C.timberLit);
  c.vline(8, 5, 3, C.rope);
  return c;
}

/** A rowing boat drawn up on the sand. A coast has to have a boat in it. */
function boat() {
  const c = new Canvas(T, T);
  c.rect(1, 13, 14, 2, C.shadow + '55');
  for (let y = 0; y < 5; y += 1) {
    const inset = Math.max(0, 2 - y);
    c.rect(1 + inset, 5 + y, 14 - inset * 2, 1, C.timber);
  }
  c.rect(1, 4, 14, 2, C.timberLit);
  c.rect(3, 6, 10, 3, mix(C.timber, '#000000', 0.35));
  c.rect(5, 7, 6, 1, C.timberLit);
  c.hline(2, 9, 12, C.timberDark);
  c.rect(10, 2, 5, 1, C.rope);
  return c;
}

/** Fishing nets hung to dry: coastal signal for the price of one tile. */
function nets() {
  const c = new Canvas(T, T);
  c.rect(2, 1, 2, 15, C.timber);
  c.rect(12, 1, 2, 15, C.timber);
  for (let y = 3; y < 14; y += 2) {
    for (let x = 4; x < 12; x += 2) {
      c.px(x, y, C.rope);
      c.px(x + 1, y + 1, mix(C.rope, '#000000', 0.3));
    }
  }
  c.rect(4, 2, 8, 1, C.rope);
  c.px(6, 9, C.cloth);
  return c;
}

/**
 * A cast-iron street lamp. Lit, the glass is amber rather than pale: a white pane
 * reads as a sign or a notice board, and at night the village needs this to read as
 * a flame behind glass from a screen away.
 */
function lampPost(lit) {
  const c = new Canvas(T, T);
  c.rect(5, 15, 7, 1, C.shadow + '66');
  // post and foot
  c.rect(7, 6, 2, 10, C.iron);
  c.vline(7, 6, 10, C.ironLit);
  c.rect(6, 14, 4, 2, C.iron);
  c.hline(6, 14, 4, C.ironLit);
  // lantern housing
  c.rect(5, 2, 6, 5, C.iron);
  c.rect(6, 3, 4, 3, lit ? C.lamp : C.glass);
  if (lit) {
    c.rect(6, 3, 4, 1, C.lampPale);
    c.px(7, 4, '#FFF4D0');
    c.px(8, 4, C.lampPale);
    // the housing catches its own light
    c.hline(5, 2, 6, mix(C.iron, C.lampDeep, 0.6));
    c.hline(5, 6, 6, mix(C.iron, C.lampDeep, 0.4));
  } else {
    c.px(7, 4, mix(C.glass, '#ffffff', 0.25));
  }
  // the cap and its finial
  c.rect(4, 1, 8, 1, C.ironLit);
  c.px(8, 0, C.iron);
  return c;
}

function smoke(frame) {
  const c = new Canvas(T, T);
  const r = rng(8000);
  for (let i = 0; i < 6; i += 1) {
    const age = ((frame / 4) + i / 6) % 1;
    const y = 15 - age * 15;
    const x = 8 + Math.sin(age * 5.5 + i * 1.3) * (1 + age * 4);
    const a = Math.round((1 - age) * 135).toString(16).padStart(2, '0');
    c.disc(Math.round(x), Math.round(y), Math.max(1, Math.round((1 + age * 4) / 2)), C.smoke + a);
    if (r() > 0.6) c.px(Math.round(x) + 2, Math.round(y) - 1, C.ash + a);
  }
  return c;
}

function candle(frame) {
  const c = new Canvas(T, T);
  c.rect(6, 14, 4, 2, C.stoneDark);
  c.rect(7, 8, 2, 6, '#E8E0C8');
  c.vline(7, 8, 6, '#FFF8E4');
  const tall = frame % 2 === 0;
  c.px(7, tall ? 5 : 6, C.lampPale);
  c.px(8, tall ? 5 : 6, C.lampPale);
  c.rect(7, tall ? 6 : 7, 2, 2, C.lamp);
  return c;
}

/* ───────────────────────── interiors ───────────────────────── */

/**
 * Floorboards.
 *
 * Wide boards, pale oiled pine, laid across the room. The earlier version used dark
 * timber with a course every five pixels and read unmistakably as a brick wall: at
 * 16 pixels, dark + regular horizontal courses means masonry to the eye no matter
 * what the colour is. Pale wood with a quiet grain and an occasional end-joint does
 * not.
 */
/**
 * Floorboards.
 *
 * Two mistakes to avoid, both of which this tile has made:
 *   1. Dark wood with a horizontal course every few pixels is a BRICK WALL to the
 *      eye, whatever colour it is painted.
 *   2. An end-joint in the base tile repeats every sixteen pixels and turns the
 *      whole floor into stretcher bond, which is the same mistake again.
 *
 * So: pale oiled pine, a joint every eight pixels, soft contrast, and no end-joints
 * at all. `variant` 1 carries the only end-joint, and the map scatters it thinly, so
 * boards read as long runs of timber that happen to be butted somewhere.
 */
function floorBoards(variant = 0) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.board);
  const r = rng(9000 + variant * 37);
  // One board per tile, and the joint between boards is faint. Earlier versions put
  // a hard line every five then every eight pixels; both read as courses of masonry,
  // because a short repeating horizontal division IS masonry to the eye. A wide
  // board with a soft seam is the only version of this that reads as a floor.
  c.hline(0, 0, T, mix(C.board, C.boardJoint, 0.45));
  c.hline(0, 1, T, mix(C.board, C.boardLit, 0.3));
  c.hline(0, T - 1, T, mix(C.board, C.boardDark, 0.18));
  // grain: long and quiet, along the board
  for (let i = 0; i < 6; i += 1) {
    const gx = Math.floor(r() * T);
    const gy = 2 + Math.floor(r() * (T - 4));
    c.rect(gx, gy, 4 + Math.floor(r() * 8), 1, mix(C.board, C.boardDark, 0.16));
  }
  for (let i = 0; i < 3; i += 1) {
    c.px(Math.floor(r() * T), 2 + Math.floor(r() * (T - 4)), mix(C.board, C.boardLit, 0.3));
  }
  // knots, on one variant only
  if (variant === 2) {
    const kx = 4 + Math.floor(r() * 8);
    const ky = 5 + Math.floor(r() * 6);
    c.rect(kx, ky, 2, 2, mix(C.board, C.boardDark, 0.5));
    c.px(kx, ky, mix(C.board, C.boardDark, 0.7));
  }
  // an end-joint, so the boards are planks of a length rather than infinite stripes
  if (variant === 1) {
    c.vline(6, 1, T - 2, mix(C.board, C.boardJoint, 0.5));
    c.vline(7, 1, T - 2, mix(C.board, C.boardLit, 0.25));
  }
  return c;
}

function rug() {
  const c = floorBoards();
  c.rect(1, 2, 14, 12, C.cloth);
  c.frame(1, 2, 14, 12, mix(C.cloth, '#000000', 0.35));
  c.frame(3, 4, 10, 8, mix(C.cloth, C.bloom2, 0.4));
  c.rect(6, 7, 4, 2, mix(C.cloth, C.bloom2, 0.25));
  return c;
}

function table() {
  const c = new Canvas(T, T);
  c.rect(1, 14, 14, 2, C.shadow + '55');
  c.rect(1, 4, 14, 8, C.timber);
  c.hline(1, 4, 14, C.timberLit);
  c.hline(1, 11, 14, C.timberDark);
  for (let x = 2; x < 15; x += 4) c.vline(x, 5, 6, mix(C.timber, C.timberLit, 0.3));
  c.rect(2, 12, 2, 3, C.timberDark);
  c.rect(12, 12, 2, 3, C.timberDark);
  c.rect(5, 6, 4, 3, C.plasterLit);
  return c;
}

function hearth() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.stoneDark);
  for (let y = 0; y < T; y += 4) {
    for (let x = (y / 4) % 2 ? -2 : 0; x < T; x += 6) {
      c.rect(x, y, 5, 3, C.stone);
      c.hline(x, y, 5, C.stoneLit);
    }
  }
  c.rect(4, 7, 8, 9, '#14100C');
  c.rect(5, 12, 6, 3, C.lampDeep);
  c.rect(6, 13, 4, 2, C.lamp);
  c.rect(7, 14, 2, 1, C.lampPale);
  return c;
}

/**
 * A bed.
 *
 * The old one was a dark brown rectangle with a paler rectangle inside it and read
 * as a crate. What it was missing was linen: at sixteen pixels a bed is recognised
 * by the PILLOW — the one pale, soft, horizontal thing in the room — and by the
 * turned-down sheet below it. The frame is only there to stand the linen on.
 */
function bed() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '55');

  // Headboard, at the far end, with the posts standing proud of it. Kept to three
  // rows and in the lighter furniture oak rather than the near-black structural
  // timber: a tall dark bar across the top of the tile is the single thing that
  // made the old version read as a crate.
  c.rect(2, 0, 12, 3, C.oak);
  c.hline(2, 0, 12, C.oakLit);
  c.hline(2, 2, 12, C.oakDark);
  c.rect(2, 0, 2, 4, C.oak);
  c.rect(12, 0, 2, 4, C.oak);
  c.vline(2, 0, 4, C.oakLit);
  c.vline(13, 0, 4, C.oakDark);
  for (let x = 5; x < 12; x += 3) c.vline(x, 1, 1, C.oakDark);  // turned spindles

  // the mattress, standing on the frame
  c.rect(2, 3, 12, 12, C.linen);
  c.vline(2, 3, 12, C.linenLit);
  c.vline(13, 3, 12, C.linenDark);

  // The pillow: pale, soft, wider than it is tall, and dented. At this size it is
  // the whole recognition — nothing else in the room is a pale horizontal lozenge.
  c.rect(3, 3, 10, 3, C.linenLit);
  c.hline(3, 3, 10, mix(C.linenLit, '#ffffff', 0.45));
  c.px(3, 5, C.linen);
  c.px(12, 5, C.linen);
  c.hline(4, 6, 8, C.linenDark);
  c.px(5, 5, mix(C.linen, C.linenDark, 0.5));
  c.px(10, 4, mix(C.linen, C.linenDark, 0.35));

  // the sheet, turned down over the top of the blanket: the brightest line here
  c.rect(2, 7, 12, 2, C.linenLit);
  c.hline(2, 7, 12, mix(C.linenLit, '#ffffff', 0.35));
  c.hline(2, 8, 12, C.linenDark);

  // the blanket, in the one woven colour in the room
  c.rect(2, 9, 12, 6, C.wool);
  c.hline(2, 9, 12, mix(C.wool, '#ffffff', 0.22));
  for (let x = 3; x < 14; x += 3) c.vline(x, 10, 5, mix(C.wool, C.woolDark, 0.4));
  for (let y = 11; y < 15; y += 2) c.hline(2, y, 12, mix(C.wool, C.woolDark, 0.22));
  c.hline(2, 14, 12, C.woolDark);

  // the foot of the frame
  c.hline(2, 15, 12, C.timberDark);
  c.px(2, 14, C.timber);
  c.px(13, 14, C.timber);
  return c;
}

function shelf() {
  const c = new Canvas(T, T);
  c.rect(0, 2, T, 2, C.timber);
  c.hline(0, 2, T, C.timberLit);
  c.rect(0, 9, T, 2, C.timber);
  c.hline(0, 9, T, C.timberLit);
  const tones = [C.cloth, C.rust, C.leaf, C.lampDeep, C.stone];
  const r = rng(9500);
  for (let i = 0; i < 5; i += 1) {
    c.rect(1 + i * 3, 4 + Math.floor(r() * 2), 2, 5, tones[i]);
  }
  for (let i = 0; i < 4; i += 1) {
    c.rect(2 + i * 4, 11, 3, 4, [C.rust, C.stone, C.cloth, C.leaf][i]);
  }
  return c;
}

function altar() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '55');
  c.rect(2, 6, 12, 9, C.plaster);
  c.hline(2, 6, 12, C.plasterLit);
  c.rect(1, 5, 14, 2, C.plasterLit);
  c.hline(1, 6, 14, C.plasterDark);
  c.rect(7, 0, 2, 6, C.timberDark);
  c.rect(5, 2, 6, 2, C.timberDark);
  c.vline(7, 0, 6, C.timber);
  return c;
}

/* ───────────────────────── the sheet ─────────────────────────
 *
 * APPEND ONLY. These indices are referenced by every map in src/content/.
 */

export const TILES = [
  ['empty', () => new Canvas(T, T)],
  ['grass', () => grass(0)],
  ['grass2', () => grass(1)],
  ['grass3', () => grass(2)],
  ['soil', () => soil(0)],
  ['track', () => soil(1)],
  ['sand', sand],
  ['quay', quay],

  ['cobble', () => cobble(0)],
  ['cobble2', () => cobble(1)],
  ['cobbleEdge', cobbleEdge],
  ['water0', () => water(0)],
  ['water1', () => water(1)],
  ['water2', () => water(2)],
  ['water3', () => water(3)],
  ['shore0', () => shore(0)],

  ['shore1', () => shore(1)],
  ['shore2', () => shore(2)],
  ['shore3', () => shore(3)],
  ['plaster', () => plasterWall(0)],
  ['wallTop', () => timberWall('top')],
  ['wallMid', () => timberWall('mid')],
  ['wallBase', () => timberWall('base')],
  ['wallBrace', () => timberWall('brace')],

  ['windowDark', () => windowTile(false)],
  ['windowLit', () => windowTile(true)],
  ['door', doorTile],
  ['roofRidge', roofRidge],
  ['roofSlope', roofSlope],
  ['roofEave', roofEave],
  ['roofGableL', () => roofGable('left')],
  ['roofGableR', () => roofGable('right')],

  ['tileRoof', tileRoof],
  ['chimney', chimney],
  ['tree0', () => treeCanopy(0)],
  ['tree1', () => treeCanopy(1)],
  ['tree2', () => treeCanopy(2)],
  ['tree3', () => treeCanopy(3)],
  ['trunk0', () => treeTrunk(0)],
  ['trunk1', () => treeTrunk(1)],

  ['trunk2', () => treeTrunk(2)],
  ['trunk3', () => treeTrunk(3)],
  ['bush0', () => bush(0)],
  ['bush1', () => bush(1)],
  ['bush2', () => bush(2)],
  ['bush3', () => bush(3)],
  ['garden0', () => gardenBed(0)],
  ['garden1', () => gardenBed(1)],

  ['garden2', () => gardenBed(2)],
  ['garden3', () => gardenBed(3)],
  ['flowers0', () => flowers(0)],
  ['flowers1', () => flowers(1)],
  ['flowers2', () => flowers(2)],
  ['flowers3', () => flowers(3)],
  ['barrel', barrel],
  ['crate', crate],

  ['bench', bench],
  ['flowerpot', flowerpot],
  ['cart', cart],
  ['sign', sign],
  ['fence', () => fence('rail')],
  ['fencePost', () => fence('post')],
  ['well', well],
  ['boat', boat],

  ['nets', nets],
  ['lampDark', () => lampPost(false)],
  ['lampLit', () => lampPost(true)],
  ['smoke0', () => smoke(0)],
  ['smoke1', () => smoke(1)],
  ['smoke2', () => smoke(2)],
  ['smoke3', () => smoke(3)],
  ['candle0', () => candle(0)],

  ['candle1', () => candle(1)],
  ['floor', () => floorBoards(0)],
  ['rug', rug],
  ['table', table],
  ['hearth', hearth],
  ['bed', bed],
  ['shelf', shelf],
  ['altar', altar],

  /* Appended for the verge and for breaking up long roofs. Append-only: these are
     at the end because the tile index is a contract with the saved maps. */
  ['roofRidge2', () => roofRidge(6021)],
  ['roofEave2', () => roofEave(6023)],
  ['roofRidgeL', () => roofVerge('ridge', 'left')],
  ['roofRidgeR', () => roofVerge('ridge', 'right')],
  ['roofEaveL', () => roofVerge('eave', 'left')],
  ['roofEaveR', () => roofVerge('eave', 'right')],
  ['floor2', () => floorBoards(1)],
  ['floor3', () => floorBoards(2)],
];

export function buildTileset() {
  const rows = Math.ceil(TILES.length / COLS);
  const sheet = new Canvas(COLS * T, rows * T);
  TILES.forEach(([, paint], i) => {
    sheet.blit(paint(), (i % COLS) * T, Math.floor(i / COLS) * T);
  });
  return sheet;
}
