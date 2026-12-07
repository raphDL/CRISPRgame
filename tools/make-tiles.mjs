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

/*
 * Danish coast, early autumn, a clear day after rain.
 *
 * This was late autumn and overcast, and the result was a village in eleven shades
 * of brown and grey that looked like a prototype however well the tiles were drawn.
 * The light is kinder now: the grass has green in it, the sea is blue rather than
 * slate, the stone is warm, and the buildings are PAINTED — the colour in this
 * village comes from the houses and the gardens, not from the ground.
 *
 * Still a limited palette, still nothing above about 55% saturation, still no pure
 * black and no pure white. The instrument's cyan must stay the most saturated thing
 * on screen by a clear margin; see INSTRUMENT in src/content/palette.ts.
 */
const C = {
  soil: '#6B5134', soilDark: '#4E3A24', soilLit: '#86683F',
  sand: '#CBB488', sandDark: '#A89468', sandLit: '#E2CFA6',

  cobble: '#9A8C73', cobbleDark: '#786B56', cobbleLit: '#B4A587',
  cobble2: '#A6977C', cobble3: '#8C7F68',
  cobbleJoint: '#7C6F5A', cobbleJointLit: '#8C7E66',
  stone: '#8E8676', stoneDark: '#665F52', stoneLit: '#ABA392',
  mortar: '#413B33',

  grass: '#5E8440', grassDark: '#47682F', grassLit: '#79A153',
  grass2: '#6B9048', grass3: '#537736',
  leaf: '#4A7A3A', leafLit: '#6CA04E', leafDeep: '#325728',
  trunk: '#6B4C30', trunkDark: '#4A3320', trunkLit: '#8A6640',
  bloom: '#DE8A82', bloom2: '#F0CC6E', bloom3: '#B98ACB',

  thatch: '#A98C55', thatchDark: '#7C6336', thatchLit: '#C8AC72',
  tile: '#7A4A3C', tileDark: '#56332A', tileLit: '#96604E',
  plaster: '#C9BC9C', plasterDark: '#9E9076', plasterLit: '#E4DAC0',
  board: '#8A6A47', boardDark: '#6B5034', boardLit: '#A68560', boardJoint: '#53402B',
  timber: '#4C3A2A', timberDark: '#2F241A', timberLit: '#634D37',
  glass: '#2A3238', glassLit: '#44525A',
  lamp: '#E8B45A', lampPale: '#F6DDA0', lampDeep: '#B7822F',

  water: '#3C7A96', waterDark: '#2B5A74', waterLit: '#59A0B8',
  foam: '#D2ECEE', foamDim: '#9CC8D2',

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

/**
 * Open water.
 *
 * The hard part is that a full-width horizontal line is a STRIPE, and sixteen of
 * them stacked is a flag, not a sea. Real water at this scale is read from short
 * broken crests at different heights, drifting sideways at different speeds, over a
 * surface that is almost flat. Keep the dashes short, keep them off the tile edges
 * where they would join up across the seam, and let most of the tile be one colour.
 */
function water(frame) {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, T, C.water);
  const r = rng(2200);
  // a very shallow vertical gradient: the sea is lighter towards the horizon
  for (let y = 0; y < 5; y += 1) c.hline(0, y, T, mix(C.water, C.waterLit, (5 - y) * 0.05));

  // three bands of broken crests, each drifting at its own rate
  for (const [row, speed, tone, len] of [
    [2, 1, C.waterLit, 4],
    [6, -1, C.waterDark, 5],
    [9, 2, C.waterLit, 3],
    [13, -2, C.waterDark, 4],
  ]) {
    for (let i = 0; i < 3; i += 1) {
      const x = (Math.floor(r() * T) + frame * speed * 2 + i * 6) % T;
      const y = row + (Math.floor(r() * 2));
      c.rect(x, y, len, 1, tone);
      if (tone === C.waterLit) c.px(x + 1, y - 1, mix(C.waterLit, C.foam, 0.4));
    }
  }
  // glints: two per frame, in different places each frame
  for (let i = 0; i < 2; i += 1) {
    const gx = (Math.floor(r() * T) + frame * 5) % T;
    const gy = (Math.floor(r() * T) + frame * 3) % T;
    c.px(gx, gy, mix(C.foam, '#FFFFFF', 0.35));
    c.px(gx + 1, gy, C.foamDim);
  }
  return c;
}

