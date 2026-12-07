/*
 * THE HARBOUR: 32 px artwork, drawn to a different standard.
 *
 * This generator exists alongside make-tiles.mjs rather than replacing it. The 16 px
 * village still works and still loads; this is the new direction, built as one small
 * scene so it can be judged before anything is thrown away.
 *
 * What is different from make-tiles.mjs, and why
 * ----------------------------------------------
 *
 * 1. TWICE THE PIXELS. 32 x 32 per tile. At 16 px a barrel is eleven pixels of hoop
 *    and there is no room for a rim, a stave and a shadow; every object was reduced
 *    to its diagram. At 32 px the same barrel has a lit side, a shaded side, a
 *    turned rim and a cast shadow, which is the difference between a symbol and a
 *    thing. The LOGICAL grid is untouched — a tile is still a tile and the map is
 *    still square.
 *
 * 2. DARK OUTLINES. Every object has a dark contour, applied by outline() after the
 *    shape is drawn rather than drawn by hand. This is the single biggest reason the
 *    old art read as programmer graphics: untraced shapes dissolve into whatever is
 *    behind them, and the eye cannot separate "ground" from "thing standing on it".
 *    Terrain is NOT outlined — only objects. That contrast is the separation.
 *
 * 3. MULTI-TILE PROPS. A house is one 96 x 128 picture, not six tiles. Its roof
 *    overhangs where the drawing wants it to, not where a tile boundary allows. See
 *    PROPS in src/content/assets.ts.
 *
 * 4. FRINGE-BASED TERRAIN TRANSITIONS. Grass does not stop at a tile edge. Each
 *    material has sixteen fringe tiles — one per combination of the four directions
 *    it can be spilling in from — drawn with an irregular boundary and composited
 *    OVER the lower material. Sand fringes onto water with foam at the lip. This is
 *    what makes a coastline look drawn rather than assembled.
 *
 * 5. HIGHER SATURATION, SEPARATED HUES. Still nothing fluorescent, but the sea is
 *    turquoise rather than slate and the grass is green rather than olive. The rule
 *    that replaced "keep it desaturated" is: NEIGHBOURING MATERIALS MUST DIFFER IN
 *    HUE, not only in value.
 *
 * Determinism: every random number comes from rng(seed), so running this twice
 * produces byte-identical files. See STYLE_GUIDE.md §8.
 */

import { Canvas, mix, rng } from './png.mjs';

export const TILE = 32;

/* ───────────────────────── palette ─────────────────────────
 *
 * Five ramps that matter and a single ink. Each ramp is dark → light; the lit tone
 * goes top-left, the dark tone bottom-right, always (STYLE_GUIDE §4).
 */

export const C = {
  ink: '#231A26',          // the outline. Not black: black punches holes in a scene.
  inkSoft: '#3A2C3A',

  seaDeep: '#0E4A60',
  seaMid: '#136E85',
  sea: '#1C96A0',
  seaLit: '#38BDB4',
  seaShine: '#79DBCE',
  foam: '#DEF6F0',

  sandDark: '#A8824F',
  sandWet: '#BC9A63',
  sand: '#DCC287',
  sandLit: '#EFDCAF',

  grassDark: '#2C6238',
  grassMid: '#3E8640',
  grass: '#52A84A',
  grassLit: '#79C85A',
  grassShine: '#A6DF72',

  // Warmed off neutral grey: a cold slate path beside warm sand reads as if the
  // two came from different games. Danish granite setts are brownish anyway.
  stoneDark: '#4C4A49',
  stoneMid: '#73706C',
  stone: '#938E86',
  stoneLit: '#B7B2A8',

  woodDark: '#4E3119',
  woodMid: '#754923',
  wood: '#96612F',
  woodLit: '#C08A4C',
  woodPale: '#DCB578',

  plaster: '#EADEC2',
  plasterDark: '#C3B191',

  roofDark: '#6B2C2A',
  roofMid: '#8E3B33',
  roof: '#B04E3E',
  roofLit: '#CE6E56',

  thatchDark: '#8A6A32',
  thatch: '#B89551',
  thatchLit: '#D8BB78',

  leafDark: '#1F4D2E',
  leafMid: '#2F6F38',
  leaf: '#46913F',
  leafLit: '#6DB655',

  cloth: '#D8CDB4',
  clothDark: '#A99C80',
  rope: '#C2A472',
  ropeDark: '#8A7047',

  iron: '#3C4046',
  ironLit: '#5E646C',

  glass: '#9ED6D8',
  lamp: '#FFD79A',
  cyan: '#4FE3D7',
  skin: '#E2A97C',
  skinDark: '#B57F55',
};

/* ───────────────────────── drawing helpers ───────────────────────── */

/**
 * Trace a dark contour around everything opaque.
 *
 * Applied last, to the finished shape, which is why it is a function rather than a
 * discipline. Hand-drawn outlines are the thing a generator always gets wrong: it
 * forgets one side, or outlines an internal hole, and the object looks chewed.
 *
 * `inset` outlines the INSIDE edge instead, for shapes that must stay within their
 * box (terrain fringes would otherwise bleed into the next tile).
 */
export function outline(c, col = C.ink, { skipBottom = false } = {}) {
  const w = c.w;
  const h = c.h;
  const src = new Uint8Array(c.data);
  const opaque = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return src[(y * w + x) * 4 + 3] > 8;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (opaque(x, y)) continue;
      const touching = opaque(x - 1, y) || opaque(x + 1, y)
        || opaque(x, y - 1) || (!skipBottom && opaque(x, y + 1));
      if (touching) c.px(x, y, col);
    }
  }
}

/** A contact shadow: the thing that stops an object floating. Baked into the image. */
export function contactShadow(c, cx, cy, rx, ry, alpha = '66') {
  for (let y = -ry; y <= ry; y += 1) {
    for (let x = -rx; x <= rx; x += 1) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) > 1) continue;
      c.px(cx + x, cy + y, `#1A2A3A${alpha}`);
    }
  }
}

/** Horizontal boards, the way a dock and a door are both made. */
function boards(c, x, y, w, h, n, base, lit, dark) {
  const bh = h / n;
  for (let i = 0; i < n; i += 1) {
    const by = Math.round(y + i * bh);
    const bb = Math.round(y + (i + 1) * bh) - by;
    c.rect(x, by, w, bb, base);
    c.hline(x, by, w, lit);                 // the lit top edge of each board
    c.hline(x, by + bb - 1, w, dark);       // the shadow in the joint below it
  }
}

/* ───────────────────────── material textures ─────────────────────────
 *
 * One function per material, used BOTH for its base tiles and for its fringe tiles.
 * That is the whole reason a fringe looks like the material it belongs to: it is not
 * a separately drawn border, it is the same texture under a different mask.
 *
 * Each takes world coordinates, so the texture is continuous across tiles and a
 * repeated tile does not read as a stripe (STYLE_GUIDE §7.4).
 */

