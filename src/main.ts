/*
 * Entry point.
 *
 * Starts Phaser for the village and the DOM interface for everything a student has to
 * be able to read, select and copy. The two talk only through the bus.
 */

import Phaser from 'phaser';
import { BootScene } from './game/scenes/BootScene';
import { WorldScene } from './game/scenes/WorldScene';
import { initUi } from './ui/ui';
import './ui/style.css';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0b0f12',
  // Nearest-neighbour. Without this every tile edge turns to mush and the whole look
  // of the game is gone.
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: { default: 'arcade' },
  scene: [BootScene, WorldScene],
});

initUi();