/** Water against the shore, with foam that advances and retreats. */
function shore(frame) {
  const c = water(frame);
  const lap = [0, 1, 2, 1][frame];
  const r = rng(4500);
  // wet sand first, then dry: the tide line is the thing that says "beach"
  c.rect(0, 9 + lap, T, T - 9 - lap, mix(C.sand, C.waterDark, 0.3));
  c.rect(0, 12 + lap, T, T - 12 - lap, C.sand);
  // the foam edge, ragged, with a paler wash running back from it
  for (let x = 0; x < T; x += 1) {
    const d = (x * 7 + frame * 3) % 3;
    c.px(x, 9 + lap + d - 1, mix(C.foam, '#FFFFFF', 0.3));
    c.px(x, 9 + lap + d, C.foam);
    if (r() > 0.5) c.px(x, 9 + lap + d + 1, C.foamDim);
  }
  for (let i = 0; i < 9; i += 1) {
    c.px(Math.floor(r() * T), 12 + Math.floor(r() * 4), r() > 0.5 ? C.sandDark : C.sandLit);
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

/* ═══════════════════════ BUILDING KITS ═══════════════════════
 *
 * Every building in the village is drawn from its own kit of twelve tiles, so a
 * cottage and a smithy are not the same box in two colours. A kit is one entry in
 * HOUSE_STYLES and twelve generated tiles named after it; `src/content/buildings.ts`
 * names the kit and the engine stamps the tiles.
 *
 * What gives a building its identity, in the order the eye picks it up:
 *   1. the ROOF MATERIAL — thatch, pantile or slate; different silhouette, different
 *      hue, different rhythm
 *   2. the WALL WASH — Danish villages are painted, not left grey. Ochre, oxblood,
 *      limewash, tarred black
 *   3. the SHUTTERS and the door, which are the only saturated things on a wall
 *
 * To add a building style: one entry here, one entry in the kit table at the bottom
 * of this file, and `npm run assets`. Nothing in src/game/ changes.
 */

export const HOUSE_STYLES = {
  lodging: {
    roof: 'thatch', thatch: '#B59A5E',
    wall: '#C9A86E', trim: '#6B4A30', shutter: '#4A6B5C', door: '#7A5230',
    storeys: 1,
  },
  tavern: {
    roof: 'pantile', tile: '#B05540',
    wall: '#E2D4B0', trim: '#4A3A2C', shutter: '#9A4336', door: '#6B452A',
    storeys: 2,
  },
  smithy: {
    roof: 'slate', slate: '#5E6770',
    wall: '#7A5F48', trim: '#2E2622', shutter: '#3A3C40', door: '#3A2E22',
    storeys: 1,
  },
  cottage: {
    roof: 'thatch', thatch: '#A98C55',
    wall: '#A8BCB8', trim: '#4E4A3C', shutter: '#3C6E88', door: '#6B4E32',
    storeys: 1,
  },
  midwife: {
    roof: 'thatch', thatch: '#AD9058',
    wall: '#C98D7C', trim: '#5E3E34', shutter: '#8A5448', door: '#75472F',
    storeys: 1,
  },
  church: {
    roof: 'slate', slate: '#56616E',
    wall: '#DCD6C4', trim: '#6B6252', shutter: null, door: '#4E3A28',
    storeys: 2,
  },
};

/* ── roof materials ───────────────────────────────────────── */

/** Reed, in a given colour. See the notes on thatchBody above: no regular combs. */
function kitThatch(c, tone, seed, band) {
  const base = tone;
  const lit = mix(base, '#FFF4D2', 0.42);
  const dark = mix(base, '#38290F', 0.42);
  c.rect(0, 0, T, T, base);
  // The slope. A roof read from this angle needs a real range from top to bottom —
  // an earlier version kept the gradient so gentle that a thatched roof was a flat
  // tan slab with speckles on it.
  for (let y = 0; y < T; y += 1) {
    c.hline(0, y, T, mix(base, dark, Math.min(0.55, (band + (y / T) * 0.55) * 0.42)));
  }
  const r = rng(seed);
  let x = Math.floor(r() * 3);
  while (x < T) {
    const d = r();
    const top = Math.floor(r() * 4);
    c.rect(x, top, 1, T - top - Math.floor(r() * 4),
      d > 0.58 ? mix(base, lit, 0.55) : mix(base, dark, 0.3 + d * 0.3));
    x += 2 + Math.floor(r() * 4);
  }
  for (let i = 0; i < 12; i += 1) {
    c.vline(Math.floor(r() * T), Math.floor(r() * T), 1 + Math.floor(r() * 3),
      r() > 0.45 ? mix(base, lit, 0.6) : mix(base, dark, 0.4));
  }
}

/**
 * Pantiles: clay, laid in courses, each tile an S-curve so the course has a wavy
 * bottom edge. The wave is the whole identity — a flat grid of rectangles is slate.
 */
function kitPantile(c, tone, seed, band) {
  const base = mix(tone, '#2A1510', band * 0.22);
  const lit = mix(base, '#FFD9B0', 0.3);
  const dark = mix(base, '#2A1008', 0.42);
  c.rect(0, 0, T, T, dark);
  const r = rng(seed);
  for (let cy = -1; cy < T; cy += 5) {
    const off = ((cy + 1) / 5) % 2 ? 2 : 0;
    for (let x = -4 + off; x < T; x += 4) {
      const t = r() > 0.75 ? mix(base, lit, 0.25) : r() > 0.3 ? base : mix(base, dark, 0.3);
      // the barrel of one tile: tall in the middle, clipped at the sides
      c.rect(x + 1, cy, 3, 5, t);
      c.vline(x + 1, cy, 5, mix(t, lit, 0.5));
      c.vline(x + 3, cy, 5, mix(t, dark, 0.45));
      // the scalloped lower lip, which is what you actually see from here
      c.rect(x + 1, cy + 4, 3, 1, mix(t, dark, 0.55));
      c.px(x + 2, cy + 5, mix(t, dark, 0.3));
    }
    c.hline(0, cy, T, mix(base, dark, 0.25));
  }
}

/** Slate: flat rectangles in staggered courses, cool grey, each with a lit top edge. */
function kitSlate(c, tone, seed, band) {
  const base = mix(tone, '#101820', band * 0.3);
  const lit = mix(base, '#C8D6E0', 0.3);
  const dark = mix(base, '#0C1016', 0.45);
  c.rect(0, 0, T, T, dark);
  const r = rng(seed);
  for (let cy = -1; cy < T; cy += 4) {
    const off = ((cy + 1) / 4) % 2 ? 3 : 0;
    for (let x = -6 + off; x < T; x += 6) {
      const t = r() > 0.8 ? mix(base, lit, 0.22) : r() > 0.35 ? base : mix(base, dark, 0.25);
      c.rect(x, cy, 5, 4, t);
      c.hline(x, cy, 5, mix(t, lit, 0.45));
      c.vline(x + 5, cy, 4, dark);
    }
  }
}

function roofBody(c, st, seed, band) {
  if (st.roof === 'thatch') kitThatch(c, st.thatch, seed, band);
  else if (st.roof === 'pantile') kitPantile(c, st.tile, seed, band);
  else kitSlate(c, st.slate, seed, band);
}

/** The capping along the spine: sedge for thatch, half-round clay, lead for slate. */
function roofCap(c, st) {
  if (st.roof === 'thatch') {
    // A deep, dark sedge capping. It is the line that tells you where the roof
    // stops and the sky starts, and the whole silhouette of the village depends on
    // every building having one.
    const cap = mix(st.thatch, '#3A2C12', 0.62);
    c.rect(0, 0, T, 5, cap);
    c.hline(0, 0, T, mix(cap, '#000000', 0.45));
    c.hline(0, 1, T, mix(cap, '#FFE8B0', 0.3));
    for (let x = 0; x < T; x += 1) {
      if ((x * 13) % 5 < 2) c.px(x, 2, mix(cap, '#000000', 0.3));
      if ((x * 29) % 7 < 2) c.px(x, 3, mix(cap, '#FFE8B0', 0.18));
    }
    c.hline(0, 5, T, mix(st.thatch, '#000000', 0.38));
  } else if (st.roof === 'pantile') {
    const cap = mix(st.tile, '#2A1008', 0.2);
    c.rect(0, 0, T, 4, cap);
    c.hline(0, 0, T, mix(cap, '#FFD9B0', 0.35));
    // half-round ridge tiles, overlapping
    for (let x = -1; x < T; x += 4) {
      c.rect(x + 1, 1, 3, 3, mix(cap, '#FFD9B0', 0.12));
      c.vline(x, 1, 3, mix(cap, '#2A1008', 0.4));
    }
    c.hline(0, 4, T, mix(cap, '#2A1008', 0.5));
  } else {
    const cap = mix(st.slate, '#C8D6E0', 0.12);
    c.rect(0, 0, T, 3, cap);
    c.hline(0, 0, T, mix(cap, '#DCE6EE', 0.4));
    c.hline(0, 2, T, mix(st.slate, '#0C1016', 0.5));
    for (let x = 2; x < T; x += 5) c.px(x, 1, mix(cap, '#0C1016', 0.3));  // lead rolls
  }
}

/**
 * A kit roof tile.
 *
 * @param {object} st  a HOUSE_STYLES entry
 * @param {'ridge'|'eave'} course
 * @param {null|'left'|'right'} verge  which end of the building, if either
 */
function kitRoof(st, course, verge = null) {
  const c = new Canvas(T, T);
  const seed = 7000 + (st.wall.charCodeAt(1) * 37) + (course === 'ridge' ? 0 : 11);
  roofBody(c, st, seed, course === 'ridge' ? 0 : 0.5);
  if (course === 'ridge') roofCap(c, st);

  if (course === 'eave') {
    if (st.roof === 'thatch') {
      const r = rng(seed + 100);
      for (let x = 0; x < T; x += 1) {
        const d = 4 + Math.floor(r() * 3);
        c.vline(x, T - d, d - 3, mix(st.thatch, '#FFF0C8', 0.35));
        c.px(x, T - 4, mix(st.thatch, '#3A2C16', 0.4));
        c.px(x, T - 3, mix(st.thatch, '#3A2C16', 0.62));
      }
    } else {
      // a projecting course of tiles or slates, then the fascia board
      const edge = st.roof === 'pantile' ? st.tile : st.slate;
      c.rect(0, T - 5, T, 3, mix(edge, '#FFE0C0', 0.18));
      c.hline(0, T - 5, T, mix(edge, '#FFE0C0', 0.4));
      c.rect(0, T - 3, T, 2, st.trim);
      c.hline(0, T - 3, T, mix(st.trim, '#FFFFFF', 0.2));
    }
    c.hline(0, T - 2, T, C.shadow + 'cc');
    c.hline(0, T - 1, T, C.shadow + '99');
  }

  if (verge) {
    const left = verge === 'left';
    const o = (i) => (left ? i : T - 1 - i);
    if (st.roof === 'thatch') {
      c.vline(o(2), 0, T, mix(st.thatch, '#FFF0C8', 0.4));
      c.vline(o(1), 0, T, st.trim);
      c.vline(o(0), 0, T, mix(st.trim, '#000000', 0.4));
      c.px(o(1), 0, mix(st.trim, '#FFFFFF', 0.3));
      for (let y = 3; y < T; y += 6) c.px(o(1), y, mix(st.trim, '#FFFFFF', 0.35));
    } else {
      // a barge board, standing proud, with the roof's shadow behind it
      c.vline(o(0), 0, T, mix(st.trim, '#000000', 0.45));
      c.vline(o(1), 0, T, st.trim);
      c.vline(o(2), 0, T, mix(st.trim, '#FFFFFF', 0.22));
      for (let y = 2; y < T; y += 5) c.px(o(2), y, mix(st.trim, '#000000', 0.3));
    }
    c.vline(o(3), 0, T, '#00000033');
  }
  return c;
}

/** The stack, standing in whatever this building's roof is made of. */
function kitChimney(st) {
  const c = kitRoof(st, 'ridge');
  const x0 = 5;
  const w = 6;
  const brick = st.roof === 'slate' ? mix(C.brick, '#444048', 0.45) : C.brick;
  c.rect(x0, 1, w, 13, brick);
  c.vline(x0, 1, 13, mix(brick, '#ffffff', 0.16));
  c.vline(x0 + w - 1, 1, 13, mix(brick, '#000000', 0.35));
  for (let y = 2; y < 14; y += 3) {
    c.hline(x0, y, w, mix(brick, '#C8B8A8', 0.4));
    c.px(x0 + ((y / 3) % 2 ? 2 : 4), y + 1, mix(brick, '#C8B8A8', 0.3));
  }
  c.rect(x0 - 1, 0, w + 2, 2, C.stoneDark);
  c.rect(x0 - 1, 0, w + 2, 1, C.stone);
  c.rect(x0 + 1, 1, w - 2, 2, '#14100D');
  c.vline(x0 + w - 2, 3, 9, mix(brick, '#000000', 0.5));
  return c;
}

/* ── walls ────────────────────────────────────────────────── */

/** Painted lime render over clay, stained from the ground up, flaking at the top. */
function kitRender(st, seed) {
  const c = new Canvas(T, T);
  const base = st.wall;
  c.rect(0, 0, T, T, base);
  const r = rng(seed);
  for (let i = 0; i < 8; i += 1) {
    c.rect(Math.floor(r() * T), Math.floor(r() * T), 2 + Math.floor(r() * 4), 1 + Math.floor(r() * 2),
      mix(base, '#000000', 0.06 + r() * 0.08));
  }
  for (let i = 0; i < 8; i += 1) c.px(Math.floor(r() * T), Math.floor(r() * T), mix(base, '#FFFFFF', 0.22));
  return c;
}

/**
 * A wall course.
 *
 * `part` is 'mid' (first floor: head rail and mid rail), 'base' (ground floor: mid
 * rail and a stone plinth), 'win' / 'winLit' (a shuttered window in a mid course) or
 * 'door'.
 */
function kitWall(st, part) {
  const seed = 8000 + st.wall.charCodeAt(3) * 13 + part.length;
  const c = kitRender(st, seed);
  const post = st.trim;
  const postLit = mix(post, '#FFFFFF', 0.22);
  const postDark = mix(post, '#000000', 0.4);

  // corner posts, on every tile: bindingsværk is a regular frame and that regularity
  // is what makes a painted wall read as a timbered one rather than as a flat panel
  c.vline(0, 0, T, post);
  c.vline(1, 0, T, postDark);
  c.vline(T - 2, 0, T, post);
  c.vline(T - 1, 0, T, postDark);
  c.px(0, 0, postLit);

  const rail = (y) => {
    c.rect(0, y, T, 2, post);
    c.hline(0, y, T, postLit);
    c.hline(0, y + 1, T, postDark);
  };

  if (part === 'base') {
    rail(0);
    c.rect(0, T - 4, T, 4, C.stone);
    c.hline(0, T - 4, T, C.stoneLit);
    for (let x = 0; x < T; x += 5) c.vline(x, T - 3, 3, C.stoneDark);
    c.hline(0, T - 1, T, C.stoneDark);
    return c;
  }

  rail(0);
  if (part === 'mid') { rail(10); return c; }

  if (part === 'door') {
    const d = st.door;
    c.rect(3, 2, 10, 14, mix(d, '#000000', 0.5));
    c.rect(4, 3, 8, 13, d);
    for (let x = 5; x < 12; x += 3) c.vline(x, 3, 13, mix(d, '#000000', 0.3));
    c.hline(4, 3, 8, mix(d, '#FFFFFF', 0.25));
    c.vline(4, 3, 13, mix(d, '#FFFFFF', 0.15));
    c.px(10, 9, C.lampPale);                       // the latch
    c.rect(2, 1, 12, 2, post);                     // the lintel
    c.hline(2, 1, 12, postLit);
    c.rect(3, 15, 10, 1, C.stoneLit);              // the step
    return c;
  }

  // a window, with the shutters folded back against the wall
  const lit = part === 'winLit';
  if (st.shutter) {
    for (const sx of [1, 12]) {
      c.rect(sx, 3, 3, 10, st.shutter);
      c.vline(sx, 3, 10, mix(st.shutter, '#FFFFFF', 0.25));
      c.vline(sx + 2, 3, 10, mix(st.shutter, '#000000', 0.35));
      for (let y = 4; y < 13; y += 3) c.hline(sx, y, 3, mix(st.shutter, '#000000', 0.25));
    }
  }
  c.rect(4, 3, 8, 10, mix(post, '#000000', 0.3));
  c.rect(5, 4, 6, 8, lit ? C.lamp : C.glass);
  if (lit) {
    c.rect(5, 4, 6, 3, C.lampPale);
    c.rect(6, 7, 2, 4, C.lampDeep);
    c.hline(5, 11, 6, C.lampDeep);
  } else {
    c.rect(5, 4, 6, 3, C.glassLit);
    c.px(6, 5, mix(C.glassLit, '#ffffff', 0.45));
  }
  c.vline(8, 4, 8, mix(post, '#000000', 0.3));     // the mullion
  c.hline(5, 7, 6, mix(post, '#000000', 0.3));     // the transom
  c.rect(3, 13, 10, 2, mix(post, '#FFFFFF', 0.12));// the sill
  c.hline(3, 14, 10, postDark);
  return c;
}

/** The twelve tiles of one kit, named `<id><Part>`. */
export function kitTiles(id) {
  const st = HOUSE_STYLES[id];
  const cap = `${id[0].toUpperCase()}${id.slice(1)}`;
  return [
    [`${id}Ridge`, () => kitRoof(st, 'ridge')],
    [`${id}RidgeL`, () => kitRoof(st, 'ridge', 'left')],
    [`${id}RidgeR`, () => kitRoof(st, 'ridge', 'right')],
    [`${id}Eave`, () => kitRoof(st, 'eave')],
    [`${id}EaveL`, () => kitRoof(st, 'eave', 'left')],
    [`${id}EaveR`, () => kitRoof(st, 'eave', 'right')],
    [`${id}Chimney`, () => kitChimney(st)],
    [`${id}Wall`, () => kitWall(st, 'mid')],
    [`${id}Base`, () => kitWall(st, 'base')],
    [`${id}Win`, () => kitWall(st, 'win')],
    [`${id}WinLit`, () => kitWall(st, 'winLit')],
    [`${id}Door`, () => kitWall(st, 'door')],
  ].map(([n, f]) => [n.replace(cap, id), f]);
}

for (const id of Object.keys(HOUSE_STYLES)) TILES.push(...kitTiles(id));

/* ═══════════════════════ more of the village ═══════════════════════ */

/** A clipped hedge. Blocks, unlike a bush, and is what encloses a garden. */
function hedge(variant = 0) {
  const c = new Canvas(T, T);
  const r = rng(4400 + variant);
  c.rect(0, 15, T, 1, C.shadow + '55');
  c.rect(0, 3, T, 12, C.leaf);
  // a clipped top, but not a straight one
  for (let x = 0; x < T; x += 1) {
    const top = 3 - (r() > 0.6 ? 1 : 0);
    c.rect(x, top, 1, 15 - top, C.leaf);
    c.px(x, top, mix(C.leafLit, '#FFFFFF', 0.12));
    c.px(x, top + 1, C.leafLit);
  }
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(r() * T);
    const y = 3 + Math.floor(r() * 12);
    c.px(x, y, r() > 0.45 ? C.leafLit : C.leafDeep);
  }
  c.hline(0, 14, T, C.leafDeep);
  if (variant === 1) {
    // the odd berry, so a long hedge is not one tile repeated
    for (let i = 0; i < 3; i += 1) c.px(2 + Math.floor(r() * 12), 5 + Math.floor(r() * 8), C.bloom);
  }
  return c;
}

/** Split logs stacked against a wall. Every Danish cottage has one. */
function woodpile() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '66');
  const r = rng(4500);
  for (let y = 13; y > 3; y -= 3) {
    for (let x = 1; x < 15; x += 3) {
      const t = mix(C.oak, r() > 0.5 ? C.oakLit : C.oakDark, 0.3 + r() * 0.3);
      c.rect(x, y - 2, 3, 3, t);
      c.disc(x + 1, y - 1, 1, mix(t, '#E8D8B8', 0.45));     // the sawn end
      c.px(x + 1, y - 1, mix(t, '#000000', 0.25));
      c.vline(x + 3, y - 2, 3, C.shadow + '55');
    }
  }
  return c;
}