const noise = (() => {
  // One fixed field, sampled by world position. Deterministic and seamless at 64.
  const N = 64;
  const r = rng(0x5A17);
  const f = new Float32Array(N * N);
  for (let i = 0; i < N * N; i += 1) f[i] = r();
  return (x, y) => f[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
})();

/**
 * Smooth value noise — the single most important function in this file.
 *
 * The first version of this artwork used raw white noise for every texture, and
 * every surface came out as salt and pepper: grass that looked like television
 * static, sand that looked like sandpaper, water that looked like interference.
 * White noise has no scale, and pixel art is entirely about scale — a material
 * reads as grass because it has patches a few pixels across, not because it has
 * variation at every pixel.
 *
 * Bilinear interpolation over a lattice gives patches whose size you choose. Two
 * octaves is enough; a third just costs time and adds back the fuzz.
 */
function smooth(cells, seed) {
  /*
   * `cells` lattice points across one 32 px tile, and the lattice WRAPS at `cells`.
   *
   * The wrap is the whole trick, and leaving it out cost a full iteration of this
   * artwork. A noise field that does not tile gives each tile its own average
   * brightness, so a field of grass built from three variants came out as a visible
   * checkerboard of slightly darker and lighter squares — the exact "repeated tile"
   * failure in STYLE_GUIDE §7.4, arrived at from the opposite direction. Tiled
   * noise has the same average in every tile by construction.
   */
  const r = rng(seed);
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i += 1) lat[i] = r();
  const at = (i, j) => lat[(((j % cells) + cells) % cells) * cells
    + (((i % cells) + cells) % cells)];
  const period = TILE / cells;
  return (x, y) => {
    const fx = x / period;
    const fy = y / period;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    // smoothstep, so the lattice does not show as a diamond grid
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/** Two octaves, both tiling at 32 px, normalised to 0..1. */
function fbm(c1, c2, seed) {
  const a = smooth(c1, seed);
  const b = smooth(c2, seed + 977);
  return (x, y) => a(x, y) * 0.66 + b(x, y) * 0.34;
}

/*
 * One field per variant, rather than one field sampled at an offset.
 *
 * Offsetting cannot work once the noise tiles: a shift of 96 px in a field that
 * repeats every 32 lands on exactly the same values, so all three "variants" came
 * out identical. Different seeds give genuinely different grass with the same
 * average tone, which is what a variant is for.
 */
const nGrass = [0x1111, 0x1112, 0x1113, 0x1114].map((s) => fbm(4, 8, s));
const nSand = [0x2221, 0x2222, 0x2223, 0x2224].map((s) => fbm(2, 8, s));
/*
 * Three sea fields, not one.
 *
 * Water is the largest single area in the scene, so it is where a repeating tile
 * shows up first and worst: one 32 px stamp across a hundred and sixty cells read
 * as wallpaper, with the same little crest mark in the same place in every cell.
 * Three variants, scattered by position, break the grid up completely — and each
 * variant still carries its own four animation frames, consecutively, so the
 * renderer can animate whichever one a cell happens to have.
 */
const nSea = [0x3331, 0x3332, 0x3333].map((s) => fbm(4, 8, s));
const nWood = fbm(4, 16, 0x4444);

export function grassTex(c, px, py, wx, wy, v = 0) {
  /*
   * Patches, then blades. Three tones in soft clumps several pixels across, with
   * a few deliberate blade marks on top — never one random tone per pixel.
   */
  const n = nGrass[v % nGrass.length](wx, wy);
  let col = C.grass;
  if (n > 0.615) col = C.grassLit;
  else if (n < 0.395) col = C.grassMid;
  if (n < 0.275) col = C.grassDark;
  c.px(px, py, col);

  // A blade is a mark, not a pixel: two pixels tall with a lighter tip. Rare.
  if (noise(wx * 5 + 3, wy * 11) > 0.972) {
    c.px(px, py, C.grassDark);
    c.px(px, py - 1, C.grassDark);
    c.px(px + 1, py - 1, mix(col, C.grassDark, 0.5));
  }
  if (n > 0.70 && noise(wx * 13, wy * 7) > 0.90) {
    c.px(px, py, C.grassShine);                  // sun catching the top of a clump
  }
}

export function sandTex(c, px, py, wx, wy, v = 0) {
  /*
   * Calm. Beach sand at this scale is almost flat — broad tonal drift, faint
   * wind ripples, and the occasional pebble. The first version was speckled on
   * every pixel and read as sandpaper.
   */
  const n = nSand[v % nSand.length](wx, wy);
  let col = C.sand;
  if (n > 0.66) col = C.sandLit;
  else if (n < 0.34) col = mix(C.sand, C.sandWet, 0.55);
  // Ripples: long shallow arcs, one pixel, widely spaced. Driven by a sine of x
  // alone so they stay parallel — modulating them with 2-D noise as well turned
  // them into camouflage blotches.
  const TAU = Math.PI * 2;
  const ripple = Math.sin((wx * TAU * 2) / TILE) * 2.6 + Math.sin((wx * TAU * 5) / TILE) * 1.1;
  if (Math.abs(((wy + ripple) % 8 + 8) % 8) < 0.8) col = mix(col, C.sandDark, 0.2);
  c.px(px, py, col);
  if (noise(wx * 17, wy * 19) > 0.9955) {
    c.px(px, py, C.stoneMid);
    c.px(px, py - 1, C.stoneLit);
  }
}

/**
 * Rounded cobbles, by Voronoi.
 *
 * The previous version laid stones on a fixed 10 x 7 lattice and the result was
 * brickwork — which is trap §7.2 in STYLE_GUIDE.md, shipped a second time. A
 * cobbled path is round stones of uneven size pressed together, and the honest way
 * to get that is to scatter centres and give every pixel to its nearest one.
 *
 * Joints are only slightly darker than the stones: a near-black joint turns a street
 * seen from above into a wall seen from the front (trap §7.3).
 */
export function stoneTex(c, px, py, wx, wy, v = 0) {
  const CELL = 8;
  let best = 1e9;
  let second = 1e9;
  let bi = 0;
  let bj = 0;
  const gi = Math.floor(wx / CELL);
  const gj = Math.floor(wy / CELL);
  for (let j = gj - 1; j <= gj + 1; j += 1) {
    for (let i = gi - 1; i <= gi + 1; i += 1) {
      // The jitter wraps every four cells — one tile — so stones meet across a
      // tile edge instead of being sliced.
      const wi = ((i % 4) + 4) % 4;
      const wj = ((j % 4) + 4) % 4;
      const jx = i * CELL + 1.5 + noise(wi * 37 + v * 13, wj * 53) * (CELL - 3);
      const jy = j * CELL + 1.5 + noise(wi * 71 + 5, wj * 29 + v * 7) * (CELL - 3);
      const d = Math.hypot(wx - jx, wy - jy);
      if (d < best) { second = best; best = d; bi = i; bj = j; }
      else if (d < second) second = d;
    }
  }
  const key = noise((((bi % 4) + 4) % 4) * 13 + v, (((bj % 4) + 4) % 4) * 91);
  const base = mix(C.stone, key > 0.5 ? C.stoneLit : C.stoneMid, 0.2 + key * 0.45);
  // the joint: where two cells are nearly equidistant
  const joint = second - best;
  if (joint < 1.25) {
    c.px(px, py, mix(base, C.stoneDark, joint < 0.5 ? 0.55 : 0.3));
    return;
  }
  // within one stone, light to the upper left
  const bwi = ((bi % 4) + 4) % 4;
  const bwj = ((bj % 4) + 4) % 4;
  const cxp = bi * CELL + 1.5 + noise(bwi * 37 + v * 13, bwj * 53) * (CELL - 3);
  const cyp = bj * CELL + 1.5 + noise(bwi * 71 + 5, bwj * 29 + v * 7) * (CELL - 3);
  const lit = ((cxp - wx) + (cyp - wy)) / CELL;
  let col = base;
  if (lit > 0.34) col = mix(base, '#FFFFFF', 0.26);
  else if (lit < -0.3) col = mix(base, C.stoneDark, 0.38);
  c.px(px, py, col);
}

export function plankTex(c, px, py, wx, wy) {
  const BW = 8;
  const band = Math.floor(wy / BW);
  const ly = ((wy % BW) + BW) % BW;
  const key = noise(band * 23, Math.floor(wx / 37) * 7);
  const grain = nWood(wx, wy * 4);
  const base = mix(C.wood, key > 0.5 ? C.woodLit : C.woodDark, 0.14 + key * 0.22);
  let col = mix(base, grain > 0.55 ? C.woodLit : C.woodDark, 0.12);
  if (ly === 0) col = mix(base, C.woodPale, 0.5);          // lit top edge of the board
  else if (ly === BW - 1) col = mix(base, C.woodDark, 0.65);  // the joint's shadow
  else if (grain > 0.80) col = mix(base, C.woodDark, 0.28);   // a grain line
  c.px(px, py, col);
  // iron nails, where a board crosses a bearer
  if ((ly === 2 || ly === BW - 3) && ((wx % 37) + 37) % 37 < 2) {
    c.px(px, py, C.iron);
    c.px(px, py - 1, C.ironLit);
  }
}

export function waterTex(c, px, py, wx, wy, frame, v = 0) {
  /*
   * Turquoise, moving, and NOT striped.
   *
   * The first attempt used a single sine of (x, y) and produced hard diagonal
   * barber-pole stripes across the whole sea. What a shallow harbour actually looks
   * like from above is broad patches of depth that drift slowly, with short bright
   * crests travelling across them — two scales, not one, and neither of them a line
   * that crosses the frame.
   */
  const t = frame / 4;
  const depth = nSea[v % nSea.length](wx + frame * 2, wy - frame);
  let col = mix(C.seaMid, C.sea, depth);
  if (depth > 0.70) col = mix(C.sea, C.seaLit, (depth - 0.70) * 2.2);
  else if (depth < 0.30) col = mix(C.seaMid, C.seaDeep, (0.30 - depth) * 2.4);
  c.px(px, py, col);

  // Crests: short horizontal dashes, two or three pixels, drifting right.
  const cx = Math.floor(((((wx - frame * 4) % TILE) + TILE) % TILE) / 4);
  const cy = Math.floor(wy / 2);
  // Rare. At one crest in forty buckets the sea looked like falling snow — and
  // three variants multiplied the problem, because every one of them was adding
  // its own. One or two marks per tile is a sea; ten is static.
  if (noise(cx * 29 + v * 101, cy * 47 + v * 37) > 0.9915 && depth > 0.46) {
    c.px(px, py, C.seaLit);
    c.px(px + 1, py, C.seaShine);
    c.px(px + 2, py, C.seaLit);
  }
  // A specular glint, one pixel, very rare, twinkling between frames.
  if (noise(wx * 7 + Math.floor(t * 101) + v * 53, wy * 13 + v * 29) > 0.9992) {
    c.px(px, py, C.foam);
  }
}

const TEX = {
  grass: grassTex, sand: sandTex, stone: stoneTex, plank: plankTex,
};

/* ───────────────────────── terrain tiles ───────────────────────── */

function baseTile(tex, variant) {
  const c = new Canvas(TILE, TILE);
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) tex(c, x, y, x, y, variant);
  }
  return c;
}

