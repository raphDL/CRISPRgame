/*
 * Weather: rain, and the mist that comes with it off the water.
 *
 * The weather CHANGES. An earlier version rained continuously, which is both wrong
 * for the coast and wrong for a game — permanent rain stops being weather after
 * ninety seconds and becomes a filter over the screen. Here a front comes through
 * every few minutes: clear, haar off the water, drizzle, a proper squall, and back.
 * Rain and fog are independent, because a sea fog on a still day is the most Danish
 * thing this village can do.
 *
 * Drawn as single pixels on a Graphics object fixed to the camera, not as sprites:
 * three hundred sprites for rain is three hundred objects to cull, and the rain does
 * not need to exist in world space — it only needs to look like it is falling in front
 * of everything.
 */

import Phaser from 'phaser';

interface Drop { x: number; y: number; v: number; len: number }

const VIEW_PAD = 48;

export class Weather {
  private gfx: Phaser.GameObjects.Graphics;
  private drops: Drop[] = [];
  private mist: Phaser.GameObjects.Graphics;
  private enabled = true;
  private t = 0;
  /** 0 = dry, 1 = a squall. Moves towards `rainTarget` slowly. */
  private rain = 0;
  private rainTarget = 0;
  private fog = 0.25;
  private fogTarget = 0.25;
  private untilChange = 20;
  private world: { w: number; h: number } | null = null;

  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Drawn in world space, following the camera's view each frame. They were
    // screen-fixed and scaled by 1/zoom, and the clip to the map was computed
    // from scrollX — which is where the view starts only at zoom 1. Below 1:1,
    // which is how the 64 px places are shown, the mist spilled past the edge
    // of the map as grey bands over the empty border.
    this.mist = scene.add.graphics().setDepth(38);
    this.gfx = scene.add.graphics().setDepth(39);
    this.reseed();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.gfx.setVisible(on);
    this.mist.setVisible(on);
  }

  private reseed() {
    const { width, height } = this.scene.scale.gameSize;
    this.drops = Array.from({ length: 160 }, () => ({
      x: Math.random() * (width + VIEW_PAD * 2) - VIEW_PAD,
      y: Math.random() * (height + VIEW_PAD * 2) - VIEW_PAD,
      v: 240 + Math.random() * 260,
      len: 3 + Math.floor(Math.random() * 4),
    }));
  }

  /** What the sky is doing, for the status line and for tests. */
  describe() {
    if (this.rain > 0.6) return 'rain';
    if (this.rain > 0.15) return 'drizzle';
    if (this.fog > 0.55) return 'fog';
    return 'clear';
  }

  private rollFront() {
    // Weighted towards the undramatic. A village where it is pouring half the time
    // is a village nobody wants to walk around in.
    const roll = Math.random();
    if (roll < 0.4) { this.rainTarget = 0; this.fogTarget = 0.15 + Math.random() * 0.25; }
    else if (roll < 0.62) { this.rainTarget = 0; this.fogTarget = 0.6 + Math.random() * 0.3; }
    else if (roll < 0.88) { this.rainTarget = 0.25 + Math.random() * 0.2; this.fogTarget = 0.35; }
    else { this.rainTarget = 0.8 + Math.random() * 0.2; this.fogTarget = 0.5; }
    this.untilChange = 70 + Math.random() * 150;
  }

  /**
   * The rectangle, in screen pixels from the top-left of the camera, that the
   * world actually occupies. In overview the village is smaller than the window, and rain and mist
   * drawn across the whole viewport fall through the black border around it — which
   * reads as banding across the screen rather than as weather over a village.
   */
  private worldRect(camera: Phaser.Cameras.Scene2D.Camera, w: number, h: number) {
    const m = this.world;
    if (!m) return { x: 0, y: 0, w, h };
    const v = camera.worldView;
    const z = camera.zoom;
    const x = Math.max(0, -v.x);
    const y = Math.max(0, -v.y);
    return {
      x: x * z,
      y: y * z,
      w: Math.min(w, (Math.min(v.width, m.w - v.x) - x) * z),
      h: Math.min(h, (Math.min(v.height, m.h - v.y) - y) * z),
    };
  }

  /** The size of the loaded map, so weather stops at the edge of the world. */
  setWorld(w: number, h: number) { this.world = { w, h }; }

  update(delta: number, camera: Phaser.Cameras.Scene2D.Camera) {
    if (!this.enabled) return;
    const dts = delta / 1000;
    this.t += dts;

    this.untilChange -= dts;
    if (this.untilChange <= 0) this.rollFront();
    // Fronts arrive over about half a minute, never as a switch.
    this.rain += Math.max(-dts / 30, Math.min(dts / 30, this.rainTarget - this.rain));
    this.fog += Math.max(-dts / 40, Math.min(dts / 40, this.fogTarget - this.fog));

    // Everything below is in screen pixels. The two layers sit at the top-left
    // of the view and are scaled by 1/zoom, so a unit drawn is a pixel seen.
    const w = camera.width;
    const h = camera.height;
    const v = camera.worldView;
    for (const g of [this.gfx, this.mist]) g.setPosition(v.x, v.y).setScale(1 / camera.zoom);
    const dt = delta / 1000;

    // Every drop keeps falling whatever the weather; how many of them are DRAWN is
    // what makes it rain. Freezing the unused ones would park a crowd of drops
    // mid-air, waiting to blink on together when the next front arrived.
    const rect = this.worldRect(camera, w, h);
    const falling = Math.round(this.drops.length * this.rain);
    this.gfx.clear();
    this.gfx.lineStyle(1, 0xa8c0c4, 0.1 + this.rain * 0.3);
    this.gfx.beginPath();
    this.drops.forEach((d, i) => {
      d.y += d.v * dt;
      d.x += 26 * dt;                       // the wind comes off the sea
      if (d.y > h + VIEW_PAD) { d.y = -VIEW_PAD; d.x = Math.random() * (w + VIEW_PAD); }
      if (d.x > w + VIEW_PAD) d.x = -VIEW_PAD;
      if (i >= falling) return;
      if (d.x < rect.x || d.x > rect.x + rect.w || d.y < rect.y || d.y > rect.y + rect.h) return;
      this.gfx.moveTo(Math.round(d.x), Math.round(d.y));
      this.gfx.lineTo(Math.round(d.x), Math.round(Math.min(d.y + d.len, rect.y + rect.h)));
    });
    if (falling) this.gfx.strokePath();

    // Two slow bands of mist, so the far edge of the village softens without anything
    // being blurred.
    this.mist.clear();
    for (let i = 0; i < 4; i += 1) {
      const y = ((this.t * (6 + i * 3) + i * 70) % (rect.h + 160)) - 80 + rect.y;
      const top = Math.max(rect.y, Math.round(y));
      const bottom = Math.min(rect.y + rect.h, Math.round(y) + 26 + i * 10);
      if (bottom <= top) continue;
      this.mist.fillStyle(0x8e9aa0, 0.03 + this.fog * 0.07);
      this.mist.fillRect(rect.x, top, rect.w, bottom - top);
    }
  }
}
