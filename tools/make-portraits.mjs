/*
 * Dialogue portraits: 48 × 48, one per speaker, on one row.
 *
 * Up from 32. At 32 every face had the same two-pixel eyes in the same place and the
 * characters were distinguishable only by hair colour. 48 buys a brow line, a
 * cheekbone, a jaw, clothing at the shoulder and something behind the head — enough
 * for Mother Bruun to look like someone who has buried other people's children.
 *
 * Still pixel art, still the village palette, still no anti-aliasing. Lit from the
 * upper left like everything else.
 *
 * Order here is the frame index on the sheet. Append, never reorder.
 */

import { Canvas, mix } from './png.mjs';
import { COSTUMES } from './make-actors.mjs';

export const PORTRAIT_SIZE = 48;
const S = PORTRAIT_SIZE;

/**
 * @param {string} who a key of COSTUMES
 * @param {object} shape per-character structure, so two people in similar clothes
 *   are still two people
 */
function portrait(who, shape = {}) {
  const k = COSTUMES[who];
  const {
    age = 0,            // lines, hollows, grey at the temple
    jaw = 0,            // +1 heavy, -1 narrow
    brow = 0,           // eyebrow height; negative reads as severe
    cheek = 0,          // +1 broad
    beard = null,
    squint = false,
  } = shape;

  const c = new Canvas(S, S);

  /* ── background: the speaker's own colour, dark, with a soft vignette ── */
  const back = mix(k.coat ?? k.top, '#0D1620', 0.62);
  c.rect(0, 0, S, S, back);
  for (let y = 0; y < S; y += 3) c.hline(0, y, S, mix(back, '#000000', 0.14));
  // a lighter wedge behind the head, so the silhouette separates
  for (let y = 4; y < 34; y += 1) {
    const w = 26 - Math.abs(y - 18);
    c.rect(24 - Math.floor(w / 2), y, w, 1, mix(back, '#ffffff', 0.07));
  }

  /* ── shoulders and clothing ── */
  const shoulderY = 37;
  c.rect(2, shoulderY, S - 4, S - shoulderY, k.top);
  c.hline(2, shoulderY, S - 4, mix(k.top, '#ffffff', 0.18));
  if (k.coat) {
    c.rect(0, shoulderY - 1, S, S - shoulderY + 1, k.coat);
    c.hline(0, shoulderY - 1, S, mix(k.coat, '#ffffff', 0.2));
    // the collar, open at the throat
    c.rect(14, shoulderY - 1, 6, 6, mix(k.coat, '#000000', 0.3));
    c.rect(28, shoulderY - 1, 6, 6, mix(k.coat, '#000000', 0.3));
    if (k.trim) {
      c.hline(0, shoulderY - 1, S, k.trim);
      c.vline(20, shoulderY, 11, k.trim);
    }
  }
  if (k.shawl) {
    c.rect(0, shoulderY - 3, S, 8, k.shawl);
    c.hline(0, shoulderY - 3, S, mix(k.shawl, '#ffffff', 0.3));
    for (let x = 0; x < S; x += 4) c.px(x, shoulderY + 1, mix(k.shawl, '#000000', 0.2));
  }
  if (k.apron) {
    c.rect(16, shoulderY, 16, S - shoulderY, k.apron);
    c.hline(16, shoulderY, 16, mix(k.apron, '#ffffff', 0.25));
  }

  /* ── neck ── */
  c.rect(19, 32, 10, 7, mix(k.skin, '#000000', 0.22));
  c.rect(19, 32, 10, 2, mix(k.skin, '#000000', 0.34));

  /* ── head ── */
  const hx = 11 - cheek;
  const hw = 26 + cheek * 2;
  c.rect(hx, 8, hw, 26 + jaw, k.skin);
  // jaw taper: pull the bottom corners in so the head is not a brick
  for (let i = 0; i < 4; i += 1) {
    const y = 30 + jaw - i;
    for (let j = 0; j <= 3 - i; j += 1) {
      c.clear(hx + j, y);
      c.clear(hx + hw - 1 - j, y);
    }
  }
  // modelling: lit from the upper left
  c.rect(hx, 8, hw, 3, mix(k.skin, '#ffffff', 0.12));
  c.vline(hx, 9, 22, mix(k.skin, '#ffffff', 0.1));
  c.vline(hx + hw - 1, 9, 22, mix(k.skin, '#000000', 0.26));
  c.vline(hx + hw - 2, 12, 18, mix(k.skin, '#000000', 0.12));
  c.rect(hx + 2, 28 + jaw, hw - 4, 2, mix(k.skin, '#000000', 0.18));
  // cheekbones
  c.rect(hx + 2, 21, 4, 2, mix(k.skin, '#000000', 0.1));
  c.rect(hx + hw - 6, 21, 4, 2, mix(k.skin, '#000000', 0.14));

  /* ── hair ── */
  const greyed = age ? mix(k.hair, '#BFBAB0', 0.45) : k.hair;
  c.rect(hx - 1, 4, hw + 2, 8, greyed);
  c.rect(hx - 2, 8, 4, 14, greyed);
  c.rect(hx + hw - 2, 8, 4, 14, greyed);
  c.rect(hx + 2, 3, hw - 4, 2, mix(greyed, '#ffffff', 0.16));
  // a broken hairline rather than a straight one
  for (let x = hx; x < hx + hw; x += 1) {
    if ((x * 7919) % 3 === 0) c.px(x, 12, greyed);
  }
  if (age) {
    c.rect(hx - 2, 8, 3, 7, mix(greyed, '#D6D2C8', 0.5));   // grey at the temple
  }

  /* ── brows and eyes ── */
  const eyeY = 19 + brow;
  c.rect(hx + 3, eyeY - 3, 7, 2, mix(greyed, '#000000', 0.2));
  c.rect(hx + hw - 10, eyeY - 3, 7, 2, mix(greyed, '#000000', 0.2));
  if (brow < 0) {
    // drawn-together brows read as severity, and Mother Bruun needs it
    c.rect(hx + 9, eyeY - 2, hw - 18, 1, mix(greyed, '#000000', 0.2));
  }
  const eyeH = squint ? 1 : 2;
  c.rect(hx + 4, eyeY, 5, eyeH, '#EDE6D6');
  c.rect(hx + hw - 9, eyeY, 5, eyeH, '#EDE6D6');
  c.rect(hx + 5, eyeY, 2, eyeH, '#2A2520');
  c.rect(hx + hw - 8, eyeY, 2, eyeH, '#2A2520');
  c.hline(hx + 4, eyeY - 1, 5, mix(k.skin, '#000000', 0.3));
  c.hline(hx + hw - 9, eyeY - 1, 5, mix(k.skin, '#000000', 0.3));
  if (age) {
    c.hline(hx + 2, eyeY + 3, 4, mix(k.skin, '#000000', 0.22));
    c.hline(hx + hw - 6, eyeY + 3, 4, mix(k.skin, '#000000', 0.22));
    c.hline(hx + 4, 15, 3, mix(k.skin, '#000000', 0.16));
    c.hline(hx + hw - 7, 15, 3, mix(k.skin, '#000000', 0.16));
  }

  /* ── nose and mouth ── */
  c.rect(22, eyeY + 3, 3, 5, mix(k.skin, '#000000', 0.1));
  c.rect(21, eyeY + 7, 5, 1, mix(k.skin, '#000000', 0.28));
  c.px(25, eyeY + 6, mix(k.skin, '#000000', 0.18));
  const mouthY = 29 + jaw;
  c.rect(19, mouthY, 9, 1, mix(k.skin, '#5A2E2A', 0.55));
  c.hline(20, mouthY + 1, 7, mix(k.skin, '#ffffff', 0.08));

  if (beard) {
    c.rect(hx + 2, mouthY - 2, hw - 4, 6 + jaw, beard);
    c.rect(19, mouthY, 9, 1, mix(beard, '#000000', 0.4));
    c.hline(hx + 2, mouthY - 2, hw - 4, mix(beard, '#ffffff', 0.18));
  }

  /* ── hat ── */
  if (k.hat) {
    if (k.hatBrim) {
      c.rect(2, 7, S - 4, 3, k.hatBrim);
      c.hline(2, 7, S - 4, mix(k.hatBrim, '#ffffff', 0.25));
      c.hline(2, 9, S - 4, mix(k.hat, '#000000', 0.35));
      // the brim throws the eyes into shadow, which is most of its character
      c.rect(hx, 10, hw, 4, mix(k.skin, '#000000', 0.3));
    }
    c.rect(hx + 1, 0, hw - 2, 8, k.hat);
    c.hline(hx + 1, 0, hw - 2, mix(k.hat, '#ffffff', 0.2));
    c.vline(hx + 1, 0, 8, mix(k.hat, '#ffffff', 0.12));
    c.vline(hx + hw - 2, 0, 8, mix(k.hat, '#000000', 0.3));
  }

  /* ── the one modern thing in the frame ── */
  if (k.device) {
    // A collar light on the investigator's coat. It is the only saturated pixel on
    // any portrait and it belongs to the only person carrying a century with them.
    c.rect(33, 40, 4, 4, '#101D2C');
    c.rect(34, 41, 2, 2, k.device);
    c.px(34, 41, '#CFFFF8');
  }

  c.frame(0, 0, S, S, mix(back, '#000000', 0.55));
  c.frame(1, 1, S - 2, S - 2, mix(back, '#ffffff', 0.08));
  return c;
}

/* Order is the frame index. Append, never reorder. */
export const PORTRAITS = [
  ['investigator', { jaw: 0, brow: 0 }],
  ['fisher', { age: 1, jaw: 1, cheek: 1, squint: true, beard: '#6E6A60' }],
  ['midwife', { brow: -1, jaw: -1, age: 1 }],
  ['priest', { age: 1, jaw: -1, squint: true }],
  ['child', { brow: 1, jaw: -1, cheek: 1 }],
  ['farmer', { age: 1, cheek: 1, jaw: 1 }],
  ['smith', { jaw: 1, cheek: 1, beard: '#211E1A' }],
];

export function buildPortraits() {
  const sheet = new Canvas(S * PORTRAITS.length, S);
  PORTRAITS.forEach(([who, shape], i) => sheet.blit(portrait(who, shape), i * S, 0));
  return sheet;
}

export const PORTRAIT_INDEX = Object.fromEntries(PORTRAITS.map(([n], i) => [n, i]));
