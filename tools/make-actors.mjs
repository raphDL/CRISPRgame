/*
 * Character sprite sheets.
 *
 * 16 × 24 frames: a 16-wide body on a 16-wide tile, with 8 pixels of headroom so a hat
 * or a raised arm does not clip. Each sheet is 4 rows × 4 columns:
 *
 *   row 0 down, row 1 left, row 2 right, row 3 up
 *   col 0 stand, col 1 step, col 2 stand, col 3 step with the other leg
 *
 * The 0-2 repeat is what makes a 4-frame cycle read as a walk rather than a shuffle:
 * the body passes through standing between each step.
 *
 * Faces are three or four pixels. That is deliberate and it is the SNES answer: you
 * read a character from silhouette, palette and gait, not from features. The one place
 * a face is drawn large is the dialogue portrait, which is a separate sheet.
 */

import { Canvas, mix } from './png.mjs';

export const FW = 16;      // frame width
export const FH = 24;      // frame height

/**
 * A costume. Everything that distinguishes one villager from another.
 * @typedef {{skin:string, hair:string, top:string, bottom:string, boot:string,
 *            apron?:string, hat?:string, cloak?:string}} Costume
 */

export const COSTUMES = {
  // The investigator. The only person in the village wearing anything this cold:
  // a modern field coat, cyan trim, against a world of brown. Spotting them in a
  // crowd from across the square is the point.
  // Trousers and boots are lighter than the coat on purpose: against a dark hem, dark
  // legs on dark ground are invisible and the stride is lost.
  investigator: {
    skin: '#C9A17C', hair: '#2B2722', top: '#1E3A4A', bottom: '#4A5A66',
    boot: '#2A3540', cloak: '#17283F', trim: '#4FE3D7',
  },
  fisher: { skin: '#B98B68', hair: '#3A2E22', top: '#5A6B72', bottom: '#4A3B2E', boot: '#2E2419' },
  midwife: { skin: '#D2A982', hair: '#4A3524', top: '#6B4A52', bottom: '#3C3028', boot: '#2E2419', apron: '#C8BCA2' },
  priest: { skin: '#C19A72', hair: '#5A5248', top: '#22201E', bottom: '#22201E', boot: '#1A1714' },
  child: { skin: '#D8B38C', hair: '#6B5433', top: '#7A6E59', bottom: '#4C3A2A', boot: '#2E2419' },
  farmer: { skin: '#A87A58', hair: '#2A2520', top: '#6E6A4A', bottom: '#4A3B2E', boot: '#2E2419', hat: '#8A6F42' },
  smith: { skin: '#9C6F4E', hair: '#211E1A', top: '#3A3430', bottom: '#2E2A26', boot: '#1A1714', apron: '#56453A' },
};

/**
 * Draw one frame.
 *
 * @param {Costume} k
 * @param {0|1|2|3} dir  down, left, right, up
 * @param {0|1|2|3} step
 * @param {boolean} child shorter, bigger head — read at a glance as not an adult
 */
