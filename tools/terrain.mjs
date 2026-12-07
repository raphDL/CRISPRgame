/*
 * The terrain half of sheet integration: getting a drawn tile onto a grid.
 *
 * Lifted out of slice-terrain.mjs when a second terrain sheet arrived. Three
 * jobs, each with a reason written next to it below: AREA-AVERAGE DOWNSCALE,
 * because the supplied tiles are ~123 px on an irregular pitch and the grid is
 * 64; WRAPPING, because they were drawn as cards and do not repeat; and
 * STENCIL FRINGES, because no supplied sheet carries the twenty transition
 * tiles per material that the terrain system wants.
 *
 * Everything is a factory taking the sheet and its numbers, so two sheets with
 * different tile pitches can use the same code without one of them quietly
 * getting the other's constants.
 */

import { Canvas, rng } from './png.mjs';

/**
 * Area-average a source rectangle down into a w x h square.
 *
 * `inset` crops each tile inside its own drawn border first: every tile on
 * these sheets is drawn as a CARD, with a dark slightly scalloped contour all
 * the way round. That contour is right for a sheet you look at and wrong for a
 * tile you lay next to itself — repeated across open ground it draws a grid
 * over the whole scene, which is precisely the failure the first harbour
 * prototype was rejected for.
 *
 * The downscale is an area average, not nearest-neighbour: nearest on a
 * non-integer ratio drops a regular pattern of rows, which reads as a moire
 * across open ground.
 */
export function downscaler(src, inset) {
  return function downscale(raw, w, h) {
  const box = {
    x: raw.x + inset, y: raw.y + inset, w: raw.w - inset * 2, h: raw.h - inset * 2,
  };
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
          r += src.data[s]; g += src.data[s + 1]; b += src.data[s + 2]; a += src.data[s + 3];
          n += 1;
        }
      }
      const d = (ty * w + tx) * 4;
      c.data[d] = Math.round(r / n);
      c.data[d + 1] = Math.round(g / n);
      c.data[d + 2] = Math.round(b / n);
      // Terrain is opaque by definition: a tile with a soft edge would show the
      // scene's background through the ground.
      c.data[d + 3] = a / n > 128 ? 255 : 0;
    }
  }
  return c;
}
}

/*
 * Make a tile wrap.
 *
 * These tiles were drawn as single cards, not as a repeating pattern, so their
 * left edge has nothing to do with their right. Laid out across a basin of open
 * water that shows up as a hard horizontal line every 64 px, and the eye reads
 * the grid rather than the sea.
 *
 * The cure is to scale the source to tile + blend rather than tile, and then
 * fold the surplus band back over the opposite edge with a linear cross-fade.
 * Column 0 of the result is pure column `tile` of the oversized image, and
 * column `blend` is pure column `blend`; in between they mix. So the tile's left edge is
 * literally continuous with its own right edge, and the middle 40 px are
 * untouched. The same again vertically.
 *
 * This is cheap and it is not magic: on a texture with large features — the
 * planks, the cobbles — it softens the join rather than hiding it. On noise,
 * which is what water, grass and sand are, it is invisible.
 */
export function wrapper(tile, blend) {
  return function wrap(big) {
  const c = new Canvas(tile, tile);
  const at = (x, y) => (y * big.w + x) * 4;
  for (let y = 0; y < tile; y += 1) {
    for (let x = 0; x < tile; x += 1) {
      const fx = x < blend ? x / blend : 1;
      const fy = y < blend ? y / blend : 1;
      const d = (y * tile + x) * 4;
      /*
       * Only sample the surplus band where it is actually mixed in. Reading it
       * everywhere and multiplying by a zero weight looks equivalent and is not:
       * past x = blend the partner column is off the end of `big`, so the read
       * is undefined, and 0 * undefined is NaN, which writes a black pixel.
       */
      for (let k = 0; k < 3; k += 1) {
        const row = (yy) => (fx === 1
          ? big.data[at(x, yy) + k]
          : big.data[at(x, yy) + k] * fx + big.data[at(x + tile, yy) + k] * (1 - fx));
        c.data[d + k] = Math.round(fy === 1 ? row(y) : row(y) * fy + row(y + tile) * (1 - fy));
      }
      c.data[d + 3] = 255;
    }
  }
  return c;
}
}

