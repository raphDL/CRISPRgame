/*
 * Loading, and the animation table.
 *
 * This scene no longer knows the shape of the game's artwork. It reads
 * src/content/assets.ts and loads whatever the manifest describes — a tileset at
 * 16 px, a tileset at 32 px, a 96 x 128 house, a character sheet of any size. That
 * is the whole point of the manifest: to replace a sheet, or add one at a different
 * resolution, without touching this file.
 *
 * Paths are relative with no leading slash, because the game is deployed into a
 * subdirectory of GitHub Pages and an absolute path would look for it at the domain
 * root. See AGENTS.md §2.
 */

import Phaser from 'phaser';
import { ACTOR_SHEETS } from '../../content/tile-index';
import { ALL_ASSETS } from '../../content/assets';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    this.load.setBaseURL(import.meta.env.BASE_URL ?? './');

    for (const a of ALL_ASSETS) {
      if (a.kind === 'sheet') {
        this.load.spritesheet(a.key, a.file, {
          frameWidth: a.frame.width, frameHeight: a.frame.height,
        });
        continue;
      }
      // A prop is one picture unless it declares a strip of variants.
      if (a.animation) {
        this.load.spritesheet(a.key, a.file, {
          frameWidth: a.animation.frameWidth, frameHeight: a.size.height,
        });
      } else {
        this.load.image(a.key, a.file);
      }
    }

    // The 16 px village's actor sheets are still described by the generated index
    // rather than by the manifest, because there are seven of them and they are all
    // the same shape. One entry each would be noise.
    for (const name of ACTOR_SHEETS) {
      this.load.spritesheet(`actor-${name}`, `assets/actor-${name}.png`, {
        frameWidth: 16, frameHeight: 24,
      });
    }
    // The pool of light a lamp throws. An image, not a runtime gradient, so it is
    // dithered pixel art and scales by the same integer as every tile.
    this.load.image('glow', 'assets/glow.png');
  }

  create() {
    /*
     * Every actor sheet has the same shape whatever its pixel size: 4 rows (down,
     * left, right, up) x 6 columns. Columns 0-3 are the walk cycle — contact, pass,
     * contact, pass, so the body goes through standing twice a step. Columns 4-5
     * are the idle pair, the same pose breathing.
     *
     * The 32 px harbour investigator is built to the same contract, which is why he
     * needs no code of his own.
     */
    const dirs = ['down', 'left', 'right', 'up'];
    const sheets = [
      ...ACTOR_SHEETS.map((n) => `actor-${n}`),
      ...ALL_ASSETS.filter((a) => a.kind === 'sheet' && a.key.startsWith('actor-'))
        .map((a) => a.key),
    ];
    for (const sheet of new Set(sheets)) {
      const C = 6;
      dirs.forEach((dir, row) => {
        this.anims.create({
          key: `${sheet}-walk-${dir}`,
          frames: [0, 1, 2, 3].map((c) => ({ key: sheet, frame: row * C + c })),
          frameRate: 8,
          repeat: -1,
        });
        this.anims.create({
          key: `${sheet}-idle-${dir}`,
          // Slow, and unsynchronised between characters only by where in the cycle
          // each one happens to start. Good enough: nobody counts breaths.
          frames: [4, 5].map((c) => ({ key: sheet, frame: row * C + c })),
          frameRate: 2,
          repeat: -1,
        });
      });
    }
    this.scene.start('world');
  }
}
