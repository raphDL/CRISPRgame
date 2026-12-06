/*
 * The world: the village and every interior.
 *
 * One scene rather than one per place. A village and a room differ only in which map
 * is loaded, and a scene per building would mean the camera, the lighting, the walk
 * code and the interaction code existing six times.
 *
 * Grid-based movement, not free physics. The player moves from tile centre to tile
 * centre and a move either happens or does not. It is what SNES-era RPGs did, it makes
 * "which tile am I facing" exact rather than approximate, and it is why click-to-move
 * can be a plain breadth-first search instead of a navmesh.
 */

import Phaser from 'phaser';
import { TILE, TILE_SIZE } from '../../content/tile-index';
import { parseMap, type ParsedMap, type LegendEntry } from '../systems/maps';
import {
  GROUND, OBJECTS, GROUND_LEGEND, OBJECT_LEGEND, DOORS, CHIMNEYS, SPAWN,
} from '../../content/village';
import { INTERIORS, INTERIOR_GROUND, INTERIOR_OBJECTS } from '../../content/interiors';
import { NPCS, type Npc } from '../../content/npcs';
import { Clock } from '../systems/clock';
import { Weather } from '../systems/weather';
import { bus } from '../systems/bus';

const T = TILE_SIZE;
const WALK_MS = 170;          // one tile
const DIR = { down: 0, left: 1, right: 2, up: 3 } as const;
type DirName = keyof typeof DIR;

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  tx: number;
  ty: number;
  dir: DirName;
  moving: boolean;
  npc?: Npc;
  /** Milliseconds until this NPC considers moving again. */
  wait?: number;
}

export class WorldScene extends Phaser.Scene {
  private map!: ParsedMap;
  private place = 'village';
  private groundLayer!: Phaser.GameObjects.Container;
  private objectLayer!: Phaser.GameObjects.Container;
  private animatedTiles: Array<{ img: Phaser.GameObjects.Image; family: string; base: number }> = [];
  private player!: Actor;
  private npcs: Actor[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private path: Array<{ x: number; y: number }> = [];
  /** Where we came in, so leaving a building puts us back at its door. */
  private returnTo: { x: number; y: number } | null = null;
  private clock = new Clock();
  private weather!: Weather;
  private nightLayer!: Phaser.GameObjects.Rectangle;
  private blocked = false;

  constructor() {
    super('world');
  }

  create() {
    this.groundLayer = this.add.container(0, 0).setDepth(0);
    this.objectLayer = this.add.container(0, 0).setDepth(10);

    this.nightLayer = this.add
      .rectangle(0, 0, 4096, 4096, 0x101a2a, 0)
      .setOrigin(0)
      .setDepth(40)
      .setScrollFactor(0.0001);

    this.weather = new Weather(this);
    this.loadPlace('village', SPAWN.x, SPAWN.y);

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ESC',
    ) as Record<string, Phaser.Input.Keyboard.Key>;

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onClick(p));
    this.input.keyboard!.on('keydown-E', () => this.interact());
    this.input.keyboard!.on('keydown-SPACE', () => this.interact());

    // While a panel is open the world does not take input: a player reading a
    // dialogue box must not also be walking.
    bus.on('ui:open', () => { this.blocked = true; this.path = []; });
    bus.on('ui:close', () => { this.blocked = false; });

    // For the test harness. The world is one canvas, so where the player is standing,
    // which tiles block and which place is loaded are not observable from the DOM.
    // Read-only as far as the game is concerned; nothing here depends on it.
    (window as unknown as Record<string, unknown>).__w = this;