/* ───────────────────── fringes, from reusable masks ─────────────────────
 *
 * THE QUESTION: does a material need its own hand-drawn transition tiles, or
 * can ONE set of stencils be re-used to cut any material's own texture into a
 * fringe?
 *
 * THE ANSWER: one set is enough, and this is it.
 *
 * `src/game/systems/terrain.ts` draws a boundary by letting the higher material
 * spill over the lower one, using sixteen pieces — one per combination of the
 * four sides it arrives from — plus four corners. Authored by hand that is 20
 * images PER MATERIAL, and the supplied pack has none of them, which is why
 * every boundary in the quay was a stair-step.
 *
 * A fringe, though, is not new artwork. It is the material's own texture with a
 * ragged bite taken out of it. So: generate 20 binary stencils once, and for
 * each material composite stencil x that material's base tile. Twenty stencils
 * cover every material there will ever be, and every pixel that reaches the
 * screen is still the instructor's.
 *
 * Two details make it work rather than nearly work:
 *
 *   - The fringe samples the base tile at the SAME pixel coordinates it would
 *     have had as a full tile, so the spill looks like a continuation of the
 *     neighbouring tile rather than a separate stamp.
 *   - The edge profile is built from whole-number harmonics over the width of a
 *     tile, so it is periodic: the left edge of the profile equals the right
 *     edge, and two fringe tiles side by side join without a step. The shape
 *     does repeat along a long coast. That is the honest cost of one stencil
 *     set, and it is a great deal less visible than a staircase.
 *
 * The alpha is binary. The artwork is already soft-edged, and a soft stencil on
 * top of a soft edge gives a smear rather than a coastline.
 */

/** How far the spill reaches in, at a 64 px tile: 9 px, plus or minus 7. */
const REACH = 9;
const WOBBLE = 7;

/** A periodic, irregular profile along one edge. Repeats exactly per tile. */
function profile(seed) {
  const r = rng(seed);
  const harmonics = [1, 2, 3].map((k) => ({ k, amp: 0.3 + r() * 0.7, phase: r() * Math.PI * 2 }));
  const total = harmonics.reduce((n, h) => n + h.amp, 0);
  return (t) => {
    let v = 0;
    for (const h of harmonics) v += h.amp * Math.sin(h.phase + 2 * Math.PI * h.k * t);
    return REACH + (v / total) * WOBBLE;
  };
}

/**
 * The twenty stencils: masks 0-15 by side, then NE, SE, SW, NW.
 *
 * Generated once and shared by every material, which is the whole point.
 */
export function stencils(TILE) {
  const sides = [0, 1, 2, 3].map((i) => profile(0x5A17 + i * 977));
  const out = [];
  for (let mask = 0; mask < 16; mask += 1) {
    const a = new Uint8Array(TILE * TILE);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const u = (x + 0.5) / TILE;
        const v = (y + 0.5) / TILE;
        const inside = ((mask & 1) && y < sides[0](u))          // N
          || ((mask & 2) && TILE - 1 - x < sides[1](v))          // E
          || ((mask & 4) && TILE - 1 - y < sides[2](u))          // S
          || ((mask & 8) && x < sides[3](v));                    // W
        a[y * TILE + x] = inside ? 255 : 0;
      }
    }
    out.push(a);
  }
  // Corners: a blob reaching in from one corner only, for a material that
  // touches diagonally. Without these a diagonal boundary has a bite out of it
  // at every step, which is the most visible autotiling failure there is.
  const corner = profile(0x5A17 + 4 * 977);
  for (const [cx, cy] of [[1, 0], [1, 1], [0, 1], [0, 0]]) {
    const a = new Uint8Array(TILE * TILE);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const dx = cx ? TILE - 1 - x : x;
        const dy = cy ? TILE - 1 - y : y;
        const d = Math.hypot(dx, dy);
        a[y * TILE + x] = d < corner(Math.atan2(dy, dx || 1) / (Math.PI / 2)) ? 255 : 0;
      }
    }
    out.push(a);
  }
  return out;
}
