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
import { ALL_ASSETS, isUsable, type PropAsset } from '../../content/assets';
import { actorFrames, walkFrameRate } from '../systems/motion';

export class BootScene extends Phaser.Scene {
  /** Props to cut out of a shared pack sheet once it has loaded. */
  private sliced: PropAsset[] = [];

  constructor() { super('boot'); }

  /**
   * A thin bar while the art arrives. Every place's art is loaded up front —
   * about eleven megabytes — and over a school connection that used to be
   * several seconds of an empty dark page with no sign that anything was
   * happening. Drawn in the canvas because it is gone before any text matters.
   */
  private loadingBar() {
    const { width, height } = this.scale.gameSize;
    const w = Math.min(320, width * 0.6);
    const x = (width - w) / 2;
    const y = height / 2;
    const frame = this.add.rectangle(x - 2, y - 2, w + 4, 10, 0x000000, 0)
      .setOrigin(0).setStrokeStyle(1, 0x6b5a44);
    const fill = this.add.rectangle(x, y, 0, 6, 0xcfc3a6).setOrigin(0);
    this.load.on('progress', (v: number) => { fill.width = Math.round(w * v); });
    this.load.once('complete', () => { frame.destroy(); fill.destroy(); });
  }

  preload() {
    this.load.setBaseURL(import.meta.env.BASE_URL ?? './');
    this.loadingBar();

    /*
     * Props that are cut out of a shared sheet, so the sheet is fetched once and
     * sliced in create(). A third-party pack is normally ONE image containing
     * every object in it; loading it per object would fetch the same megabyte
     * twenty times and give twenty textures that cannot be batched.
     */
    this.sliced = [];
    const sharedSheets = new Set<string>();

    for (const a of ALL_ASSETS) {
      // Unapproved third-party art is not loaded. The game must run without it:
      // the alternative is that dropping an unlicensed folder into public/ ships
      // it by accident.
      if (!isUsable(a)) continue;

      if (a.kind === 'sheet') {
        this.load.spritesheet(a.key, a.file, {
          frameWidth: a.frame.width,
          frameHeight: a.frame.height,
          spacing: a.spacing ?? 0,
          margin: a.margin ?? 0,
        });
        continue;
      }
      if (a.region) {
        this.sliced.push(a);
        if (!sharedSheets.has(a.file)) {
          sharedSheets.add(a.file);
          this.load.image(`pack:${a.file}`, a.file);
        }
        continue;
      }
      // A prop with a file to itself is one picture, unless it declares a strip.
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
     * Cut the packed props out of their sheet.
     *
     * Each becomes a texture of its own keyed by the prop's name, so the rest of
     * the game never has to know whether a prop came as its own file or as a
     * rectangle inside somebody else's atlas.
     */
    for (const a of this.sliced) {
      const src = this.textures.get(`pack:${a.file}`).getSourceImage() as HTMLImageElement;
      const frames = a.animation?.frames ?? 1;
      const fw = a.animation?.frameWidth ?? a.size.width;
      const canvas = this.textures.createCanvas(a.key, fw * frames, a.size.height);
      if (!canvas) continue;
      canvas.context.imageSmoothingEnabled = false;
      canvas.context.drawImage(
        src,
        a.region!.x, a.region!.y, fw * frames, a.size.height,
        0, 0, fw * frames, a.size.height,
      );
      canvas.refresh();
      if (frames > 1) {
        for (let i = 0; i < frames; i += 1) {
          canvas.add(i, 0, i * fw, 0, fw, a.size.height);
        }
      }
    }

    /*
     * The walk and idle animations, one pair per direction per sheet.
     *
     * Every actor sheet is four rows — down, left, right, up — whatever its
     * pixel size. How many COLUMNS it has, and therefore which of them are the
     * walk, is the sheet's own business: the supplied cast was redrawn with a
     * seven-column layout (one standing pose and a six-frame cycle) while the
     * generated 16 px village sheets and the three characters still cut from
     * the first supplied sheet have six (four walk, two breathing). Both are
     * read from `columns` through actorFrames(), so a sheet of either shape is
     * a manifest entry and nothing else — AGENTS.md §6.
     *
     * The frame rate is DERIVED from how long a step takes, not chosen. See
     * walkFrameRate() in src/game/systems/motion.ts.
     */
    const dirs = ['down', 'left', 'right', 'up'];
    const sheets = new Map<string, number>();
    // The 16 px village sheets are described by the generated index rather than
    // by the manifest — seven of them, all the same shape, so an entry each
    // would be noise. Their contract is the six-column one.
    for (const n of ACTOR_SHEETS) sheets.set(`actor-${n}`, 6);
    for (const a of ALL_ASSETS) {
      if (a.kind === 'sheet' && a.key.startsWith('actor-') && isUsable(a)) {
        sheets.set(a.key, a.columns);
      }
    }

    for (const [sheet, columns] of sheets) {
      const { walk, idle } = actorFrames(columns);
      dirs.forEach((dir, row) => {
        this.anims.create({
          key: `${sheet}-walk-${dir}`,
          frames: walk.map((c) => ({ key: sheet, frame: row * columns + c })),
          frameRate: walkFrameRate(walk.length),
          repeat: -1,
        });
        this.anims.create({
          key: `${sheet}-idle-${dir}`,
          frames: idle.map((c) => ({ key: sheet, frame: row * columns + c })),
          // Two drawn poses breathe at two a second. One drawn pose does not
          // animate at all and is given its breath by WorldScene instead.
          frameRate: 2,
          repeat: idle.length > 1 ? -1 : 0,
        });
      });
    }
    this.scene.start('world');
  }
}
