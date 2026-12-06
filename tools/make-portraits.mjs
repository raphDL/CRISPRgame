/*
 * Dialogue portraits: 32 × 32, one per speaker, on one sheet.
 *
 * The world sprites give a face three pixels, which is correct at 16×16 and useless
 * when someone is telling you something that matters. These are where a character gets
 * to be a person. Still pixel art, still the village palette, still no anti-aliasing.
 *
 * Order here is the frame order on the sheet and is referenced by name from
 * src/content/npcs.json via the generated index.
 */

import { Canvas, mix } from './png.mjs';
import { COSTUMES } from './make-actors.mjs';

export const PORTRAIT_SIZE = 32;
const S = PORTRAIT_SIZE;

/**
 * @param {string} who a key of COSTUMES
 * @param {{brow?:number, jaw?:number, age?:number}} shape small variations so two
 *   characters in the same costume are still two people
 */
function portrait(who, shape = {}) {
  const k = COSTUMES[who];
  const c = new Canvas(S, S);
  const { brow = 0, jaw = 0, age = 0 } = shape;

  // A flat backing in the speaker's own clothing colour, dark enough to read white text
  // against if the box ever overlaps it.
  const back = mix(k.top, '#101A2A', 0.55);
  c.rect(0, 0, S, S, back);
  for (let y = 0; y < S; y += 4) c.hline(0, y, S, mix(back, '#000000', 0.18));

  // shoulders
  c.rect(3, 25, 26, 7, k.top);
  c.hline(3, 25, 26, mix(k.top, '#ffffff', 0.15));
  if (k.apron) c.rect(10, 27, 12, 5, k.apron);
  if (k.cloak) {
    c.rect(2, 24, 28, 8, k.cloak);
    if (k.trim) c.hline(2, 24, 28, k.trim);
  }

  // neck and head
  c.rect(13, 21, 6, 5, mix(k.skin, '#000000', 0.18));
  c.rect(8, 6, 16, 17 + jaw, k.skin);
  c.rect(8, 6, 16, 3, mix(k.skin, '#000000', 0.08));     // forehead shade
  c.vline(8, 7, 16, mix(k.skin, '#000000', 0.22));        // left cheek in shadow
  c.vline(23, 7, 16, mix(k.skin, '#ffffff', 0.1));

  // hair
  c.rect(7, 3, 18, 6, k.hair);
  c.rect(6, 6, 3, 9, k.hair);
  c.rect(23, 6, 3, 9, k.hair);
  c.rect(9, 2, 14, 2, mix(k.hair, '#ffffff', 0.12));
  if (k.hat) {
    c.rect(5, 1, 22, 3, k.hat);
    c.rect(8, -2, 16, 4, mix(k.hat, '#000000', 0.25));
  }

  // brows, eyes, mouth — the whole of the expression
  c.rect(11, 12 + brow, 4, 1, k.hair);
  c.rect(17, 12 + brow, 4, 1, k.hair);
  c.rect(11, 14, 4, 2, '#F0E8D8');
  c.rect(17, 14, 4, 2, '#F0E8D8');
  c.rect(12, 14, 2, 2, '#2A2520');
  c.rect(18, 14, 2, 2, '#2A2520');
  c.rect(15, 17, 2, 2, mix(k.skin, '#000000', 0.3));      // nose
  c.rect(13, 20 + jaw, 6, 1, mix(k.skin, '#4A2A28', 0.55)); // mouth

  if (age) {
    // lines, for the ones who have been here longest
    c.hline(10, 11, 3, mix(k.skin, '#000000', 0.2));
    c.hline(19, 11, 3, mix(k.skin, '#000000', 0.2));
    c.hline(10, 19, 2, mix(k.skin, '#000000', 0.15));
    c.hline(20, 19, 2, mix(k.skin, '#000000', 0.15));
  }

  // a one-pixel inner border, so the portrait sits in its frame
  c.frame(0, 0, S, S, mix(back, '#000000', 0.5));
  return c;
}

/* Order is the frame index. Append, never reorder. */
export const PORTRAITS = [
  ['investigator', { brow: 0 }],
  ['fisher', { age: 1, jaw: 1 }],
  ['midwife', { brow: -1 }],
  ['priest', { age: 1 }],
  ['child', { brow: 1, jaw: -1 }],
  ['farmer', { age: 1 }],
  ['smith', { jaw: 1 }],
];

export function buildPortraits() {
  const sheet = new Canvas(S * PORTRAITS.length, S);
  PORTRAITS.forEach(([who, shape], i) => sheet.blit(portrait(who, shape), i * S, 0));
  return sheet;
}

export const PORTRAIT_INDEX = Object.fromEntries(PORTRAITS.map(([n], i) => [n, i]));