/** A mooring post on the quay, with its rope ring. */
function mooring() {
  const c = new Canvas(T, T);
  c.rect(5, 15, 7, 1, C.shadow + '66');
  c.rect(6, 4, 5, 11, C.oakDark);
  c.vline(6, 4, 11, C.oak);
  c.rect(5, 2, 7, 3, C.oak);
  c.hline(5, 2, 7, C.oakLit);
  c.rect(5, 4, 7, 1, mix(C.oakDark, '#000000', 0.3));
  for (let i = 0; i < 4; i += 1) c.hline(6, 7 + i * 2, 5, mix(C.rope, '#000000', i % 2 ? 0.2 : 0));
  c.px(10, 6, C.iron);
  return c;
}

/** A market stall: trestle, goods, striped awning. The square needs commerce. */
function stall() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '66');
  c.rect(2, 9, 12, 4, C.oak);                      // the board
  c.hline(2, 9, 12, C.oakLit);
  c.hline(2, 12, 12, C.oakDark);
  c.vline(3, 13, 3, C.oakDark);
  c.vline(12, 13, 3, C.oakDark);
  // goods on it
  c.rect(3, 7, 3, 2, C.bloom2);
  c.rect(7, 7, 3, 2, C.leafLit);
  c.rect(11, 7, 2, 2, C.bloom);
  // the awning, striped, overhanging the board
  c.rect(0, 1, T, 5, C.linenLit);
  for (let x = 0; x < T; x += 4) c.rect(x, 1, 2, 5, mix(C.bloom, '#FFFFFF', 0.2));
  c.hline(0, 1, T, mix(C.linenLit, '#FFFFFF', 0.4));
  c.hline(0, 5, T, C.linenDark);
  for (let x = 1; x < T; x += 3) c.px(x, 6, C.linenDark);   // the scalloped fringe
  c.vline(1, 6, 4, C.oakDark);
  c.vline(14, 6, 4, C.oakDark);
  return c;
}