function waterTile(frame, variant = 0) {
  const c = new Canvas(TILE, TILE);
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) waterTex(c, x, y, x, y, frame, variant);
  }
  return c;
}

/**
 * How far the higher material reaches in from one edge, per pixel along that edge.
 *
 * An irregular, repeatable profile. A straight line here is the single clearest
 * "this was tiled by a program" signal there is, and it is also wrong: grass does
 * not end in a straight line anywhere.
 *
 * Seamless: the profile is a function of the world coordinate along the edge, so the
 * next tile's fringe continues this one's.
 */
const nEdge = fbm(14, 7, 0x7C0A);

function reach(t, salt, base = 10) {
  /*
   * Low frequency only. The first version added white noise on top and the
   * coastline came out as a saw blade — every tile edge looked bitten.
   *
   * `base` is how far the material spills, and it is not the same for every
   * material. A coastline wants a deep, soft spill; a cobbled path does not —
   * at base 10 the fringes on both sides of a one-tile path met in the middle
   * and the path stopped being a path and became a grey puddle.
   */
  const a = Math.sin(t * 0.21 + salt * 1.7) * (base > 8 ? 2.4 : 1.5);
  const b = nEdge(t + salt * 23, salt * 11) * (base > 8 ? 4.2 : 2.6) - (base > 8 ? 2.1 : 1.3);
  return Math.round(base + a + b);
}

/**
 * One fringe tile: the higher material spilling in from the directions in `mask`.
 *
 * bit 1 = north, 2 = east, 4 = south, 8 = west.
 *
 * Returns a canvas with alpha everywhere the higher material does NOT cover, so it
 * composites over whatever ground tile happens to be underneath. That is what lets
 * one set of sixteen frames serve every pair of materials.
 */
function fringe(mask, texName, opts = {}) {
  const { foam = false, lip = null, salt = 1, base = 10 } = opts;
  const tex = TEX[texName];
  const c = new Canvas(TILE, TILE);
  const covered = (x, y) => {
    if ((mask & 1) && y < reach(x, salt, base)) return true;
    if ((mask & 4) && y >= TILE - reach(x, salt + 3, base)) return true;
    if ((mask & 8) && x < reach(y, salt + 6, base)) return true;
    if ((mask & 2) && x >= TILE - reach(y, salt + 9, base)) return true;
    return false;
  };

  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (covered(x, y)) tex(c, x, y, x, y);
    }
  }

  // The boundary itself. Two passes: a darker lip just inside the higher material
  // (its own edge turning away from the light), and, for a shoreline, foam just
  // outside it on the water.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (!covered(x, y)) continue;
      const outward = !covered(x, y + 1) || !covered(x, y - 1)
        || !covered(x + 1, y) || !covered(x - 1, y);
      if (!outward) continue;
      if (lip) c.px(x, y, lip);
      if (foam) {
        /*
         * A shoreline is three bands, and leaving any of them out makes the sand
         * look pasted onto the sea: wet sand inside the lip, white water on the
         * lip itself, and a thinning wash of spent foam a pixel or two out.
         */
        c.px(x, y, C.sandWet);
        c.px(x, y - 1, mix(C.sand, C.sandWet, 0.6));
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (covered(x + dx, y + dy)) continue;
          c.px(x + dx, y + dy, C.foam);
          const n = nEdge(x * 2 + dx * 5, y * 2 + dy * 5);
          if (n > 0.42) c.px(x + dx * 2, y + dy * 2, `${C.foam}CC`);
          if (n > 0.66) c.px(x + dx * 3, y + dy * 3, `${C.foam}77`);
          if (n > 0.84) c.px(x + dx * 4, y + dy * 4, `${C.foam}3A`);
        }
      }
    }
  }
  return c;
}

/** A diagonal-only neighbour: a small nub of the higher material in one corner. */
function corner(which, texName, opts = {}) {
  const { foam = false, lip = null } = opts;
  const tex = TEX[texName];
  const c = new Canvas(TILE, TILE);
  const [cx, cy] = [
    [TILE, 0], [TILE, TILE], [0, TILE], [0, 0],   // NE, SE, SW, NW
  ][which];
  const covered = (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    return d < 10 + Math.sin(Math.atan2(y - cy, x - cx) * 5) * 1.8;
  };
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) if (covered(x, y)) tex(c, x, y, x, y);
  }
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (!covered(x, y)) continue;
      const outward = !covered(x, y + 1) || !covered(x, y - 1)
        || !covered(x + 1, y) || !covered(x - 1, y);
      if (!outward) continue;
      if (lip) c.px(x, y, lip);
      if (foam) {
        c.px(x, y, C.sandWet);
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (!covered(x + dx, y + dy)) c.px(x + dx, y + dy, C.foam);
        }
      }
    }
  }
  return c;
}

/* ───────────────────────── the terrain sheet ───────────────────────── */

export function buildTerrain() {
  const tiles = [];
  const push = (name, c) => { tiles.push({ name, c }); };

  // Each variant's four frames are CONSECUTIVE: the renderer animates a cell from
  // its own base index, so variant B's frames must follow variant B's base.
  for (let f = 0; f < 4; f += 1) push(`water${f}`, waterTile(f, 0));
  for (let f = 0; f < 4; f += 1) push(`waterB${f}`, waterTile(f, 1));
  for (let f = 0; f < 4; f += 1) push(`waterC${f}`, waterTile(f, 2));

  for (let v = 0; v < 3; v += 1) push(v ? `sand${v + 1}` : 'sand', baseTile(sandTex, v));
  push('sandWet', (() => {
    const c = baseTile(sandTex, 3);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) c.px(x, y, `${C.seaDeep}33`);
    }
    return c;
  })());

  for (let v = 0; v < 3; v += 1) push(v ? `grass${v + 1}` : 'grass', baseTile(grassTex, v));
  push('grassFlower', (() => {
    const c = baseTile(grassTex, 4);
    const r = rng(0x9E11);
    for (let i = 0; i < 7; i += 1) {
      const x = 3 + Math.floor(r() * 26);
      const y = 3 + Math.floor(r() * 26);
      const col = ['#E8D86A', '#E8E2D0', '#D98FC0'][Math.floor(r() * 3)];
      c.px(x, y, col); c.px(x + 1, y, col); c.px(x, y + 1, col);
      c.px(x, y + 2, C.grassDark);
    }
    return c;
  })());

  for (let v = 0; v < 3; v += 1) push(v ? `cobble${v + 1}` : 'cobble', baseTile(stoneTex, v));
  push('cobbleMoss', (() => {
    const c = baseTile(stoneTex, 3);
    const r = rng(0x3C77);
    for (let i = 0; i < 26; i += 1) {
      const x = Math.floor(r() * TILE);
      const y = Math.floor(r() * TILE);
      c.px(x, y, `${C.grassMid}BB`);
      if (r() > 0.5) c.px(x, y + 1, `${C.grassDark}99`);
    }
    return c;
  })());

  for (let v = 0; v < 3; v += 1) push(v ? `plank${v + 1}` : 'plank', baseTile(plankTex, v));
  push('plankGap', (() => {
    // Dock boards with the sea showing between them: used at the dock's open end.
    const c = baseTile(plankTex, 1);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) if (y > 26) c.clear(x, y);
    }
    return c;
  })());

  // four spare detail tiles
  push('seaweed', (() => {
    const c = baseTile(sandTex, 2);
    const r = rng(0x77AA);
    for (let i = 0; i < 5; i += 1) {
      const x = 4 + Math.floor(r() * 24);
      const y = 8 + Math.floor(r() * 18);
      for (let k = 0; k < 4 + Math.floor(r() * 4); k += 1) {
        c.px(x + Math.round(Math.sin(k) * 2), y + k, k % 2 ? '#3D6B3A' : '#2C5230');
      }
    }
    return c;
  })());
  push('pebbles', (() => {
    const c = baseTile(sandTex, 1);
    const r = rng(0x1234);
    for (let i = 0; i < 9; i += 1) {
      const x = 3 + Math.floor(r() * 26);
      const y = 3 + Math.floor(r() * 26);
      c.rect(x, y, 2, 2, C.stoneMid);
      c.px(x, y, C.stoneLit);
      c.px(x + 1, y + 2, `${C.ink}55`);
    }
    return c;
  })());
  push('puddle', (() => {
    const c = baseTile(stoneTex, 2);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const d = ((x - 15) ** 2) / 100 + ((y - 18) ** 2) / 40;
        if (d < 1) c.px(x, y, `${C.seaMid}88`);
        if (d < 1 && d > 0.75) c.px(x, y, `${C.seaDeep}77`);
        if (d < 0.35 && y < 17) c.px(x, y, `${C.seaShine}66`);
      }
    }
    return c;
  })());
  push('sandTrack', (() => {
    const c = baseTile(sandTex, 0);
    for (let y = 0; y < TILE; y += 1) {
      const w = 4;
      const x0 = 8 + Math.round(Math.sin(y * 0.2) * 2);
      for (let i = 0; i < w; i += 1) c.px(x0 + i, y, `${C.sandDark}77`);
      const x1 = 20 + Math.round(Math.sin(y * 0.2 + 1) * 2);
      for (let i = 0; i < w; i += 1) c.px(x1 + i, y, `${C.sandDark}77`);
    }
    return c;
  })());

  // the fringes: sixteen each, plus four corners each
  for (let m = 0; m < 16; m += 1) {
    push(`grassEdge${m}`, fringe(m, 'grass', { lip: C.grassDark, salt: 1, base: 9 }));
  }
  for (let m = 0; m < 16; m += 1) {
    push(`sandEdge${m}`, fringe(m, 'sand', { foam: true, salt: 4 }));
  }
  for (let m = 0; m < 16; m += 1) {
    push(`cobbleEdge${m}`, fringe(m, 'stone', { lip: C.stoneDark, salt: 7, base: 5 }));
  }
  for (let i = 0; i < 4; i += 1) {
    push(`grassCorner${i}`, corner(i, 'grass', { lip: C.grassDark }));
  }
  for (let i = 0; i < 4; i += 1) {
    push(`sandCorner${i}`, corner(i, 'sand', { foam: true }));
  }
  for (let i = 0; i < 4; i += 1) {
    push(`cobbleCorner${i}`, corner(i, 'stone', { lip: C.stoneDark }));
  }

  return tiles;
}

