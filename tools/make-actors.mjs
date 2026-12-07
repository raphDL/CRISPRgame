/*
 * Character sprite sheets. 16 × 24 frames, 4 rows × 6 columns.
 *
 *   row 0 down · row 1 left · row 2 right · row 3 up
 *   col 0-3     the walk cycle: stand, step, stand, step with the other leg
 *   col 4-5     idle: the same pose, breathing. Two frames, held for most of a second
 *
 * Proportions (STYLE_GUIDE.md §4): roughly four heads tall, which is the SNES
 * compromise — short enough to read on a 16px grid, long enough not to be a chibi.
 * Adults are 20px from sole to crown, children 16.
 *
 * Faces here are three or four pixels and that is deliberate. You read a character at
 * this size from silhouette, palette and gait. The face is the portrait's job.
 *
 * Every costume differs in at least two of: silhouette (hat, coat length, bulk),
 * palette, and gait. One villager in a different shade of brown is not a character.
 */

import { Canvas, mix } from './png.mjs';

export const FW = 16;
export const FH = 24;
export const COLUMNS = 6;

/**
 * @typedef {object} Costume
 * @property {string} skin
 * @property {string} hair
 * @property {string} top      the body garment
 * @property {string} bottom
 * @property {string} boot
 * @property {string} [apron]
 * @property {string} [coat]   a long coat, which changes the silhouette
 * @property {string} [trim]   a one-pixel accent on the coat
 * @property {string} [hat]
 * @property {string} [hatBrim] wide brim: the strongest silhouette cue there is
 * @property {string} [shawl]
 * @property {string} [pack]   a backpack, visible from behind and the sides
 * @property {string} [device] a glowing instrument carried at the hip
 * @property {boolean} [child]
 * @property {boolean} [stoop] walks bent: old, or carrying something heavy
 * @property {'broad'|'slim'} [build]  torso width; the cheapest silhouette cue after a hat
 * @property {string} [skirt]  a skirt instead of legs: widens towards the hem
 * @property {'crop'|'long'|'bun'|'thin'} [hairStyle]  the head's outline
 * @property {string} [beard]
 */

export const COSTUMES = {
  /*
   * The investigator. Everything about this sprite says "not from here":
   * a dark technical coat with a cyan seam, a hard-sided pack, and a device at the
   * hip that is the only light source on any character in the game. Against a village
   * of browns and greys they should be findable from across the square.
   */
  investigator: {
    skin: '#C9A17C', hair: '#2B2722', top: '#1E3A4A', bottom: '#465662',
    boot: '#262F38', coat: '#17283F', trim: '#4FE3D7',
    pack: '#20313E', device: '#4FE3D7',
  },
  // Weathered, stooped, enormous oilskin. The widest silhouette in the village.
  fisher: {
    skin: '#B08258', hair: '#6E6A60', top: '#49565C', bottom: '#3A3028',
    boot: '#241C14', coat: '#5A6B6E', hat: '#3C4A4E', hatBrim: '#46565A', stoop: true,
    build: 'broad', beard: '#7E7A70', hairStyle: 'thin',
  },
  // Dark dress, pale shawl, tall. Reads as authority at a glance.
  midwife: {
    skin: '#D2A982', hair: '#6A5540', top: '#6B3A46', bottom: '#2E2028',
    boot: '#241C14', shawl: '#DCD0B4', skirt: '#4A2A33', hairStyle: 'bun',
  },
  // All black, narrow, flat wide hat. Unmistakable.
  priest: {
    skin: '#C19A72', hair: '#5A5248', top: '#24222A', bottom: '#1C1A18',
    boot: '#141210', coat: '#262430', hat: '#16141A', hatBrim: '#201E26',
    build: 'slim', hairStyle: 'thin', collar: '#E8E4D8',
  },
  // Small, bright, bare-headed.
  child: {
    skin: '#E6C49C', hair: '#C99A48', top: '#C96F5E', bottom: '#4C6A8A',
    boot: '#2E2419', child: true, hairStyle: 'long',
  },
  // Straw hat, apron, broad.
  farmer: {
    skin: '#A87A58', hair: '#4A3A24', top: '#7E8A52', bottom: '#4A3B2E',
    boot: '#2E2419', hat: '#D8B45E', hatBrim: '#EDD089', apron: '#9A8C62',
    skirt: '#5A4A34', build: 'broad', hairStyle: 'bun',
  },
  // Leather apron, bare arms, heavy.
  smith: {
    skin: '#9C6F4E', hair: '#211E1A', top: '#8A4A3A', bottom: '#2E2A26',
    boot: '#1A1714', apron: '#5A3A22', build: 'broad', beard: '#2A2420',
    hairStyle: 'crop',
  },
};

