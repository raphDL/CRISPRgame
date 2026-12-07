/*
 * The shared half of sheet integration: matte repair, finding the objects, and
 * cutting them out.
 *
 * This is ASSET INTEGRATION, not artwork creation. Nothing here draws anything.
 * It was lifted out of slice-pack.mjs unchanged when the second and third
 * supplied sheets arrived, because three copies of a flood fill is how the
 * third one ends up subtly different from the first two.
 *
 * DE-FRINGING. The supplied sheets have soft antialiased edges whose colour is
 * partly the background they were cut from — a warm brown. Composited over
 * turquoise water that shows as a brown-red halo round every object, and it is
 * the single most obvious "this was pasted in" tell there is. The fix is
 * standard: drop the faintest pixels entirely, and for the rest replace the
 * colour with the colour of the nearest solid pixel, keeping the alpha. The
 * edge stays soft; the halo goes.
 *
 * COMPONENT FINDING. The objects are not on a grid — they are laid out by eye,
 * at different sizes. Flood-filling the opaque regions finds them; a merge pass
 * joins the pieces of one object that do not touch, such as a boat and its oars.
 *
 * THE NAME TABLE belongs to the caller. Automatic merging gets most of a sheet
 * right and a handful wrong, so the final rectangles are written down rather
 * than inferred. A sheet is a fixed thing: hand-checked rectangles for a known
 * sheet are more honest than a heuristic that will silently mis-slice the next
 * one.
 */

import { Canvas } from './png.mjs';

/** alpha at or above this is the object proper */
export const SOLID = 200;
/** alpha below this is background bleed, and is discarded */
export const GHOST = 40;

export function defringe(img) {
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


export function components(img, minArea = 200) {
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

export function mergeBoxes(boxes, gap) {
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


/**
 * Keep only the biggest shape in a crop, and trim to it.
 *
 * The objects on these sheets are laid out by eye and some of them touch, so a
 * rectangle round one of them can clip the corner of the next. Keeping the
 * largest connected shape throws those fragments away, and means a name table's
 * rectangles can be generous rather than surgical.
 */
export function isolate(img, box) {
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

export function crop(img, box) {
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

/**
 * Put found boxes into reading order: rows top to bottom, left to right in each.
 *
 * Sorting on y alone does not work, because the objects in one row are
 * different heights and are laid out on a shared BASELINE rather than a shared
 * top: a fireplace starts 40 px above the stove beside it. Bucketing y into
 * bands of a fixed size does not work either, for the same reason — it puts the
 * fireplace in the row above its own row.
 *
 * So rows are grown from vertical overlap. Two objects belong to the same row
 * if their vertical extents overlap by a real fraction of the shorter one; the
 * row's extent grows as objects join it. The rows on these sheets are separated
 * by clear gaps, so this is unambiguous, and it does not care how tall anything
 * is.
 */
export function readingOrder(boxes, share = 0.4) {
  const rows = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y)) {
    const row = rows.find((r) => {
      const overlap = Math.min(r.y1, b.y + b.h) - Math.max(r.y0, b.y);
      return overlap >= share * Math.min(r.y1 - r.y0, b.h);
    });
    if (row) {
      row.y0 = Math.min(row.y0, b.y);
      row.y1 = Math.max(row.y1, b.y + b.h);
      row.items.push(b);
    } else {
      rows.push({ y0: b.y, y1: b.y + b.h, items: [b] });
    }
  }
  rows.sort((p, q) => p.y0 - q.y0);
  return rows.flatMap((r) => r.items.sort((p, q) => p.x - q.x));
}