export const COLS = 8;

/**
 * Pack the terrain tiles into one sheet, eight to a row.
 *
 * Returns the canvas and the name→index map. As with the 16 px tileset, INDEX ORDER
 * IS A CONTRACT: append, never reorder, or every map that refers to a tile by number
 * silently points at something else.
 */
export function buildHarbourSheet() {
  const tiles = buildTerrain();
  const rows = Math.ceil(tiles.length / COLS);
  const sheet = new Canvas(COLS * TILE, rows * TILE);
  const index = {};
  tiles.forEach(({ name, c }, i) => {
    sheet.blit(c, (i % COLS) * TILE, Math.floor(i / COLS) * TILE);
    index[name] = i;
  });
  return { sheet, index, count: tiles.length };
}

/* ───────────────────────── props ─────────────────────────
 *
 * Each is one picture. They are drawn at the size they want to be, not at a multiple
 * of anything, and they carry their own contact shadow.
 */

export function fishHouse() {
  const W = 96;
  const H = 128;
  const c = new Canvas(W, H);
  const GROUND = 120;

  contactShadow(c, 48, GROUND + 2, 44, 6, '55');

  /* stone plinth — the house sits ON something */
  for (let y = 92; y < GROUND; y += 1) {
    for (let x = 8; x < W - 8; x += 1) stoneTex(c, x, y, x * 1 + 5, y);
  }

  /* timber-framed walls */
  c.rect(10, 56, W - 20, 38, C.plaster);
  for (let y = 56; y < 94; y += 1) {
    for (let x = 10; x < W - 10; x += 1) {
      if (noise(x * 3, y * 3) > 0.93) c.px(x, y, C.plasterDark);
    }
  }
  // the frame: corner posts, a head rail, two braces. Danish half-timbering.
  c.rect(10, 56, 5, 38, C.woodDark);
  c.rect(W - 15, 56, 5, 38, C.woodDark);
  c.rect(10, 56, W - 20, 4, C.woodDark);
  c.rect(10, 90, W - 20, 4, C.woodDark);
  c.rect(45, 60, 4, 30, C.woodDark);
  for (let i = 0; i < 18; i += 1) {         // diagonal braces
    c.rect(16 + i, 86 - i, 3, 2, C.woodDark);
    c.rect(W - 19 - i, 86 - i, 3, 2, C.woodDark);
  }
  // light on the top-left of every timber
  for (let y = 56; y < 94; y += 1) {
    for (let x = 10; x < W - 10; x += 1) {
      const i = (y * c.w + x) * 4;
      if (c.data[i] === 0x4E && c.data[i + 1] === 0x31) {
        if (noise(x * 7, y * 11) > 0.7) c.px(x, y, mix(C.woodDark, C.woodLit, 0.3));
      }
    }
  }

  /* door: planks, iron hinges, a stone step */
  c.rect(52, 66, 22, 28, C.woodDark);
  boards(c, 54, 68, 18, 26, 4, C.wood, C.woodLit, C.woodDark);
  c.rect(54, 68, 18, 2, C.woodDark);
  for (const hy of [72, 86]) {
    c.rect(55, hy, 10, 2, C.iron);
    c.px(56, hy, C.ironLit);
  }
  c.rect(68, 80, 2, 2, C.iron);
  c.rect(50, 94, 26, 4, C.stoneLit);
  c.rect(50, 96, 26, 2, C.stoneMid);

  /* window with shutters and a warm pane */
  const win = (wx) => {
    c.rect(wx - 2, 64, 20, 18, C.woodDark);
    c.rect(wx, 66, 16, 14, C.glass);
    for (let y = 66; y < 80; y += 1) {
      for (let x = wx; x < wx + 16; x += 1) {
        if (x - wx + (y - 66) < 9) c.px(x, y, mix(C.glass, '#FFFFFF', 0.35));
      }
    }
    c.vline(wx + 7, 66, 14, C.woodDark);
    c.hline(wx, 72, 16, C.woodDark);
    c.rect(wx - 6, 63, 5, 20, C.roofDark);       // shutters, thrown back
    c.rect(wx + 17, 63, 5, 20, C.roofDark);
    c.vline(wx - 6, 63, 20, mix(C.roofDark, C.roofLit, 0.4));
    c.vline(wx + 17, 63, 20, mix(C.roofDark, C.roofLit, 0.4));
  };
  win(20);

  /* the roof: steep, overhanging, pantiled, with visible rafter ends */
  const EAVE = 56;
  const RIDGE = 14;
  for (let y = RIDGE; y <= EAVE; y += 1) {
    const t = (y - RIDGE) / (EAVE - RIDGE);
    const half = Math.round(16 + t * 32);            // the slope widens to the eaves
    const x0 = 48 - half;
    const x1 = 48 + half;
    const row = Math.floor((y - RIDGE) / 5);
    for (let x = x0; x <= x1; x += 1) {
      // pantiles: a scalloped course every five rows, lit along the top of each
      const inRow = (y - RIDGE) % 5;
      let col = mix(C.roof, C.roofDark, t * 0.35);
      if (inRow === 0) col = mix(C.roofLit, col, 0.35);
      else if (inRow === 4) col = mix(col, C.roofDark, 0.55);
      // the vertical rolls of the pantile
      const roll = ((x + row * 3) % 7 + 7) % 7;
      if (roll === 0) col = mix(col, C.roofDark, 0.5);
      if (roll === 1) col = mix(col, C.roofLit, 0.35);
      c.px(x, y, col);
    }
    // the gable edge, darker, so the roof has an end
    c.px(x0, y, C.roofDark);
    c.px(x1, y, C.roofDark);
  }
  // ridge capping
  c.rect(30, RIDGE - 3, 36, 4, C.roofDark);
  c.hline(30, RIDGE - 3, 36, C.roofLit);
  // the eave: the overhang's shadow, and the rafter ends under it
  c.rect(0, EAVE, W, 3, C.roofDark);
  c.hline(0, EAVE, W, C.roofMid);
  for (let x = 4; x < W - 2; x += 9) {
    c.rect(x, EAVE + 3, 3, 3, C.woodDark);
    c.px(x, EAVE + 3, C.woodLit);
  }
  c.rect(10, EAVE + 6, W - 20, 2, `${C.ink}55`);     // the shadow the overhang throws

  /* chimney, on the left of the ridge where the hearth would be */
  c.rect(24, 2, 14, 20, C.stoneMid);
  for (let y = 2; y < 22; y += 1) {
    for (let x = 24; x < 38; x += 1) stoneTex(c, x, y, x * 2, y * 2);
  }
  c.rect(22, 0, 18, 4, C.stoneLit);
  c.rect(22, 3, 18, 1, C.stoneDark);

  /* a lantern beside the door, and a bench */
  c.rect(78, 64, 2, 8, C.iron);
  c.rect(74, 70, 9, 9, C.iron);
  c.rect(76, 72, 5, 5, C.lamp);
  c.px(78, 74, '#FFF4D8');

  outline(c, C.ink, { skipBottom: false });
  return c;
}