/** Washing on a line, which is the cheapest possible sign that people live here. */
function laundry() {
  const c = new Canvas(T, T);
  c.hline(0, 3, T, C.rope);
  const sheets = [[1, C.linenLit, 6], [7, '#9FB0AE', 5], [12, C.bloom, 6]];
  for (const [x, col, h] of sheets) {
    c.rect(x, 4, 4, h, col);
    c.hline(x, 4, 4, mix(col, '#FFFFFF', 0.35));
    c.vline(x + 3, 4, h, mix(col, '#000000', 0.25));
    // the hem lifts in the wind
    c.px(x, 4 + h, mix(col, '#000000', 0.15));
    c.px(x + 2, 4 + h, col);
  }
  return c;
}

/** A standing stone with the village's name cut into it. */
function waystone() {
  const c = new Canvas(T, T);
  c.rect(3, 15, 11, 1, C.shadow + '66');
  for (let y = 3; y < 15; y += 1) {
    const w = 8 + (y > 11 ? 2 : 0) - (y < 5 ? 2 : 0);
    c.rect(8 - (w >> 1), y, w, 1, C.stone);
  }
  c.vline(4, 6, 9, C.stoneLit);
  c.vline(11, 6, 9, C.stoneDark);
  c.hline(6, 3, 4, C.stoneLit);
  for (let y = 7; y < 12; y += 2) c.hline(6, y, 5, mix(C.stoneDark, '#000000', 0.2));
  c.px(5, 13, C.leafLit);
  c.px(10, 14, C.leafLit);
  return c;
}