function frame(k, dir, step, child = false) {
  const c = new Canvas(FW, FH);
  const top = child ? 8 : 4;              // where the head starts
  const h = child ? 5 : 6;                // head height
  const bodyTop = top + h;
  const legTop = child ? 18 : 17;
  const ground = 23;

  // A one-pixel bob on the stepping frames. Without it the sprite slides.
  const bob = step === 1 || step === 3 ? 1 : 0;
  const y0 = top + bob;
  const bt = bodyTop + bob;

  // contact shadow, which does not bob — it stays on the ground
  c.rect(4, ground, 8, 1, '#00000055');

  /* legs */
  const swing = step === 1 ? 1 : step === 3 ? -1 : 0;
  if (dir === 1 || dir === 2) {
    // side-on: one leg in front of the other, so the stride is visible
    c.rect(6, legTop + bob, 3, ground - legTop - bob, k.bottom);
    c.rect(6 + swing * 2, legTop + bob, 3, ground - legTop - bob, mix(k.bottom, '#000000', 0.25));
    c.rect(6 + swing * 2, ground - 1, 4, 1, k.boot);
    c.rect(6, ground - 1, 3, 1, k.boot);
  } else {
    c.rect(5 - (swing > 0 ? 1 : 0), legTop + bob, 3, ground - legTop - bob, k.bottom);
    c.rect(9 + (swing < 0 ? 1 : 0), legTop + bob, 3, ground - legTop - bob, k.bottom);
    c.rect(5 - (swing > 0 ? 1 : 0), ground - 1, 3, 1, k.boot);
    c.rect(9 + (swing < 0 ? 1 : 0), ground - 1, 3, 1, k.boot);
  }

  /* torso */
  const bodyH = legTop - bodyTop + 1;
  c.rect(4, bt, 8, bodyH, k.top);
  c.vline(4, bt, bodyH, mix(k.top, '#ffffff', 0.14));
  c.vline(11, bt, bodyH, mix(k.top, '#000000', 0.22));

  if (k.apron) {
    c.rect(5, bt + 2, 6, bodyH - 2, k.apron);
    c.hline(5, bt + 2, 6, mix(k.apron, '#ffffff', 0.2));
  }
  if (k.cloak) {
    // A coat to mid-thigh, not to the ankle. Full length covered the legs completely
    // and the sprite read as a torso sliding along the ground: the walk cycle is in
    // the legs, so the legs have to be outside the coat.
    const coatH = bodyH - 1;
    c.rect(3, bt, 10, coatH, k.cloak);
    c.vline(3, bt, coatH, mix(k.cloak, '#ffffff', 0.16));
    c.vline(12, bt, coatH, mix(k.cloak, '#000000', 0.3));
    c.hline(3, bt + coatH - 1, 10, mix(k.cloak, '#000000', 0.45));   // the hem
    if (k.trim) {
      // the cold stripe. One pixel, and it is the brightest thing on the sprite.
      if (dir !== 3) c.vline(7, bt + 1, bodyH, k.trim);
      c.hline(3, bt, 10, k.trim + '88');
    }
  }

  /* arms, swinging opposite the legs */
  const armY = bt + 2;
  if (dir === 1 || dir === 2) {
    c.rect(dir === 1 ? 3 : 12, armY - swing, 2, 5, mix(k.top, '#000000', 0.18));
  } else {
    c.rect(2, armY + swing, 2, 5, mix(k.top, '#000000', 0.18));
    c.rect(12, armY - swing, 2, 5, mix(k.top, '#000000', 0.18));
  }

  /* head */
  c.rect(5, y0, 6, h, k.skin);
  c.rect(5, y0, 6, 2, k.hair);
  c.rect(5, y0 + h - 1, 6, 1, mix(k.skin, '#000000', 0.22));   // jaw
  if (dir === 0) {
    c.px(6, y0 + 3, '#2A2520');
    c.px(9, y0 + 3, '#2A2520');
  } else if (dir === 1) {
    c.px(6, y0 + 3, '#2A2520');
    c.rect(5, y0 + 1, 3, 2, k.hair);
  } else if (dir === 2) {
    c.px(9, y0 + 3, '#2A2520');
    c.rect(8, y0 + 1, 3, 2, k.hair);
  } else {
    c.rect(5, y0, 6, 4, k.hair);        // seen from behind: all hair
  }
  if (k.hat) {
    c.rect(4, y0 - 1, 8, 2, k.hat);
    c.rect(5, y0 - 3, 6, 2, mix(k.hat, '#000000', 0.2));
  }

  return c;
}

/** @returns {Canvas} a 4×4 sheet for one costume */
export function buildActor(name) {
  const k = COSTUMES[name];
  if (!k) throw new Error(`no costume named ${name}`);
  const child = name === 'child';
  const sheet = new Canvas(FW * 4, FH * 4);
  for (let dir = 0; dir < 4; dir += 1) {
    for (let step = 0; step < 4; step += 1) {
      sheet.blit(frame(k, dir, step, child), step * FW, dir * FH);
    }
  }
  return sheet;
}

export const ACTOR_NAMES = Object.keys(COSTUMES);