export function dockPier() {
  /*
   * The pier: one picture, three tiles wide and eight deep, running out from the
   * shore to the bottom of the frame.
   *
   * The first version was a plain strip of boards and it read as a brown ribbon
   * laid on the sea. What a pier needs, in order of how much each one is worth:
   *
   *   1. SIDE STRUCTURE. The posts must be visible OUTSIDE the deck, not hidden
   *      under it. They are what says the thing is standing in water rather than
   *      floating on it. The first version drew them and then painted the deck
   *      over the top, which is the same as not drawing them.
   *   2. MOORING POSTS standing proud of the deck, with their own shadows. They
   *      break the silhouette and give the eye something with height.
   *   3. AN END. Plank ends, lit, with the sea darkening beyond them.
   *   4. A SHADOW on the water, offset down and right from the light.
   */
  const W = 96;
  const H = 256;
  const c = new Canvas(W, H);
  const DX0 = 8;                 // the deck's own edges, inside the picture
  const DX1 = W - 8;

  // the shadow the whole structure throws on the water
  for (let y = 10; y < H; y += 1) {
    for (let x = DX0; x < DX1; x += 1) c.px(x + 5, y + 4, `${C.seaDeep}70`);
  }

  // the piles: pairs down each side, standing OUTSIDE the deck so they show
  for (let y = 22; y < H - 10; y += 34) {
    for (const px0 of [1, W - 8]) {
      c.rect(px0, y, 7, 30, C.woodDark);
      c.vline(px0, y, 30, mix(C.woodDark, C.woodLit, 0.4));
      c.vline(px0 + 6, y, 30, mix(C.woodDark, C.ink, 0.4));
      c.rect(px0, y + 19, 7, 4, '#2F5A42');          // weed at the waterline
      c.rect(px0, y + 23, 7, 7, mix(C.woodDark, C.ink, 0.55));
      // a cross brace back under the deck
      for (let i = 0; i < 9; i += 1) {
        c.px(px0 + (px0 < 10 ? 7 + i : -i), y + 4 + i, mix(C.woodDark, C.wood, 0.3));
      }
    }
  }

  // the deck
  for (let y = 4; y < H - 8; y += 1) {
    for (let x = DX0; x < DX1; x += 1) plankTex(c, x, y, x, y);
  }
  // the stringers: a lit one on the left, a dark one on the right, so the deck has
  // a thickness and the light has a direction
  c.rect(DX0, 4, 3, H - 12, mix(C.woodLit, C.wood, 0.45));
  c.rect(DX1 - 3, 4, 3, H - 12, mix(C.woodDark, C.wood, 0.3));
  c.vline(DX1 - 1, 4, H - 12, mix(C.woodDark, C.ink, 0.45));

  // the open end
  c.hline(DX0, H - 9, DX1 - DX0, C.woodPale);
  c.rect(DX0, H - 8, DX1 - DX0, 4, C.woodDark);
  for (let x = DX0 + 2; x < DX1 - 2; x += 7) {
    c.rect(x, H - 8, 3, 4, mix(C.woodDark, C.ink, 0.35));
  }

  /* mooring posts, standing proud of the deck, each with a shadow cast across it */
  const post = (bx, by, h) => {
    for (let i = 0; i < 10; i += 1) c.px(bx + 6 + i, by + i, `${C.ink}44`);  // shadow
    c.rect(bx, by - h, 9, h + 4, C.woodMid);
    c.vline(bx, by - h, h + 4, C.woodPale);
    c.vline(bx + 8, by - h, h + 4, mix(C.woodDark, C.ink, 0.3));
    c.rect(bx - 2, by - h - 4, 13, 5, C.woodLit);          // the cap
    c.rect(bx - 2, by - h, 13, 1, C.woodDark);
    for (let a = 0; a < 360; a += 7) {                      // a warp turned round it
      const rad = (a * Math.PI) / 180;
      c.px(bx + 4 + Math.round(Math.cos(rad) * 6), by - Math.round(h * 0.45)
        + Math.round(Math.sin(rad) * 2.2), a % 28 < 14 ? C.rope : C.ropeDark);
    }
  };
  post(DX0 + 2, H - 20, 20);
  post(DX1 - 13, H - 72, 18);
  post(DX0 + 2, H - 136, 18);

  outline(c, C.ink, { skipBottom: true });
  return c;
}

export function boatSmack() {
  /*
   * A decked fishing smack, moored. The big boat of the pair, seen from the side.
   *
   * Two things this drawing has already got wrong once each:
   *
   *   - THE HULL IS A LENS, not an ellipse. The gunwale rises towards bow and
   *     stern and the keel drops amidships, and the two curves meet at a point at
   *     each end. Drawn as an ellipse with a pale rim it came out as a saucer.
   *   - A FURLED SAIL IS ONE MASS. Boom, bundle and ties at even spacing read as a
   *     rope ladder. The bundle is thickest amidships, tapers to each end, and has
   *     three ties at uneven intervals.
   */
  const W = 128;
  const H = 96;
  const c = new Canvas(W, H);
  const X0 = 10;
  const X1 = W - 10;

  const t = (x) => (x - X0) / (X1 - X0);
  const gunwale = (x) => 46 + 9 * Math.sin(t(x) * Math.PI);
  const keel = (x) => gunwale(x) + 21 * Math.sin(t(x) * Math.PI) ** 0.45;

  // the shadow in the water
  for (let x = X0; x < X1; x += 1) {
    for (let y = keel(x) - 3; y < keel(x) + 4; y += 1) c.px(x + 5, y + 2, `${C.seaDeep}70`);
  }

  // the hull
  for (let x = X0; x <= X1; x += 1) {
    const top = Math.round(gunwale(x));
    const bot = Math.round(keel(x));
    for (let y = top; y <= bot; y += 1) {
      const u = (y - top) / Math.max(1, bot - top);
      let col = mix('#33485A', '#141F29', u * 1.05);
      if (u < 0.16) col = '#4A697F';
      c.px(x, y, col);
    }
    if (bot - top > 3) {
      c.px(x, top, '#EDE7D4');                 // the white strake along the sheer
      c.px(x, top + 1, '#A89F8C');
      c.px(x, bot - 1, '#8E3B33');             // the red boot-top at the waterline
      c.px(x, bot, '#58241F');
    }
  }

  // the deck, a narrow band showing over the near rail amidships
  for (let x = X0 + 16; x < X1 - 16; x += 1) {
    const top = Math.round(gunwale(x));
    for (let y = top + 2; y < top + 6; y += 1) plankTex(c, x, y, x, y);
  }

  // the wheelhouse, aft
  const WH = X1 - 34;
  c.rect(WH, 44, 20, 14, '#2B4152');
  c.rect(WH + 2, 46, 16, 8, C.woodMid);
  c.rect(WH + 4, 48, 6, 5, C.glass);
  c.px(WH + 4, 48, '#CFEAEC');
  c.rect(WH, 41, 20, 4, '#1B2A36');
  c.hline(WH, 41, 20, '#3D5668');

  // mast and boom
  c.rect(52, 6, 5, 48, C.woodMid);
  c.vline(52, 6, 48, C.woodPale);
  c.vline(56, 6, 48, C.woodDark);
  c.rect(26, 38, 60, 4, C.woodDark);
  c.hline(26, 38, 60, C.woodLit);

  // the sail, furled onto the boom as one tapering bundle
  for (let x = 28; x < 84; x += 1) {
    const u = (x - 28) / 56;
    const h = Math.round(3 + 8 * Math.sin(u * Math.PI) ** 0.75);
    for (let y = 38 - h; y < 38; y += 1) {
      const vv = (y - (38 - h)) / Math.max(1, h);
      c.px(x, y, vv < 0.28 ? '#E8E0C8' : mix(C.cloth, C.clothDark, vv));
    }
  }
  for (const gx of [37, 54, 73]) {
    const u = (gx - 28) / 56;
    const h = Math.round(3 + 8 * Math.sin(u * Math.PI) ** 0.75);
    c.vline(gx, 38 - h - 1, h + 2, C.ropeDark);
  }

  // standing rigging, down to each rail
  for (let i = 0; i < 32; i += 1) {
    c.px(52 - Math.round(i * 0.95), 10 + i, C.ropeDark);
    c.px(57 + Math.round(i * 1.05), 10 + i, C.ropeDark);
  }
  c.rect(50, 2, 9, 5, '#8E3B33');

  // gear: a pot forward and a coiled warp aft
  c.rect(30, 50, 13, 9, C.woodDark);
  boards(c, 31, 51, 11, 7, 2, C.wood, C.woodLit, C.woodDark);
  c.disc(92, 56, 5, C.rope);
  c.disc(92, 56, 3, C.ropeDark);

  outline(c, C.ink);
  return c;
}