    this.cameras.main.setRoundPixels(true);
    this.cameras.main.startFollow(this.player.sprite, true, 0.12, 0.12);
    this.cameras.main.setZoom(this.pickZoom());
    this.scale.on('resize', () => this.cameras.main.setZoom(this.pickZoom()));
  }

  /** Put the player somewhere, for tests and for arriving through a door. */
  teleport(tx: number, ty: number) {
    this.path = [];
    this.player.tx = tx;
    this.player.ty = ty;
    this.player.sprite.setPosition(tx * T + T / 2, ty * T + T / 2 - 4).setDepth(10 + ty);
  }

  /** Turn on the spot without moving. */
  face(dir: DirName) {
    this.player.dir = dir;
    this.playStand(this.player);
  }

  /** Integer zoom only: a fractional one turns every hard edge into porridge. */
  private pickZoom() {
    const byWidth = this.scale.gameSize.width / 320;
    const byHeight = this.scale.gameSize.height / 208;
    return Math.max(2, Math.floor(Math.min(byWidth, byHeight)));
  }

  /* ───────────────────────── loading a place ───────────────────────── */

  private loadPlace(id: string, tx: number, ty: number) {
    this.place = id;
    this.groundLayer.removeAll(true);
    this.objectLayer.removeAll(true);
    this.animatedTiles = [];
    this.npcs = [];

    const inside = id !== 'village';
    if (inside) {
      const room = INTERIORS[id];
      if (!room) throw new Error(`no interior "${id}"`);
      this.map = parseMap(
        room.ground, room.objects,
        INTERIOR_GROUND as unknown as Record<string, LegendEntry>,
        INTERIOR_OBJECTS as unknown as Record<string, LegendEntry>,
      );
      bus.emit('place', room.name);
    } else {
      this.map = parseMap(
        GROUND, OBJECTS,
        GROUND_LEGEND as unknown as Record<string, LegendEntry>,
        OBJECT_LEGEND as unknown as Record<string, LegendEntry>,
      );
      bus.emit('place', 'Saltvik');
    }

    this.paintTiles();
    if (!inside) this.paintChimneys();
    this.spawnNpcs(inside ? id : undefined);
    this.spawnPlayer(tx, ty);

    const w = this.map.width * T;
    const h = this.map.height * T;
    this.cameras.main.setBounds(0, 0, w, h);
    this.weather.setEnabled(!inside);
  }

  private paintTiles() {
    for (let y = 0; y < this.map.height; y += 1) {
      for (let x = 0; x < this.map.width; x += 1) {
        for (const [layerCells, container] of [
          [this.map.ground, this.groundLayer],
          [this.map.objects, this.objectLayer],
        ] as const) {
          const cell = layerCells[y][x];
          if (cell.index < 0) continue;
          const img = this.add.image(x * T, y * T, 'tiles', cell.index).setOrigin(0);
          // Depth-sort the object layer by row so a tree drawn above the player
          // overlaps correctly. Ground never needs it.
          if (container === this.objectLayer) img.setDepth(10 + y);
          container.add(img);
          if (cell.animate) {
            this.animatedTiles.push({ img, family: cell.animate, base: cell.index });
          }
        }
      }
    }
  }

  private paintChimneys() {
    for (const [x, y] of CHIMNEYS) {
      const img = this.add.image(x * T, y * T - T, 'tiles', 0).setOrigin(0).setDepth(200);
      this.objectLayer.add(img);
      this.animatedTiles.push({ img, family: 'smoke', base: 0 });
    }
  }

  private spawnPlayer(tx: number, ty: number) {
    const sprite = this.add
      .sprite(tx * T + T / 2, ty * T + T / 2 - 4, 'actor-investigator', 0)
      .setDepth(10 + ty)
      .setOrigin(0.5, 0.65);
    this.player = { sprite, tx, ty, dir: 'down', moving: false };
    this.playStand(this.player);
  }

  private spawnNpcs(interior?: string) {
    for (const npc of NPCS) {
      if ((npc.interior ?? undefined) !== interior) continue;
      const sprite = this.add
        .sprite(npc.x * T + T / 2, npc.y * T + T / 2 - 4, `actor-${npc.sprite}`, 0)
        .setDepth(10 + npc.y)
        .setOrigin(0.5, 0.65);
      const actor: Actor = { sprite, tx: npc.x, ty: npc.y, dir: 'down', moving: false, npc };
      this.playStand(actor);
      this.npcs.push(actor);
    }
  }

  /* ───────────────────────── animation ───────────────────────── */

  private playStand(a: Actor) {
    const sheet = a.npc ? `actor-${a.npc.sprite}` : 'actor-investigator';
    a.sprite.anims.stop();
    a.sprite.setTexture(sheet, DIR[a.dir] * 4);
  }

  private playWalk(a: Actor) {
    const sheet = a.npc ? `actor-${a.npc.sprite}` : 'actor-investigator';
    a.sprite.play(`${sheet}-walk-${a.dir}`, true);
  }

  /* ───────────────────────── movement ───────────────────────── */

  private canStand(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return false;
    if (!this.map.passable[y][x]) return false;
    return !this.npcs.some((n) => n.tx === x && n.ty === y);
  }

  private step(a: Actor, dir: DirName, onDone?: () => void) {
    a.dir = dir;
    const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const nx = a.tx + dx;
    const ny = a.ty + dy;

    if (a.moving) return false;
    if (!this.canStand(nx, ny) || (a === this.player && nx === a.tx && ny === a.ty)) {
      this.playStand(a);
      return false;
    }

    a.moving = true;
    a.tx = nx;
    a.ty = ny;
    this.playWalk(a);
    this.tweens.add({
      targets: a.sprite,
      x: nx * T + T / 2,
      y: ny * T + T / 2 - 4,
      duration: WALK_MS,
      onComplete: () => {
        a.moving = false;
        a.sprite.setDepth(10 + ny);
        onDone?.();
      },
    });
    return true;
  }

  /** Breadth-first, because the map is 1024 tiles and anything cleverer is showing off. */
  private findPath(from: { x: number; y: number }, to: { x: number; y: number }) {
    if (!this.canStand(to.x, to.y)) return [];
    const key = (x: number, y: number) => y * this.map.width + x;
    const prev = new Map<number, number>();
    const seen = new Set<number>([key(from.x, from.y)]);
    const queue = [from];

    while (queue.length) {
      const cur = queue.shift()!;
      if (cur.x === to.x && cur.y === to.y) break;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (seen.has(k) || !this.canStand(nx, ny)) continue;
        seen.add(k);
        prev.set(k, key(cur.x, cur.y));
        queue.push({ x: nx, y: ny });
      }
    }

    const goal = key(to.x, to.y);
    if (!seen.has(goal)) return [];
    const path: Array<{ x: number; y: number }> = [];
    let at = goal;
    while (at !== key(from.x, from.y)) {
      path.unshift({ x: at % this.map.width, y: Math.floor(at / this.map.width) });
      const p = prev.get(at);
      if (p === undefined) return [];
      at = p;
    }
    return path;
  }

  private onClick(p: Phaser.Input.Pointer) {
    if (this.blocked) return;
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    const tx = Math.floor(world.x / T);
    const ty = Math.floor(world.y / T);

    // Clicking a person walks you to them and starts the conversation; clicking a
    // door walks you to it and opens it. Clicking the ground just walks.
    const npc = this.npcs.find((n) => n.tx === tx && n.ty === ty);
    if (npc) {
      const near = this.adjacentTo(tx, ty);
      if (near) this.path = this.findPath({ x: this.player.tx, y: this.player.ty }, near);
      return;
    }
    this.path = this.findPath({ x: this.player.tx, y: this.player.ty }, { x: tx, y: ty });
  }

  private adjacentTo(x: number, y: number) {
    const options = [{ x, y: y + 1 }, { x, y: y - 1 }, { x: x + 1, y }, { x: x - 1, y }]
      .filter((p) => this.canStand(p.x, p.y));
    if (!options.length) return null;
    return options.sort((a, b) =>
      Math.hypot(a.x - this.player.tx, a.y - this.player.ty)
      - Math.hypot(b.x - this.player.tx, b.y - this.player.ty))[0];
  }

  /* ───────────────────────── interaction ───────────────────────── */

  private facingTile() {
    const d = this.player.dir;
    return {
      x: this.player.tx + (d === 'left' ? -1 : d === 'right' ? 1 : 0),
      y: this.player.ty + (d === 'up' ? -1 : d === 'down' ? 1 : 0),
    };
  }

  private interact() {
    if (this.blocked || this.player.moving) return;
    const { x, y } = this.facingTile();

    const npc = this.npcs.find((n) => n.tx === x && n.ty === y);
    if (npc?.npc) {
      // Turn to face whoever is being spoken to, which is free and is the
      // difference between a conversation and two people shouting past each other.
      npc.dir = this.player.dir === 'up' ? 'down'
        : this.player.dir === 'down' ? 'up'
          : this.player.dir === 'left' ? 'right' : 'left';
      this.playStand(npc);
      bus.emit('dialogue', npc.npc);
      return;
    }

    // A door under your feet or in front of you.
    for (const t of [{ x, y }, { x: this.player.tx, y: this.player.ty }]) {
      const cell = this.map.objects[t.y]?.[t.x] ?? this.map.ground[t.y]?.[t.x];
      if (!cell) continue;
      if (cell.exit) { this.leaveInterior(); return; }
      if (cell.door && this.place === 'village') {
        const to = DOORS[`${t.x},${t.y}`];
        if (to) { this.enterInterior(to, t); return; }
      }
    }
  }

  private enterInterior(id: string, door: { x: number; y: number }) {
    this.returnTo = { x: door.x, y: door.y + 1 };
    const room = INTERIORS[id];
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.loadPlace(id, room.spawn.x, room.spawn.y);
      this.cameras.main.startFollow(this.player.sprite, true, 0.12, 0.12);
      this.cameras.main.fadeIn(160, 0, 0, 0);
    });
  }

  private leaveInterior() {
    const back = this.returnTo ?? SPAWN;
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.loadPlace('village', back.x, back.y);
      this.cameras.main.startFollow(this.player.sprite, true, 0.12, 0.12);
      this.cameras.main.fadeIn(160, 0, 0, 0);
    });
  }

  /* ───────────────────────── frame ───────────────────────── */

  update(time: number, delta: number) {
    this.clock.advance(delta);
    this.tickAnimatedTiles(time);
    this.tickLighting();
    this.weather.update(delta, this.cameras.main);
    this.wanderNpcs(delta);

    if (this.blocked || this.player.moving) return;

    const k = this.keys;
    let dir: DirName | null = null;
    if (k.LEFT.isDown || k.A.isDown) dir = 'left';
    else if (k.RIGHT.isDown || k.D.isDown) dir = 'right';
    else if (k.UP.isDown || k.W.isDown) dir = 'up';
    else if (k.DOWN.isDown || k.S.isDown) dir = 'down';

    if (dir) {
      this.path = [];               // the keyboard cancels a click you changed your mind about
      if (!this.step(this.player, dir)) this.playStand(this.player);
      return;
    }

    if (this.path.length) {
      const next = this.path[0];
      const d: DirName = next.x < this.player.tx ? 'left'
        : next.x > this.player.tx ? 'right'
          : next.y < this.player.ty ? 'up' : 'down';
      if (this.step(this.player, d)) this.path.shift();
      else this.path = [];          // something moved into the way
      return;
    }

    this.playStand(this.player);
  }

  /** Water, foliage, smoke and candles. Four frames each, driven off one clock. */
  private tickAnimatedTiles(time: number) {
    const slow = Math.floor(time / 240) % 4;
    const fast = Math.floor(time / 130) % 4;
    for (const t of this.animatedTiles) {
      const frame = t.family === 'smoke' || t.family === 'candle' ? fast : slow;
      const count = t.family === 'candle' ? 2 : 4;
      t.img.setFrame(this.frameFor(t.family, t.base, frame % count));
    }
  }

  private frameFor(family: string, base: number, frame: number) {
    // Animated tiles are laid out on consecutive indices, so the nth frame of a family
    // is simply its first index plus n. make-tiles.mjs guarantees the layout.
    const starts: Record<string, string> = {
      water: 'water0', shore: 'shore0', tree: 'tree0',
      bush: 'bush0', smoke: 'smoke0', candle: 'candle0',
    };
    const name = starts[family];
    if (!name) return base;
    const first = (TILE as Record<string, number>)[name];
    return first + frame;
  }

  /**
   * Day and night as one flat tint over the whole scene, plus warm pools at the
   * windows. Flat, because a per-pixel light at 16×16 is a blur and the point of this
   * look is that nothing is blurred.
   */
  private tickLighting() {
    const dark = this.clock.darkness();
    this.nightLayer.setFillStyle(0x101a2a, dark * 0.62);
    bus.emit('clock', this.clock.toString());
  }

  private wanderNpcs(delta: number) {
    for (const a of this.npcs) {
      if (!a.npc || a.npc.roam === 0 || a.moving) continue;
      a.wait = (a.wait ?? 1200 + Math.random() * 3000) - delta;
      if (a.wait > 0) continue;
      a.wait = 1200 + Math.random() * 3600;
      const home = a.npc;
      const dirs: DirName[] = ['up', 'down', 'left', 'right'];
      const d = dirs[Math.floor(Math.random() * 4)];
      const dx = d === 'left' ? -1 : d === 'right' ? 1 : 0;
      const dy = d === 'up' ? -1 : d === 'down' ? 1 : 0;
      if (Math.abs(a.tx + dx - home.x) > home.roam || Math.abs(a.ty + dy - home.y) > home.roam) {
        continue;
      }
      this.step(a, d, () => this.playStand(a));
    }
  }
}