TILES.push(
  ['hedge', () => hedge(0)],
  ['hedge2', () => hedge(1)],
  ['woodpile', woodpile],
  ['mooring', mooring],
  ['stall', stall],
  ['laundry', laundry],
  ['waystone', waystone],
);

/* ═══════════════════════ light ═══════════════════════ */

/**
 * The pool of light a lamp or a window throws, as pixel art.
 *
 * This used to be drawn at runtime with Phaser graphics: concentric translucent
 * circles, which at any zoom is a soft airbrushed blob and the only unpixelated
 * thing on the screen. Here it is a generated image like everything else, with the
 * falloff quantised into four steps and the boundaries between them DITHERED on a
 * 4 x 4 Bayer grid. Dithering is how a 16-bit machine made a gradient, and it keeps
 * every pixel either on or off at its step.
 *
 * 64 x 64 at one world pixel each, so the camera scales it by the same integer as
 * everything else.
 */
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export const GLOW_SIZE = 64;

export function glowSprite() {
  const S = GLOW_SIZE;
  const c = new Canvas(S, S);
  const r = S / 2;
  // Four steps of warm light. The alphas are low because these are added, not
  // blended: two overlapping windows should brighten, not bleach.
  const steps = [
    { t: 0.00, a: 0x4a },
    { t: 0.34, a: 0x30 },
    { t: 0.58, a: 0x1e },
    { t: 0.80, a: 0x10 },
  ];
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      // squashed vertically: light on the ground is an ellipse, not a circle
      const dx = (x - r + 0.5) / r;
      const dy = (y - r + 0.5) / (r * 0.72);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 1) continue;
      let i = steps.length - 1;
      while (i > 0 && d < steps[i].t) i -= 1;
      // dither across the band: the closer to the next step, the more pixels of it
      const lo = steps[i].t;
      const hi = i + 1 < steps.length ? steps[i + 1].t : 1;
      const frac = (d - lo) / Math.max(0.001, hi - lo);
      const chosen = frac * 16 > BAYER[y & 3][x & 3] && i + 1 < steps.length ? i + 1 : i;
      c.px(x, y, `#FFD9A0${steps[chosen].a.toString(16).padStart(2, '0')}`);
    }
  }
  return c;
}