export function boatDinghy() {
  /*
   * An open clinker rowing boat, seen from above and slightly ahead.
   *
   * The first attempt drew it in pure side view and it read as a floating log: no
   * interior, so no boat. What makes a small boat recognisable from this camera is
   * that you can see INTO it — the dark well, the thwarts across it, the pale
   * gunwale running round the whole rim. The hull is almost incidental.
   */
  const W = 96;
  const H = 64;
  const c = new Canvas(W, H);
  const CX = 48;
  const CY = 34;
  const RX = 42;
  const RY = 15;

  // the shadow it throws in the water
  for (let y = -RY; y <= RY; y += 1) {
    for (let x = -RX; x <= RX; x += 1) {
      if ((x * x) / (RX * RX) + (y * y) / (RY * RY) > 1) continue;
      c.px(CX + x + 4, CY + y + 5, `${C.seaDeep}77`);
    }
  }

  // the hull: an ellipse drawn out to a point at each end
  const halfAt = (x) => {
    const t = (x - CX) / RX;
    if (Math.abs(t) > 1) return -1;
    // a sheer that is fuller amidships and comes to a stem fore and aft
    return RY * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.18 * Math.abs(t));
  };
  for (let x = CX - RX; x <= CX + RX; x += 1) {
    const half = halfAt(x);
    if (half < 0) continue;
    for (let y = Math.round(CY - half); y <= Math.round(CY + half); y += 1) {
      const u = (y - (CY - half)) / (half * 2);
      // outer hull: lit along the near gunwale, dark along the far one
      c.px(x, y, mix(C.woodPale, C.woodDark, u * 0.9));
    }
  }
  // the well: a second, smaller ellipse, dark, so you look down into the boat
  for (let x = CX - RX + 7; x <= CX + RX - 7; x += 1) {
    const half = halfAt(x) - 4.5;
    if (half <= 0) continue;
    for (let y = Math.round(CY - half); y <= Math.round(CY + half); y += 1) {
      const u = (y - (CY - half)) / (half * 2);
      c.px(x, y, mix('#4A3321', '#2A1B10', u * 0.6 + 0.2));
    }
  }
  // clinker strakes: two pale lines following the sheer on the near side
  for (let x = CX - RX + 2; x <= CX + RX - 2; x += 1) {
    const half = halfAt(x);
    if (half <= 0) continue;
    c.px(x, Math.round(CY + half), mix(C.woodDark, C.ink, 0.35));
    c.px(x, Math.round(CY + half - 2), mix(C.woodLit, C.woodPale, 0.5));
    c.px(x, Math.round(CY - half), mix(C.woodPale, '#FFFFFF', 0.25));
  }
  // thwarts
  for (const tx of [CX - 20, CX, CX + 20]) {
    const half = halfAt(tx) - 4;
    c.rect(tx - 2, Math.round(CY - half), 5, Math.round(half * 2), C.woodLit);
    c.vline(tx - 2, Math.round(CY - half), Math.round(half * 2), C.woodPale);
  }
  // oars, shipped along the inside, blades over the stern
  for (let i = 0; i < 60; i += 1) {
    c.px(CX - 28 + i, CY - 6 + Math.round(i * 0.14), C.woodPale);
    c.px(CX - 28 + i, CY - 5 + Math.round(i * 0.14), C.woodMid);
  }
  c.rect(CX + 30, CY + 1, 11, 5, C.woodPale);
  c.rect(CX + 30, CY + 5, 11, 1, C.woodMid);
  // a painter made fast to the stem
  for (let i = 0; i < 16; i += 1) c.px(CX - RX - i, CY - 2 - Math.round(i * 0.4), C.rope);

  outline(c, C.ink);
  return c;
}

export function netRack() {
  const W = 96;
  const H = 80;
  const c = new Canvas(W, H);
  const GROUND = 74;

  contactShadow(c, 48, GROUND + 1, 36, 4, '44');

  // two A-frames and a crossbar
  const leg = (x0, lean) => {
    for (let i = 0; i < 48; i += 1) {
      const x = x0 + Math.round(i * lean);
      c.rect(x, GROUND - i, 4, 2, C.woodDark);
      c.px(x, GROUND - i, C.woodLit);
    }
  };
  leg(10, 0.18); leg(30, -0.18);
  leg(62, 0.18); leg(82, -0.18);
  c.rect(8, 24, W - 16, 5, C.wood);
  c.hline(8, 24, W - 16, C.woodPale);
  c.hline(8, 28, W - 16, C.woodDark);

  /* the net: a real mesh with holes, not a textured rectangle. The holes are the
   * point — a net you cannot see through is a tarpaulin. */
  for (let y = 29; y < 68; y += 1) {
    for (let x = 12; x < W - 12; x += 1) {
      const sag = Math.round(5 * Math.sin(((x - 12) / (W - 24)) * Math.PI));
      const yy = y + sag;
      if (yy > 70) continue;
      const on = ((x + yy) % 4 === 0) || ((x - yy) % 4 === 0);
      if (!on) continue;
      const edgeFade = yy > 62 && noise(x * 3, yy * 3) > 0.5;
      if (edgeFade) continue;
      c.px(x, yy, (x + yy) % 8 === 0 ? C.ropeDark : C.rope);
    }
  }
  // cork floats threaded along the top, and two weights at the bottom
  for (let x = 14; x < W - 12; x += 7) {
    c.rect(x, 29, 4, 3, '#C2713F');
    c.px(x, 29, '#E09A62');
  }
  for (const wx of [26, 58]) {
    c.disc(wx, 68, 3, C.stoneMid);
    c.disc(wx - 1, 67, 1, C.stoneLit);
  }

  outline(c, C.ink);
  return c;
}

export function treeAlder() {
  const W = 96;
  const H = 128;
  const c = new Canvas(W, H);
  const GROUND = 122;

  contactShadow(c, 48, GROUND, 22, 5, '55');

  // trunk: two-tone, leaning very slightly, with root flare
  for (let y = 60; y < GROUND; y += 1) {
    const t = (y - 60) / (GROUND - 60);
    const halfW = 3 + t * t * 6;
    for (let x = Math.round(48 - halfW); x <= Math.round(48 + halfW); x += 1) {
      const u = (x - (48 - halfW)) / (halfW * 2);
      let col = mix('#6B4A2C', '#3A2615', u);
      if (u < 0.25) col = '#8A6038';
      if (noise(x * 3, y) > 0.9) col = mix(col, '#2A1A0E', 0.5);
      c.px(x, y, col);
    }
  }

  /* canopy: four overlapping masses, each lit from the upper left.
   * Layered rather than one blob — a single disc of green is a bush on a stick. */
  const blobs = [
    [30, 54, 22], [66, 50, 20], [48, 34, 26], [34, 30, 16], [64, 28, 15], [48, 62, 20],
  ];
  for (const [bx, by, br] of blobs) {
    for (let y = -br; y <= br; y += 1) {
      for (let x = -br; x <= br; x += 1) {
        const d = Math.hypot(x, y * 1.15);
        const wob = noise((bx + x) * 2, (by + y) * 2) * 3;
        if (d > br - 1 + wob - 1.5) continue;
        const lit = (-x - y) / br;             // upper-left is lit
        let col = C.leafMid;
        if (lit > 0.55) col = C.leafLit;
        else if (lit > 0.1) col = C.leaf;
        else if (lit < -0.45) col = C.leafDark;
        c.px(bx + x, by + y, col);
      }
    }
  }
  // clumps of lighter leaves on the sunny shoulders, to break the silhouette up
  const r = rng(0x4411);
  for (let i = 0; i < 90; i += 1) {
    const x = Math.floor(r() * W);
    const y = Math.floor(r() * 80) + 14;
    const idx = (y * W + x) * 4;
    if (c.data[idx + 3] === 0) continue;
    const up = (48 - x) + (60 - y);
    if (up > 20 && r() > 0.45) c.px(x, y, C.leafLit);
    if (up > 60 && r() > 0.7) c.px(x, y, '#8FCB63');
    if (up < -30 && r() > 0.6) c.px(x, y, C.leafDark);
  }

  outline(c, C.ink);
  return c;
}

