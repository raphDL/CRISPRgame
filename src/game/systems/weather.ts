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

  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.mist = scene.add.graphics().setDepth(38).setScrollFactor(0);
    this.gfx = scene.add.graphics().setDepth(39).setScrollFactor(0);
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

  update(delta: number, camera: Phaser.Cameras.Scene2D.Camera) {
    if (!this.enabled) return;
    const dts = delta / 1000;
    this.t += dts;

    this.untilChange -= dts;
    if (this.untilChange <= 0) this.rollFront();
    // Fronts arrive over about half a minute, never as a switch.
    this.rain += Math.max(-dts / 30, Math.min(dts / 30, this.rainTarget - this.rain));
    this.fog += Math.max(-dts / 40, Math.min(dts / 40, this.fogTarget - this.fog));

    const w = camera.width / camera.zoom;
    const h = camera.height / camera.zoom;
    const dt = delta / 1000;

    // Every drop keeps falling whatever the weather; how many of them are DRAWN is
    // what makes it rain. Freezing the unused ones would park a crowd of drops
    // mid-air, waiting to blink on together when the next front arrived.
    const falling = Math.round(this.drops.length * this.rain);
    this.gfx.clear();
    this.gfx.setScale(1 / camera.zoom);
    this.gfx.lineStyle(1, 0xa8c0c4, 0.1 + this.rain * 0.3);
    this.gfx.beginPath();
    this.drops.forEach((d, i) => {
      d.y += d.v * dt;
      d.x += 26 * dt;                       // the wind comes off the sea
      if (d.y > h + VIEW_PAD) { d.y = -VIEW_PAD; d.x = Math.random() * (w + VIEW_PAD); }
      if (d.x > w + VIEW_PAD) d.x = -VIEW_PAD;
      if (i >= falling) return;
      this.gfx.moveTo(Math.round(d.x), Math.round(d.y));
      this.gfx.lineTo(Math.round(d.x), Math.round(d.y + d.len));
    });
    if (falling) this.gfx.strokePath();

    // Two slow bands of mist, so the far edge of the village softens without anything
    // being blurred.
    this.mist.clear();
    this.mist.setScale(1 / camera.zoom);
    for (let i = 0; i < 4; i += 1) {
      const y = ((this.t * (6 + i * 3) + i * 70) % (h + 160)) - 80;
      this.mist.fillStyle(0x8e9aa0, 0.03 + this.fog * 0.07);
      this.mist.fillRect(0, Math.round(y), w, 26 + i * 10);
    }
  }
}