/**
 * One frame.
 *
 * @param {Costume} k
 * @param {0|1|2|3} dir down, left, right, up
 * @param {number} step 0-3 walk, 4-5 idle
 */
function frame(k, dir, step) {
  const c = new Canvas(FW, FH);
  const idle = step >= 4;
  const child = !!k.child;

  // Vertical layout, measured from the bottom of the 24px cell.
  const ground = 23;
  const headH = child ? 5 : 6;
  const legLen = child ? 4 : 6;
  const legTop = ground - legLen;
  const bodyH = child ? 6 : 8;
  const bodyTop = legTop - bodyH + 1;
  const headTop = bodyTop - headH + 1;

  // A one-pixel bob on the stepping frames; the idle breath is also one pixel but on
  // the torso only, so the feet stay planted.
  const bob = (!idle && (step === 1 || step === 3)) ? 1 : 0;
  const breath = (idle && step === 5) ? 1 : 0;
  const stoop = k.stoop ? 1 : 0;

  const hY = headTop + bob + breath + stoop;
  const bY = bodyTop + bob + breath + stoop;

  /* ── shadow: on the ground, and it never bobs ── */
  c.rect(4, ground, 8, 1, '#00000055');
  c.rect(5, ground + 1 > 23 ? 23 : ground, 6, 1, '#00000033');

  /* ── legs ── */
  const swing = idle ? 0 : step === 1 ? 1 : step === 3 ? -1 : 0;
  const legDark = mix(k.bottom, '#000000', 0.28);
  if (k.skirt) {
    // A skirt widens towards the hem and hides the legs, so the walk is read from
    // the hem swinging rather than from a stride. It is the strongest silhouette
    // difference available between two people of the same height.
    const top = legTop - 2 + bob;
    for (let i = 0; i < legLen + 2; i += 1) {
      const w = 6 + Math.floor((i / (legLen + 2)) * 5);
      const x = 8 - Math.round(w / 2) + (i > legLen - 1 ? swing : 0);
      c.rect(x, top + i, w, 1, i < 2 ? mix(k.skirt, '#FFFFFF', 0.1) : k.skirt);
      c.px(x, top + i, mix(k.skirt, '#FFFFFF', 0.18));
      c.px(x + w - 1, top + i, mix(k.skirt, '#000000', 0.3));
    }
    c.rect(6, ground - 1, 2, 1, k.boot);
    c.rect(9, ground - 1, 2, 1, k.boot);
  } else if (dir === 1 || dir === 2) {
    // Side-on: one leg behind the other, so the stride actually reads.
    const lead = dir === 2 ? swing : -swing;
    c.rect(7, legTop + bob, 3, legLen, legDark);
    c.rect(6 + lead, legTop + bob, 3, legLen, k.bottom);
    c.rect(6 + lead, ground - 1, 4, 1, k.boot);
    c.rect(7, ground - 1, 3, 1, mix(k.boot, '#000000', 0.25));
  } else {
    c.rect(5 - (swing > 0 ? 1 : 0), legTop + bob, 3, legLen, k.bottom);
    c.rect(9 + (swing < 0 ? 1 : 0), legTop + bob, 3, legLen, legDark);
    c.rect(5 - (swing > 0 ? 1 : 0), ground - 1, 3, 1, k.boot);
    c.rect(9 + (swing < 0 ? 1 : 0), ground - 1, 3, 1, k.boot);
  }

  /* ── pack, behind the body when facing away ── */
  if (k.pack && dir === 3) {
    c.rect(3, bY + 1, 10, bodyH - 1, k.pack);
    c.hline(3, bY + 1, 10, mix(k.pack, '#ffffff', 0.2));
    c.rect(5, bY + 3, 6, 1, mix(k.pack, '#000000', 0.35));
  }

  /* ── torso ── */
  const girth = k.build === 'broad' ? 1 : k.build === 'slim' ? -1 : 0;
  const bw = (k.coat ? 10 : 8) + girth;
  const bx = Math.round((FW - bw) / 2);
  c.rect(bx, bY, bw, bodyH, k.top);
  c.vline(bx, bY, bodyH, mix(k.top, '#ffffff', 0.16));
  c.vline(bx + bw - 1, bY, bodyH, mix(k.top, '#000000', 0.26));
  c.hline(bx, bY, bw, mix(k.top, '#ffffff', 0.1));

  if (k.coat) {
    // A coat to mid-thigh. Full length hides the legs and the walk goes with them.
    const coatH = bodyH + 2;
    c.rect(bx, bY, bw, coatH, k.coat);
    c.vline(bx, bY, coatH, mix(k.coat, '#ffffff', 0.18));
    c.vline(bx + bw - 1, bY, coatH, mix(k.coat, '#000000', 0.32));
    c.hline(bx, bY + coatH - 1, bw, mix(k.coat, '#000000', 0.45));
    if (dir !== 3) {
      c.vline(bx + Math.floor(bw / 2), bY + 1, coatH - 2, mix(k.coat, '#000000', 0.3));
      if (k.trim) c.vline(bx + Math.floor(bw / 2) - 1, bY + 1, coatH - 2, k.trim);
    }
    if (k.trim) c.hline(bx, bY, bw, k.trim);
  }
  if (k.apron) {
    c.rect(bx + 1, bY + 2, bw - 2, bodyH + (k.coat ? 1 : 0), k.apron);
    c.hline(bx + 1, bY + 2, bw - 2, mix(k.apron, '#ffffff', 0.22));
  }
  if (k.shawl) {
    // Over the shoulders and down the front: a distinct silhouette at the collar.
    c.rect(bx - 1, bY, bw + 2, 3, k.shawl);
    c.hline(bx - 1, bY, bw + 2, mix(k.shawl, '#ffffff', 0.25));
    if (dir !== 3) {
      c.rect(bx + 2, bY + 3, 2, bodyH - 3, mix(k.shawl, '#000000', 0.12));
      c.rect(bx + bw - 4, bY + 3, 2, bodyH - 3, mix(k.shawl, '#000000', 0.12));
    }
  }

  /* ── pack straps, from the front and side ── */
  if (k.pack && dir !== 3) {
    c.vline(bx + 2, bY, bodyH, mix(k.pack, '#000000', 0.2));
    c.vline(bx + bw - 3, bY, bodyH, mix(k.pack, '#000000', 0.2));
    if (dir === 1) c.rect(2, bY + 1, 2, bodyH - 2, k.pack);
    if (dir === 2) c.rect(12, bY + 1, 2, bodyH - 2, k.pack);
  }

  /* ── arms ── */
  const armSwing = idle ? 0 : swing;
  const armTone = mix(k.coat ?? k.top, '#000000', 0.18);
  if (dir === 1 || dir === 2) {
    const ax = dir === 1 ? bx - 1 : bx + bw;
    c.rect(ax, bY + 2 - armSwing, 2, 5, armTone);
    c.px(ax, bY + 7 - armSwing, k.skin);
  } else {
    c.rect(bx - 1, bY + 2 + armSwing, 2, 5, armTone);
    c.rect(bx + bw - 1, bY + 2 - armSwing, 2, 5, armTone);
    c.px(bx - 1, bY + 7 + armSwing, k.skin);
    c.px(bx + bw, bY + 7 - armSwing, k.skin);
  }

  /* ── the instrument at the hip: the only lit thing on any character ── */
  if (k.device && dir !== 3) {
    const dx = dir === 1 ? 2 : dir === 2 ? 12 : 11;
    const dy = bY + bodyH - 1;
    c.rect(dx, dy, 3, 4, '#101D2C');
    c.rect(dx, dy, 3, 1, mix(k.device, '#000000', 0.35));
    // the screen, which pulses on the idle frames
    c.px(dx + 1, dy + 1, idle && step === 5 ? '#BFFBF4' : k.device);
    c.px(dx + 1, dy + 2, mix(k.device, '#000000', 0.45));
  }

  /* ── head ── */
  const hw = child ? 5 : 6 + (k.build === 'broad' ? 1 : 0);
  const hx = 8 - Math.floor(hw / 2);
  c.rect(hx, hY, hw, headH, k.skin);
  c.vline(hx, hY, headH, mix(k.skin, '#000000', 0.18));
  c.hline(hx, hY + headH - 1, hw, mix(k.skin, '#000000', 0.28));

  /*
   * Hair, and the four pixels of face.
   *
   * `hairStyle` changes the OUTLINE of the head, which is the only part of a face
   * that survives at this size: a bun adds a knob, long hair squares the shoulders
   * off, thinning hair exposes the crown. Two villagers with the same outline are
   * the same villager however their eyes are coloured.
   */
  const hairLit = mix(k.hair, '#FFFFFF', 0.18);
  const style = k.hairStyle ?? 'crop';
  if (dir === 3) {
    c.rect(hx, hY, hw, headH - 1, k.hair);       // from behind: all hair
    c.hline(hx, hY, hw, hairLit);
    if (style === 'long') c.rect(hx, hY + headH - 1, hw, 2, k.hair);
    if (style === 'bun') { c.rect(hx + 2, hY - 2, 3, 2, k.hair); c.px(hx + 2, hY - 2, hairLit); }
  } else {
    const fringe = style === 'thin' ? 1 : 2;
    c.rect(hx, hY, hw, fringe, k.hair);
    c.hline(hx, hY, hw, hairLit);
    if (style === 'long') {
      c.vline(hx, hY, headH + 1, k.hair);
      c.vline(hx + hw - 1, hY, headH + 1, k.hair);
    }
    if (style === 'bun') c.rect(hx + (dir === 1 ? hw - 1 : dir === 2 ? -1 : 2), hY - 1, 2, 2, k.hair);
    if (style === 'thin') c.px(hx + hw - 2, hY, mix(k.skin, '#000000', 0.1));

    // eyes, a brow shadow above them, and a mouth
    const eye = '#2A2520';
    if (dir === 0) {
      c.hline(hx + 1, hY + fringe, hw - 2, mix(k.skin, '#000000', 0.22));
      c.px(hx + 1, hY + fringe + 1, eye);
      c.px(hx + hw - 2, hY + fringe + 1, eye);
      c.px(hx + Math.floor(hw / 2), hY + fringe + 2, mix(k.skin, '#000000', 0.16));
      c.px(hx + 2, hY + headH - 2, mix(k.skin, '#6A3A32', 0.5));
    } else if (dir === 1) {
      c.px(hx + 1, hY + fringe + 1, eye);
      c.rect(hx + hw - 2, hY, 2, 3, k.hair);
      c.px(hx, hY + fringe + 2, mix(k.skin, '#000000', 0.2));
    } else {
      c.px(hx + hw - 2, hY + fringe + 1, eye);
      c.rect(hx, hY, 2, 3, k.hair);
      c.px(hx + hw - 1, hY + fringe + 2, mix(k.skin, '#000000', 0.2));
    }
    if (k.beard) {
      c.rect(hx, hY + headH - 2, hw, 2, k.beard);
      c.hline(hx, hY + headH - 2, hw, mix(k.beard, '#FFFFFF', 0.15));
      c.px(hx + Math.floor(hw / 2), hY + headH - 1, mix(k.beard, '#000000', 0.3));
    }
  }
  if (k.collar) {
    // a clerical band: two white pixels at the throat, and nothing else on him is pale
    c.rect(hx + 1, hY + headH, hw - 2, 1, k.collar);
  }

  /* ── hat, drawn last so it sits on top of the hair ── */
  if (k.hat) {
    if (k.hatBrim) {
      c.rect(hx - 2, hY + 1, hw + 4, 1, k.hatBrim);
      c.hline(hx - 2, hY + 1, hw + 4, mix(k.hatBrim, '#ffffff', 0.25));
      c.rect(hx - 1, hY + 2, hw + 2, 1, mix(k.hat, '#000000', 0.3));
    }
    c.rect(hx, hY - 2, hw, 3, k.hat);
    c.hline(hx, hY - 2, hw, mix(k.hat, '#ffffff', 0.2));
  }

  return c;
}

/** @returns {Canvas} a 6 × 4 sheet for one costume */
export function buildActor(name) {
  const k = COSTUMES[name];
  if (!k) throw new Error(`no costume named ${name}`);
  const sheet = new Canvas(FW * COLUMNS, FH * 4);
  for (let dir = 0; dir < 4; dir += 1) {
    for (let step = 0; step < COLUMNS; step += 1) {
      sheet.blit(frame(k, dir, step), step * FW, dir * FH);
    }
  }
  return sheet;
}

export const ACTOR_NAMES = Object.keys(COSTUMES);