export function bushes() {
  const W = 64;
  const H = 48;
  const c = new Canvas(W * 3, H);
  const shapes = [
    [[16, 30, 13], [32, 26, 15], [46, 32, 11]],
    [[20, 32, 11], [38, 30, 13]],
    [[14, 34, 9], [30, 30, 14], [48, 33, 12], [38, 22, 9]],
  ];
  shapes.forEach((blobs, i) => {
    const ox = i * W;
    contactShadow(c, ox + 32, 44, 22, 4, '44');
    for (const [bx, by, br] of blobs) {
      for (let y = -br; y <= br; y += 1) {
        for (let x = -br; x <= br; x += 1) {
          const d = Math.hypot(x, y * 1.2);
          const wob = noise((bx + x) * 3, (by + y) * 3) * 2.5;
          if (d > br - 1 + wob - 1.2) continue;
          const lit = (-x - y) / br;
          let col = C.leafMid;
          if (lit > 0.5) col = C.leafLit;
          else if (lit > 0.05) col = C.leaf;
          else if (lit < -0.4) col = C.leafDark;
          c.px(ox + bx + x, by + y, col);
        }
      }
    }
    // a few berries on the third variant
    if (i === 2) {
      const r = rng(0x88 + i);
      for (let k = 0; k < 6; k += 1) {
        const x = ox + 16 + Math.floor(r() * 32);
        const y = 22 + Math.floor(r() * 14);
        if (c.data[((y * c.w) + x) * 4 + 3] === 0) continue;
        c.px(x, y, '#C4414B');
        c.px(x, y - 1, '#E0666A');
      }
    }
  });
  outline(c, C.ink);
  return c;
}

export function rocks() {
  /*
   * Two clusters of shore boulders, 64 x 40 each.
   *
   * They do two jobs: they break up the long unvarying run of the coastline, and
   * they give the grass above it something that is not a plant. A landscape made
   * entirely of one kind of object reads as wallpaper however well each object is
   * drawn.
   */
  const FW = 64;
  const c = new Canvas(FW * 2, 40);
  const groups = [
    [[20, 28, 11], [38, 30, 8], [30, 22, 7]],
    [[26, 29, 9], [40, 27, 6], [16, 31, 5]],
  ];
  groups.forEach((g, i) => {
    const ox = i * FW;
    contactShadow(c, ox + 30, 37, 20, 4, '55');
    for (const [bx, by, br] of g) {
      for (let y = -br; y <= br; y += 1) {
        for (let x = -br; x <= br; x += 1) {
          const d = Math.hypot(x, y * 1.35);
          const wob = noise((bx + x) * 4, (by + y) * 4) * 2.2;
          if (d > br - 1 + wob - 1.4) continue;
          const lit = (-x - y * 1.4) / br;
          let col = C.stone;
          if (lit > 0.5) col = mix(C.stoneLit, '#FFFFFF', 0.18);
          else if (lit > 0.05) col = C.stoneLit;
          else if (lit < -0.35) col = C.stoneDark;
          else col = C.stoneMid;
          c.px(ox + bx + x, by + y, col);
        }
      }
    }
    // a little weed and lichen where the rock meets the ground
    const r = rng(0x5151 + i);
    for (let k = 0; k < 22; k += 1) {
      const x = ox + 10 + Math.floor(r() * 44);
      const y = 30 + Math.floor(r() * 8);
      if (c.data[((y * c.w) + x) * 4 + 3] === 0) continue;
      c.px(x, y, r() > 0.5 ? '#3D6B3A' : '#2C5230');
    }
  });
  outline(c, C.ink);
  return c;
}

export function smalls() {
  /* Eight small objects in one strip, 32 x 40 each.
   * These are the things that make a working harbour look worked in. */
  const FW = 32;
  const FH = 40;
  const c = new Canvas(FW * 8, FH);
  const at = (i) => i * FW;
  const G = 36;                       // the ground line within each frame

  // 0 — a plain crate
  {
    const x = at(0) + 5;
    contactShadow(c, at(0) + 16, G, 11, 3, '55');
    c.rect(x, G - 20, 22, 20, C.wood);
    boards(c, x, G - 20, 22, 20, 3, C.wood, C.woodLit, C.woodDark);
    c.frame(x, G - 20, 22, 20, C.woodDark);
    c.rect(x + 2, G - 18, 18, 3, C.woodPale);         // the lid's lit face
    for (let i = 0; i < 18; i += 1) c.px(x + 2 + i, G - 20 + i * 0.9, C.woodDark);
  }
  // 1 — a fish crate, with the catch in it
  {
    const x = at(1) + 4;
    contactShadow(c, at(1) + 16, G, 12, 3, '55');
    c.rect(x, G - 14, 24, 14, C.woodPale);
    boards(c, x, G - 14, 24, 14, 3, C.woodPale, '#EFD5A4', C.woodMid);
    c.frame(x, G - 14, 24, 14, C.woodDark);
    for (let i = 0; i < 4; i += 1) {                   // herring, silver-blue
      const fx = x + 2 + i * 5;
      c.rect(fx, G - 18, 5, 3, '#9FB6C4');
      c.px(fx, G - 18, '#D6E4EC');
      c.px(fx + 4, G - 17, '#5E7486');
      c.px(fx + 1, G - 17, '#2B3A46');
    }
  }
  // 2 — a barrel, with a belly
  {
    const cx = at(2) + 16;
    contactShadow(c, cx, G, 9, 3, '55');
    for (let y = G - 24; y < G; y += 1) {
      const t = (y - (G - 24)) / 24;
      const half = Math.round(6 + 3 * Math.sin(t * Math.PI));
      for (let x = cx - half; x <= cx + half; x += 1) {
        const u = (x - (cx - half)) / (half * 2);
        c.px(x, y, mix(C.woodLit, C.woodDark, u * 0.9 + 0.05));
        if ((x - cx + 20) % 5 === 0) c.px(x, y, mix(C.woodDark, C.wood, 0.4));
      }
    }
    for (const hy of [G - 21, G - 13, G - 4]) {        // iron hoops
      const t = (hy - (G - 24)) / 24;
      const half = Math.round(6 + 3 * Math.sin(t * Math.PI));
      c.rect(cx - half, hy, half * 2 + 1, 2, C.iron);
      c.px(cx - half + 1, hy, C.ironLit);
    }
    for (let x = cx - 6; x <= cx + 6; x += 1) {        // the rim, looked down into
      c.px(x, G - 25, C.woodPale);
      c.px(x, G - 24, mix(C.woodDark, C.ink, 0.3));
    }
  }
  // 3 — two barrels, one on its side
  {
    const x = at(3);
    contactShadow(c, x + 16, G, 13, 3, '55');
    for (let y = G - 13; y < G; y += 1) {
      for (let px = x + 3; px < x + 24; px += 1) {
        const u = (y - (G - 13)) / 13;
        c.px(px, y, mix(C.woodLit, C.woodDark, u));
      }
    }
    c.rect(x + 3, G - 13, 21, 1, C.woodPale);
    for (const hx of [x + 7, x + 19]) c.rect(hx, G - 13, 2, 13, C.iron);
    for (let y = G - 13; y < G; y += 1) {              // the end, an ellipse
      const t = (y - (G - 13)) / 13 - 0.5;
      const half = Math.round(4 * Math.sqrt(Math.max(0, 1 - 4 * t * t)));
      for (let k = -half; k <= half; k += 1) c.px(x + 24 + Math.abs(k) * 0, y, C.woodMid);
      c.px(x + 25, y, mix(C.woodDark, C.ink, 0.2));
    }
    c.disc(x + 24, G - 7, 5, C.woodMid);
    c.disc(x + 24, G - 7, 3, C.woodDark);
  }
  // 4 — a glass float in a net bag
  {
    const cx = at(4) + 16;
    contactShadow(c, cx, G, 8, 3, '55');
    c.disc(cx, G - 9, 9, '#2E7F86');
    c.disc(cx - 2, G - 11, 5, '#51AEA8');
    c.disc(cx - 3, G - 12, 2, '#BFEDE4');
    for (let a = 0; a < 360; a += 12) {                // the netting over it
      const rad = (a * Math.PI) / 180;
      c.px(cx + Math.round(Math.cos(rad) * 9), G - 9 + Math.round(Math.sin(rad) * 9), C.ropeDark);
      c.px(cx + Math.round(Math.cos(rad) * 5), G - 9 + Math.round(Math.sin(rad) * 5), C.rope);
    }
  }
  // 5 — a coil of rope
  {
    const cx = at(5) + 16;
    contactShadow(c, cx, G, 10, 3, '44');
    for (let ring = 10; ring > 2; ring -= 3) {
      for (let a = 0; a < 360; a += 4) {
        const rad = (a * Math.PI) / 180;
        const x = cx + Math.round(Math.cos(rad) * ring);
        const y = G - 5 + Math.round(Math.sin(rad) * ring * 0.45);
        c.px(x, y, a % 24 < 12 ? C.rope : C.ropeDark);
        c.px(x, y - 1, mix(C.rope, '#FFFFFF', 0.25));
      }
    }
  }
  // 6 — a mooring bollard with a warp round it
  {
    const cx = at(6) + 16;
    contactShadow(c, cx, G, 8, 3, '55');
    for (let y = G - 22; y < G; y += 1) {
      const half = y < G - 19 ? 7 : 5;
      for (let x = cx - half; x <= cx + half; x += 1) {
        const u = (x - (cx - half)) / (half * 2);
        c.px(x, y, mix(C.woodLit, C.woodDark, u));
      }
    }
    c.rect(cx - 7, G - 22, 15, 3, C.woodPale);
    for (let a = 0; a < 360; a += 6) {
      const rad = (a * Math.PI) / 180;
      c.px(cx + Math.round(Math.cos(rad) * 6), G - 12 + Math.round(Math.sin(rad) * 2.4), C.rope);
      c.px(cx + Math.round(Math.cos(rad) * 6), G - 9 + Math.round(Math.sin(rad) * 2.4), C.ropeDark);
    }
  }
  // 7 — a harbour lamp
  {
    const cx = at(7) + 16;
    contactShadow(c, cx, G, 6, 2, '55');
    c.rect(cx - 2, G - 28, 4, 28, C.iron);
    c.vline(cx - 2, G - 28, 28, C.ironLit);
    c.rect(cx - 5, G - 36, 11, 9, C.iron);
    c.rect(cx - 3, G - 34, 7, 6, C.lamp);
    c.rect(cx - 2, G - 33, 4, 3, '#FFF6E0');
    c.rect(cx - 6, G - 38, 13, 3, C.iron);
    c.px(cx, G - 39, C.iron);
    c.rect(cx - 6, G - 4, 13, 4, C.iron);
    c.hline(cx - 6, G - 4, 13, C.ironLit);
  }

  outline(c, C.ink);
  return c;
}