/* ═══════════════════════ things that belong to somebody ═══════════════════════
 *
 * A room is furnished with tables and benches; a room is INHABITED when the things
 * in it could not be in the room next door. An anvil is a smith, a cradle is a
 * midwife, a loom is somebody who sits at it all winter. These are the tiles that
 * do that work, and each belongs to exactly one interior.
 */

/** The smith's anvil on its block. */
function anvil() {
  const c = new Canvas(T, T);
  c.rect(2, 15, 12, 1, C.shadow + '77');
  c.rect(4, 10, 8, 5, C.oakDark);                 // the stump
  c.hline(4, 10, 8, C.oak);
  c.rect(3, 7, 10, 3, C.iron);                    // the face
  c.hline(3, 7, 10, C.ironLit);
  c.rect(5, 9, 6, 2, mix(C.iron, '#000000', 0.3));
  c.rect(0, 7, 4, 2, C.iron);                     // the horn
  c.px(0, 7, C.ironLit);
  c.hline(3, 6, 7, mix(C.ironLit, '#FFFFFF', 0.25));
  return c;
}

/** The forge: coals under a hood. Warm, and the only red light in the smithy. */
function forge() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, 6, C.stoneDark);
  c.rect(0, 0, T, 1, C.stone);
  c.rect(1, 6, 14, 9, C.brick);
  for (let y = 7; y < 15; y += 3) c.hline(1, y, 14, mix(C.brick, '#C8B8A8', 0.35));
  c.rect(4, 8, 8, 5, '#1A0E08');
  c.rect(5, 10, 6, 3, '#C44A1E');
  c.rect(6, 11, 4, 2, '#F0A040');
  c.px(7, 11, '#FFE6A8');
  c.px(9, 12, '#FFE6A8');
  c.rect(1, 15, 14, 1, C.shadow + '66');
  return c;
}

