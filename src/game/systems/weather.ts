/*
 * Rain, and the mist that comes with it off the water.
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

  update(delta: number, camera: Phaser.Cameras.Scene2D.Camera) {
    if (!this.enabled) return;
    this.t += delta / 1000;

    const w = camera.width / camera.zoom;
    const h = camera.height / camera.zoom;
    const dt = delta / 1000;

    this.gfx.clear();
    this.gfx.setScale(1 / camera.zoom);
    this.gfx.lineStyle(1, 0xa8c0c4, 0.34);
    this.gfx.beginPath();
    for (const d of this.drops) {
      d.y += d.v * dt;
      d.x += 26 * dt;                       // the wind comes off the sea
      if (d.y > h + VIEW_PAD) { d.y = -VIEW_PAD; d.x = Math.random() * (w + VIEW_PAD); }
      if (d.x > w + VIEW_PAD) d.x = -VIEW_PAD;
      this.gfx.moveTo(Math.round(d.x), Math.round(d.y));
      this.gfx.lineTo(Math.round(d.x), Math.round(d.y + d.len));
    }
    this.gfx.strokePath();

    // Two slow bands of mist, so the far edge of the village softens without anything
    // being blurred.
    this.mist.clear();
    this.mist.setScale(1 / camera.zoom);
    for (let i = 0; i < 3; i += 1) {
      const y = ((this.t * (6 + i * 3) + i * 70) % (h + 120)) - 60;
      this.mist.fillStyle(0x8e9aa0, 0.05);
      this.mist.fillRect(0, Math.round(y), w, 26 + i * 8);
    }
  }
}