/* ───────────────────────── the investigator, at harbour scale ─────────────────────
 *
 * 32 x 48. The old actor was 16 x 24 and at this tile size he was a thumbprint.
 * Four rows — down, left, right, up — six columns: four walk, two idle.
 *
 * He is the one crossing of the two colour families in this game: nineteenth-century
 * wool and oilskin everywhere, and one saturated cyan instrument at his hip. See
 * STYLE_GUIDE §1.
 */
export function actorInvestigator() {
  const FW = 32;
  const FH = 48;
  const COLS = 6;
  const sheet = new Canvas(FW * COLS, FH * 4);

  const COAT = '#2F4A5C';
  const COAT_LIT = '#436A80';
  const COAT_DARK = '#1E3140';
  const TROUSER = '#473A2E';
  const TROUSER_LIT = '#5E4D3C';
  const BOOT = '#2A2019';
  const HAIR = '#3B2A1C';
  const HAIR_LIT = '#5A4228';

  /**
   * @param dir 0 down, 1 left, 2 right, 3 up
   * @param phase -1 left foot forward, 0 passing, 1 right foot forward
   * @param bob 0 or 1 px
   */
  const frame = (dir, phase, bob) => {
    const c = new Canvas(FW, FH);
    const CX = 16;
    const GROUND = 45;
    const side = dir === 1 || dir === 2;
    const back = dir === 3;

    contactShadow(c, CX, GROUND + 1, 8, 2, '44');

    // legs
    const stride = phase * 3;
    const legY = 32 - bob;
    const drawLeg = (x, fwd) => {
      c.rect(x, legY, 5, 10 - Math.abs(fwd), TROUSER);
      c.vline(x, legY, 10 - Math.abs(fwd), TROUSER_LIT);
      c.rect(x + (fwd > 0 ? 1 : -1), legY + 10 - Math.abs(fwd), 6, 4, BOOT);
    };
    if (side) {
      drawLeg(CX - 4 + stride, stride);
      drawLeg(CX - 2 - stride, -stride);
    } else {
      drawLeg(CX - 7, -stride);
      drawLeg(CX + 2, stride);
    }

    // the coat: long, flared at the hem, the silhouette that says "not from here"
    const torsoY = 18 - bob;
    for (let y = torsoY; y < 34 - bob; y += 1) {
      const t = (y - torsoY) / 16;
      const half = Math.round((side ? 4 : 6) + t * 3);
      for (let x = CX - half; x <= CX + half; x += 1) {
        const u = (x - (CX - half)) / (half * 2);
        let col = mix(COAT_LIT, COAT_DARK, u * 0.85 + 0.08);
        if (!side && !back && Math.abs(x - CX) < 2 && y > torsoY + 3) col = COAT_DARK;
        c.px(x, y, col);
      }
    }
    // collar, turned up
    c.rect(CX - 6, torsoY - 1, 13, 3, COAT_DARK);
    c.hline(CX - 6, torsoY - 1, 13, COAT_LIT);
    if (!back) {
      c.rect(CX - 3, torsoY + 1, 7, 3, '#C9C2AE');      // a pale shirt at the throat
    }
    // buttons
    if (!side && !back) {
      for (let y = torsoY + 6; y < 30 - bob; y += 4) c.px(CX + 1, y, '#C9A24A');
    }

    // arms, swinging opposite to the legs
    const armSwing = -phase * 2;
    const armY = torsoY + 3;
    const drawArm = (x, s) => {
      c.rect(x, armY + s, 4, 10, COAT);
      c.vline(x, armY + s, 10, COAT_LIT);
      c.rect(x, armY + s + 10, 4, 3, C.skin);          // the hand
      c.px(x, armY + s + 10, mix(C.skin, '#FFFFFF', 0.3));
    };
    if (side) {
      drawArm(CX - 2, armSwing);
    } else {
      drawArm(CX - 10, armSwing);
      drawArm(CX + 6, -armSwing);
    }

    // the instrument at his hip — the only saturated thing on the sprite
    if (!back) {
      const ix = side ? (dir === 1 ? CX - 8 : CX + 4) : CX + 6;
      c.rect(ix, torsoY + 10, 5, 6, '#15323A');
      c.rect(ix + 1, torsoY + 11, 3, 3, C.cyan);
      c.px(ix + 1, torsoY + 11, '#BFFFF6');
      c.px(ix + 2, torsoY + 15, '#1B6E72');
    }

    // head
    const headY = 8 - bob;
    c.rect(CX - 5, headY, 11, 11, C.skin);
    for (let y = headY; y < headY + 11; y += 1) {       // the shaded side of the face
      for (let x = CX + 1; x <= CX + 5; x += 1) {
        if (noise(x, y) >= 0) c.px(x, y, mix(C.skin, C.skinDark, (x - CX) / 7));
      }
    }
    // hair: short, parted, with a lit edge where the light lands
    c.rect(CX - 6, headY - 2, 13, 5, HAIR);
    c.hline(CX - 6, headY - 2, 13, HAIR_LIT);
    c.rect(CX - 6, headY, 2, 6, HAIR);
    c.rect(CX + 5, headY, 2, 6, HAIR);
    if (back) {
      c.rect(CX - 6, headY - 2, 13, 11, HAIR);
      c.hline(CX - 6, headY - 2, 13, HAIR_LIT);
    }

    // face. Two pixels of eye is all it takes, and one more is a mistake.
    if (!back) {
      if (side) {
        const ex = dir === 1 ? CX - 3 : CX + 2;
        c.px(ex, headY + 4, '#2A2028');
        c.px(ex, headY + 5, `${C.skinDark}99`);
      } else {
        c.px(CX - 3, headY + 4, '#2A2028');
        c.px(CX + 3, headY + 4, '#2A2028');
        c.px(CX - 3, headY + 5, `${C.skinDark}77`);
        c.px(CX + 3, headY + 5, `${C.skinDark}77`);
        c.hline(CX - 1, headY + 8, 3, C.skinDark);      // the mouth
      }
    }

    outline(c, C.ink);
    return c;
  };

  // down, left, right (mirrored from left), up
  const walkPhases = [-1, 0, 1, 0];
  for (let dir = 0; dir < 4; dir += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const isIdle = col >= 4;
      const phase = isIdle ? 0 : walkPhases[col];
      const bob = isIdle ? (col === 5 ? 1 : 0) : (col % 2 === 1 ? 1 : 0);
      let f = frame(dir === 2 ? 1 : dir, phase, bob);
      if (dir === 2) {
        // Right is left, mirrored. Drawing it separately guarantees the two sides
        // disagree somewhere, and the disagreement is always visible in motion.
        const m = new Canvas(FW, FH);
        for (let y = 0; y < FH; y += 1) {
          for (let x = 0; x < FW; x += 1) {
            const i = (y * FW + (FW - 1 - x)) * 4;
            const o = (y * FW + x) * 4;
            m.data[o] = f.data[i];
            m.data[o + 1] = f.data[i + 1];
            m.data[o + 2] = f.data[i + 2];
            m.data[o + 3] = f.data[i + 3];
          }
        }
        f = m;
      }
      sheet.blit(f, col * FW, dir * FH);
    }
  }
  return sheet;
}