/** A standing loom, warp threads under tension. */
function loom() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '66');
  c.rect(1, 0, 2, 16, C.oak);
  c.rect(13, 0, 2, 16, C.oak);
  c.vline(1, 0, 16, C.oakLit);
  c.vline(14, 0, 16, C.oakDark);
  c.rect(1, 0, 14, 2, C.oakDark);
  for (let x = 4; x < 13; x += 2) c.vline(x, 2, 9, C.linen);
  c.rect(3, 11, 10, 4, mix(C.wool, '#8A6A50', 0.3));   // the finished cloth
  c.hline(3, 11, 10, mix(C.wool, '#FFFFFF', 0.25));
  for (let y = 12; y < 15; y += 2) c.hline(3, y, 10, mix(C.wool, '#000000', 0.2));
  c.rect(2, 8, 12, 1, C.oakLit);                        // the beater
  return c;
}

/** A spinning wheel: the one object in the village that is mostly a circle. */
function spinningWheel() {
  const c = new Canvas(T, T);
  c.rect(3, 15, 11, 1, C.shadow + '66');
  c.disc(6, 8, 6, C.oakDark);
  c.disc(6, 8, 5, '#00000000');
  for (let a = 0; a < 8; a += 1) {
    const t = (a / 8) * Math.PI * 2;
    for (let r = 1; r < 5; r += 1) {
      c.px(Math.round(6 + Math.cos(t) * r), Math.round(8 + Math.sin(t) * r), C.oak);
    }
  }
  c.disc(6, 8, 1, C.iron);
  c.rect(11, 4, 2, 10, C.oak);                   // the post
  c.rect(9, 3, 6, 2, C.oakLit);                  // the distaff with wool on it
  c.rect(10, 1, 4, 3, C.linenLit);
  c.rect(4, 14, 9, 1, C.oakDark);                // the treadle
  return c;
}

/** A cradle. Nobody has to be told whose house this is. */
function cradle() {
  const c = new Canvas(T, T);
  c.rect(2, 15, 12, 1, C.shadow + '66');
  c.rect(2, 6, 12, 7, C.oak);
  c.hline(2, 6, 12, C.oakLit);
  c.vline(2, 6, 7, C.oakLit);
  c.vline(13, 6, 7, C.oakDark);
  for (let x = 4; x < 13; x += 3) c.vline(x, 7, 5, C.oakDark);
  c.rect(3, 4, 10, 3, C.linenLit);               // bedding, heaped at one end
  c.hline(3, 4, 10, '#FFFFFF');
  c.rect(4, 5, 4, 2, C.wool);
  c.rect(1, 13, 14, 2, C.oakDark);               // the rockers
  c.px(1, 12, C.oak);
  c.px(14, 12, C.oak);
  return c;
}

/** Bundles of dried herbs hung from a beam. */
function herbs() {
  const c = new Canvas(T, T);
  c.rect(0, 0, T, 2, C.timber);
  c.hline(0, 0, T, C.timberLit);
  const tones = ['#7E8A52', '#9A8C62', '#6B7A48', '#8A7A4A'];
  for (let i = 0; i < 4; i += 1) {
    const x = 1 + i * 4;
    const len = 5 + ((i * 3) % 4);
    c.vline(x + 1, 2, 2, C.rope);
    c.rect(x, 4, 3, len, tones[i]);
    c.px(x, 4, mix(tones[i], '#FFFFFF', 0.3));
    c.px(x + 1, 4 + len, mix(tones[i], '#000000', 0.3));
  }
  return c;
}

/** A dresser of glazed pots and crocks. */
function crockery() {
  const c = new Canvas(T, T);
  c.rect(0, 2, T, 2, C.oak);
  c.rect(0, 9, T, 2, C.oak);
  c.hline(0, 2, T, C.oakLit);
  c.hline(0, 9, T, C.oakLit);
  const pots = [['#6B7A8A', 3], ['#8A6B4A', 4], ['#9A5A4A', 3], ['#6B8A6B', 4]];
  pots.forEach(([col, w], i) => {
    const x = 1 + i * 4;
    c.rect(x, 5 - (w > 3 ? 1 : 0), w, 4 + (w > 3 ? 1 : 0), col);
    c.hline(x, 5 - (w > 3 ? 1 : 0), w, mix(col, '#FFFFFF', 0.3));
    c.vline(x + w - 1, 5, 3, mix(col, '#000000', 0.3));
  });
  for (let i = 0; i < 3; i += 1) {
    const x = 2 + i * 5;
    c.rect(x, 11, 4, 4, mix(C.plaster, '#8A6B4A', 0.4));
    c.hline(x, 11, 4, C.plasterLit);
  }
  return c;
}

/** A travelling chest, iron-bound. */
function chest() {
  const c = new Canvas(T, T);
  c.rect(2, 15, 12, 1, C.shadow + '66');
  c.rect(2, 6, 12, 9, C.oakDark);
  c.rect(2, 6, 12, 3, C.oak);                    // the domed lid
  c.hline(2, 6, 12, C.oakLit);
  c.hline(2, 9, 12, mix(C.oakDark, '#000000', 0.4));
  for (const x of [4, 11]) { c.vline(x, 6, 9, C.iron); c.px(x, 6, C.ironLit); }
  c.rect(7, 9, 3, 3, C.iron);
  c.px(8, 10, C.lampPale);
  return c;
}

/** A three-legged stool. */
function stool() {
  const c = new Canvas(T, T);
  c.rect(4, 15, 8, 1, C.shadow + '55');
  c.rect(4, 8, 8, 3, C.oak);
  c.hline(4, 8, 8, C.oakLit);
  c.hline(4, 10, 8, C.oakDark);
  c.vline(5, 11, 4, C.oakDark);
  c.vline(10, 11, 4, C.oakDark);
  c.vline(8, 11, 3, mix(C.oakDark, '#000000', 0.2));
  return c;
}

/** A cauldron on a trivet. */
function cauldron() {
  const c = new Canvas(T, T);
  c.rect(3, 15, 10, 1, C.shadow + '66');
  c.disc(8, 9, 5, mix(C.iron, '#000000', 0.25));
  c.rect(3, 4, 10, 5, mix(C.iron, '#000000', 0.25));
  c.rect(4, 4, 8, 2, '#3A2A1E');                 // what is in it
  c.hline(4, 4, 8, '#5A4432');
  c.rect(2, 3, 12, 1, C.iron);
  c.hline(2, 3, 12, C.ironLit);
  for (let x = 4; x < 12; x += 3) c.px(x, 14, C.iron);
  return c;
}

/** The pulpit, with the book open on it. */
function pulpit() {
  const c = new Canvas(T, T);
  c.rect(2, 15, 12, 1, C.shadow + '66');
  c.rect(3, 6, 10, 9, C.oakDark);
  c.hline(3, 6, 10, C.oak);
  c.vline(3, 6, 9, C.oak);
  c.rect(5, 9, 6, 4, mix(C.oak, '#000000', 0.3));
  c.rect(2, 3, 12, 3, C.oak);                    // the desk
  c.hline(2, 3, 12, C.oakLit);
  c.rect(4, 1, 4, 3, C.linenLit);                // the open book
  c.rect(8, 1, 4, 3, C.linen);
  c.vline(8, 1, 3, C.linenDark);
  return c;
}

/**
 * The investigator's case, open on the floor of his lodging.
 *
 * The only object in any interior that is not of this century, and the only one
 * carrying the instrument palette. It displays nothing and does nothing — it is a
 * piece of set dressing, and must never look like a thing you can read an answer
 * off, because the portable laboratory is DOM text and this is pixels.
 */
function caseOpen() {
  const c = new Canvas(T, T);
  c.rect(1, 15, 14, 1, C.shadow + '77');
  c.rect(1, 5, 14, 10, '#1A2630');
  c.hline(1, 5, 14, '#2E4350');
  c.vline(1, 5, 10, '#2E4350');
  c.rect(2, 1, 12, 5, '#16212B');                // the raised lid
  c.hline(2, 1, 12, '#2E4350');
  c.rect(3, 7, 5, 3, '#0E1A22');
  c.rect(4, 8, 3, 1, '#4FE3D7');
  c.px(4, 8, '#BFFBF4');
  c.rect(9, 7, 4, 6, '#243440');
  for (let y = 8; y < 13; y += 2) c.hline(9, y, 4, '#38505E');
  c.px(12, 11, '#4FE3D7');
  return c;
}

TILES.push(
  ['anvil', anvil],
  ['forge', forge],
  ['loom', loom],
  ['spinningWheel', spinningWheel],
  ['cradle', cradle],
  ['herbs', herbs],
  ['crockery', crockery],
  ['chest', chest],
  ['stool', stool],
  ['cauldron', cauldron],
  ['pulpit', pulpit],
  ['caseOpen', caseOpen],
);
