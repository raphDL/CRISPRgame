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
import { HARBOUR as HTILE } from '../../content/harbour-index';
import { placeById } from '../../content/places';
import { KIND_VERBS } from '../../content/world';
import type {
  Destination, Interaction, World, WorldNpc, WorldProp,
} from '../../content/world';
import { buildTerrain, type TerrainGrid } from '../systems/terrain';
import { prop as propAsset, footprintOf } from '../../content/assets';
import { parseMap, type ParsedMap, type LegendEntry } from '../systems/maps';
import {
  GROUND, OBJECTS, GROUND_LEGEND, OBJECT_LEGEND, DOORS, SPAWN, BUILDINGS,
} from '../../content/village';
import { stampBuildings } from '../systems/buildings';
import { INTERIORS, INTERIOR_GROUND, INTERIOR_OBJECTS } from '../../content/interiors';
import { NPCS, type Npc } from '../../content/npcs';
import { Clock } from '../systems/clock';
import { Weather } from '../systems/weather';
import { bus } from '../systems/bus';
import { audio } from '../systems/audio';
import {
  WALK_MS, TURN_MS, actorFrames, bob, type ActorFrames,
} from '../systems/motion';

const DIR = { down: 0, left: 1, right: 2, up: 3 } as const;
type DirName = keyof typeof DIR;

/**
 * The animated tile families. `first` is resolved from the generated tile index, so
 * adding a family means adding four tiles and one line here and nothing else.
 */
const FAMILY: Record<string, { first: number; count: number; speed: 'sea' | 'leaf' | 'fast' }> = {
  water: { first: TILE.water0, count: 4, speed: 'sea' },
  shore: { first: TILE.shore0, count: 4, speed: 'sea' },
  tree: { first: TILE.tree0, count: 4, speed: 'leaf' },
  trunk: { first: TILE.trunk0, count: 4, speed: 'leaf' },
  bush: { first: TILE.bush0, count: 4, speed: 'leaf' },
  garden: { first: TILE.garden0, count: 4, speed: 'leaf' },
  flowers: { first: TILE.flowers0, count: 4, speed: 'leaf' },
  smoke: { first: TILE.smoke0, count: 4, speed: 'fast' },
  candle: { first: TILE.candle0, count: 2, speed: 'fast' },
};

/**
 * The harbour's animated families. A second table rather than more entries in the
 * one above, because the indices belong to a different tilesheet and mixing them
 * would mean a family could be looked up against the wrong sheet and silently draw
 * the wrong picture.
 */
const HARBOUR_FAMILY: Record<string, { first: number; count: number; speed: 'sea' | 'leaf' | 'fast' }> = {
  harbourWater: { first: HTILE.water0, count: 4, speed: 'sea' },
};

/**
 * The thing E would act on. See WorldScene.target.
 *
 * A union rather than a callback, so that finding out WHAT is in front of the
 * player costs nothing and does not do anything: the HUD asks every frame.
 */
type Target =
  | { kind: 'npc'; who: Actor }
  | { kind: 'prop'; act: Interaction }
  | { kind: 'exit' }
  | { kind: 'door'; to: string; at: { x: number; y: number } };

interface Actor {
  sprite: Phaser.GameObjects.Sprite;
  tx: number;
  ty: number;
  dir: DirName;
  moving: boolean;
  npc?: Npc;
  /** Milliseconds until this NPC considers moving again. */
  wait?: number;
  /**
   * Milliseconds left of turning on the spot. While this is above zero the
   * actor is facing a new way and has not set off yet — see `go`.
   */
  turn?: number;
  /**
   * This person's own walking speed, as a multiple of WALK_MS.
   *
   * Everybody walking at exactly the same pace is the thing that makes a crowd
   * read as one mechanism. It is fixed per character, not re-rolled per step,
   * because a person has a gait; the player's is exactly 1, since the controls
   * must not feel different from one visit to the next.
   */
  pace: number;
  /**
   * Where this person is in their breathing, 0 to 1. Per character, so a group
   * standing together does not rise and fall in unison.
   */
  phase: number;
  /** How many more steps of the current wander run are wanted. */
  run?: number;
  /** Which columns of this person's sheet are walking and which are standing. */
  frames?: ActorFrames;
}

export class WorldScene extends Phaser.Scene {
  private map!: ParsedMap;
  private place = 'village';
  /** True while the loaded map is a room rather than the village. */
  private inside = false;
  private groundLayer!: Phaser.GameObjects.Container;
  private objectLayer!: Phaser.GameObjects.Container;
  /**
   * `first` lets a cell animate from its OWN base frame rather than from a fixed
   * index in the family table. Water has three variants scattered across the sea so
   * it does not read as one repeated stamp, and each variant carries its own four
   * frames — so "which frame is frame zero" is a property of the cell, not of the
   * family.
   */
  private animatedTiles: Array<{
    img: Phaser.GameObjects.Image; family: string; first?: number;
  }> = [];
  /** Tiles that change after dark: windows lighting up, lamps coming on. */
  private nightTiles: Array<{ img: Phaser.GameObjects.Image; day: number; night: number }> = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private wasNight: boolean | null = null;
  private player!: Actor;
  private npcs: Actor[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private path: Array<{ x: number; y: number }> = [];
  /**
   * Who a click asked to speak to. The walk there is the path above; when it
   * ends beside them, the conversation starts. Anything else the player does
   * in the meantime — a key, another click, a panel — forgets it.
   */
  private talkTo: Actor | null = null;
  /** Where we came in, so leaving a building puts us back at its door. */
  private returnTo: { x: number; y: number } | null = null;
  /** The last verb sent to the HUD, so it is only sent when it changes. */
  private prompted = '';
  private clock = new Clock();
  /** The door table, exposed for the test harness; the map is not readable from the DOM. */
  readonly doors = DOORS;
  readonly buildings = BUILDINGS;
  /** Which of the two camera distances is in use. See zoomFor(). */
  view: 'overview' | 'explore' = 'explore';
  weather!: Weather;
  private nightLayer!: Phaser.GameObjects.Rectangle;
  private blocked = false;
  /**
   * Pixels per tile in the place currently loaded.
   *
   * It used to be a module constant, because there was one tileset and it was 16 px.
   * The harbour is 32, and the logical grid is unchanged — a tile is still a tile and
   * the map is still square, there are simply twice as many pixels in each cell. Every
   * position, camera distance and hit test reads this, so a place can bring its own
   * resolution and nothing else has to know.
   */
  private T: number = TILE_SIZE;
  /** Which tileset and which character sheet the loaded place draws from. */
  private tileset = 'tiles';
  private actorSheet = 'actor-investigator';
  /** Props: whole pictures bigger than a tile. Empty in the 16 px village. */
  private propSprites: Phaser.GameObjects.Image[] = [];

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
    /*
     * The composed places are opened with ?place=<id> rather than from inside the
     * game. They are visual benchmarks, not locations in the investigation, and
     * putting a door to one in the village would make it part of the story.
     */
    const want = new URLSearchParams(window.location.search).get('place');
    this.visitOrVillage(want);

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ESC',
    ) as Record<string, Phaser.Input.Keyboard.Key>;

    // Browsers will not start audio before a gesture, so the first click or key
    // press in the world is what wakes it.
    this.input.on('pointerdown', () => audio.start());
    this.input.keyboard!.on('keydown', () => audio.start());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onClick(p));
    this.input.keyboard!.on('keydown-E', () => this.interact());
    this.input.keyboard!.on('keydown-SPACE', () => this.interact());

    // While a panel is open the world does not take input: a player reading a
    // dialogue box must not also be walking.
    bus.on('ui:open', () => { this.blocked = true; this.path = []; this.talkTo = null; });
    // The interface's own way of pressing E: the prompt can be tapped, which is
    // the only way to act on something from a touch screen.
    bus.on('interact', () => this.interact());
    bus.on('ui:close', () => { this.blocked = false; });

    // For the test harness. The world is one canvas, so where the player is standing,
    // which tiles block and which place is loaded are not observable from the DOM.
    // Read-only as far as the game is concerned; nothing here depends on it.
    (window as unknown as Record<string, unknown>).__w = this;

    this.cameras.main.setRoundPixels(true);
    this.setView('explore');
    this.scale.on('resize', () => this.setView(this.view));
    this.input.keyboard!.on('keydown-TAB', (e: KeyboardEvent) => {
      // With a panel open, Tab is the browser's: it moves between the fields
      // and buttons of the notebook. It used to be swallowed here and to flip
      // the camera behind the panel instead.
      if (this.blocked) return;
      e.preventDefault();
      this.toggleView();
    });
    bus.on('view:toggle', () => this.toggleView());
    // Zoom. Both the main row and the numeric keypad, and both the shifted and
    // unshifted spellings, because "press plus" means four different key codes.
    for (const k of ['PLUS', 'NUMPAD_ADD', 'EQUALS']) {
      this.input.keyboard!.on(`keydown-${k}`, () => this.stepZoom(1));
    }
    for (const k of ['MINUS', 'NUMPAD_SUBTRACT']) {
      this.input.keyboard!.on(`keydown-${k}`, () => this.stepZoom(-1));
    }
    this.input.keyboard!.on('keydown-ZERO', () => this.resetZoom());
  }

  /** Open a place by name. Used by ?place=, and by the screenshot harness. */
  visit(id: string) {
    const spawn = placeById(id)?.spawn ?? SPAWN;
    this.loadPlace(id, spawn.x, spawn.y);
    this.setView(this.view);
  }

  /** `?place=` on the way in: an unknown or absent name is the village. */
  private visitOrVillage(id: string | null) {
    const place = id ? placeById(id) : null;
    if (place) this.loadPlace(id!, place.spawn.x, place.spawn.y);
    else this.loadPlace('village', SPAWN.x, SPAWN.y);
  }

  /** Put the player somewhere, for tests and for arriving through a door. */
  teleport(tx: number, ty: number) {
    this.path = [];
    this.player.tx = tx;
    this.player.ty = ty;
    this.player.sprite.setPosition(tx * this.T + this.T / 2, ty * this.T + this.T / 2 - this.lift()).setDepth(10 + ty + 0.5);
  }

  /**
   * How far a character's feet sit above the centre of their tile.
   *
   * A quarter of a tile. It was a flat 4 px, which is a quarter of 16 and a
   * twelfth of 32 — at harbour scale the investigator stood with his heels in the
   * middle of the cell behind him.
   */
  private lift() { return Math.round(this.T / 4); }

  /** Turn on the spot without moving. */
  face(dir: DirName) {
    this.player.dir = dir;
    this.playStand(this.player);
  }

  /*
   * Two ways of looking at the village.
   *
   * OVERVIEW shows all thirty-two tiles square at once. The village is a miniature
   * and it should be possible to see the whole of it — where the harbour is in
   * relation to the church, which roof belongs to which person — without walking.
   * EXPLORE is the working zoom, close enough to read a face.
   *
   * Both are INTEGER zooms. A fractional one resamples every tile and turns the
   * entire look of the game to porridge; it is the one setting here that cannot be
   * compromised on. The number is therefore chosen as the largest integer that
   * fits, never as a ratio.
   */
  /**
   * The camera distances available.
   *
   * Whole numbers, and then exact halves and quarters below 1. Nearest-
   * neighbour at 1/2 or 1/4 drops every second or fourth pixel evenly, which
   * stays crisp; an arbitrary fraction like 0.46 does not, and the whole look
   * of this game is nearest-neighbour. The fractions exist because a 24 x 24
   * village at 64 px is 1536 px square and will not fit any window at 1.
   */
  private static readonly ZOOMS = [0.25, 0.5, 1, 2, 3, 4];

  /** A step the player has taken from the default, per view. Reset per place. */
  private zoomStep: Record<'overview' | 'explore', number> = { overview: 0, explore: 0 };

  /** True between a fade-out and its arrival, so a door cannot be used twice. */
  private travelling = false;

  /** `"x,y"` to an index in `placeProps`, for everything that can be used. */
  private propAt = new Map<string, number>();

  /** The props of the place now loaded, so an interaction can be looked up. */
  /**
   * The props of the loaded place, by index — what `propAt` points into.
   *
   * Public for the test harness, the same bargain as `doors`: what a map's
   * objects are and what they do is not observable from the DOM, so a browser
   * test cannot otherwise find the sequencer in order to stand in front of it.
   * Nothing writes it from outside.
   */
  placeProps: readonly WorldProp[] = [];

  private zoomFor(mode: 'overview' | 'explore') {
    const { width, height } = this.scale.gameSize;
    const ladder = WorldScene.ZOOMS;
    const mapW = (this.map?.width ?? 32) * this.T;
    const mapH = (this.map?.height ?? 32) * this.T;

    let want: number;
    if (mode === 'overview') {
      /*
       * Fit the map to the window, both axes, and take the largest rung that
       * does. This used to compare the longest side against the SHORTER window
       * dimension minus a fixed 64, with two tiles of air added — which is
       * three different conservatisms stacked, and at 64 px tiles they add up
       * to a view much further out than it needs to be.
       */
      const fit = Math.min(width / mapW, height / mapH);
      want = ladder.filter((z) => z <= fit).pop() ?? ladder[0];
    } else {
      /*
       * Explore distance is a number of CELLS on screen, not a number of
       * pixels. The old constants (480 x 320) were 30 x 20 cells at the
       * village's 16 px and were never revisited when places brought their own
       * resolution — so the 64 px quay opened at 3x, which is 192 screen pixels
       * per cell and about ten cells across. Scaling the reference frame by the
       * cell size keeps roughly the same amount of WORLD visible whatever the
       * artwork's resolution.
       */
      const ideal = Math.max(1, Math.round(48 / this.T));
      const room = Math.min(width / (24 * this.T), height / (15 * this.T));
      let base = Math.min(ideal, ladder.filter((z) => z <= room).pop() ?? ladder[0]);
      /*
       * But never shrink the artwork to walk about in while a useful
       * neighbourhood — twelve cells by eight — still fits closer. 24 x 15
       * cells of 64 px art is 1536 x 960, larger than almost any real browser
       * window, so the supplied art (the game's main design) was being walked
       * through at half its size on every laptop. The camera follows the
       * player, so the rest of the map is a few steps away, and Tab still
       * shows all of it.
       */
      const near = ladder.filter((z) => z <= 1
        && z <= Math.min(width / (12 * this.T), height / (8 * this.T))).pop();
      if (near !== undefined && near > base) base = near;
      // A room is a tenth the area of the village and would sit in the middle of
      // the window like a postage stamp, so a small map may come closer.
      const fit = Math.floor(Math.min(width / mapW, (height - 120) / mapH));
      want = Math.min(4, Math.max(base, fit));
    }

    const i = ladder.indexOf(want);
    const at = i < 0 ? ladder.findIndex((z) => z >= want) : i;
    const clamped = Math.max(0, Math.min(ladder.length - 1, at + this.zoomStep[mode]));
    return ladder[clamped];
  }

  /**
   * Step the camera in or out, and remember it for this view.
   *
   * Bound to + and - . The step is kept rather than the absolute zoom, so that
   * resizing the window still re-fits sensibly and the preference survives it.
   */
  stepZoom(by: number) {
    this.zoomStep[this.view] += by;
    // Clamp the STEP too, so repeated presses past the end do not have to be
    // pressed back the same number of times before anything happens.
    const ladder = WorldScene.ZOOMS;
    this.zoomStep[this.view] = Math.max(-ladder.length, Math.min(ladder.length, this.zoomStep[this.view]));
    this.setView(this.view);
  }

  /** Back to whatever the place and the window say it should be. */
  resetZoom() {
    this.zoomStep = { overview: 0, explore: 0 };
    this.setView(this.view);
  }

  /** Switch between seeing the whole village and walking about in it. */
  setView(mode: 'overview' | 'explore') {
    this.view = mode;
    this.cameras.main.setZoom(this.zoomFor(mode));
    this.frameCamera();
    bus.emit('view', mode);
  }

  toggleView() {
    this.setView(this.view === 'overview' ? 'explore' : 'overview');
  }

  /* ───────────────────────── loading a place ───────────────────────── */

  private loadPlace(id: string, tx: number, ty: number) {
    if (this.place !== id) this.zoomStep = { overview: 0, explore: 0 };
    this.place = id;
    this.groundLayer.removeAll(true);
    this.objectLayer.removeAll(true);
    // Sprites that are not in a layer container have to be destroyed by hand. They
    // were not, and every trip through a door left the previous room's player and
    // villagers standing in the new one.
    for (const g of this.glows) g.destroy();
    for (const a of [...this.npcs, ...(this.player ? [this.player] : [])]) {
      // Kill the walk tween first. Its onComplete calls back into playStand, and a
      // villager caught mid-step when you open a door would wake up holding a
      // destroyed sprite.
      this.tweens.killTweensOf(a.sprite);
      a.sprite.destroy();
    }
    for (const p of this.propSprites) p.destroy();
    this.propSprites = [];
    this.animatedTiles = [];
    this.nightTiles = [];
    this.glows = [];
    this.wasNight = null;
    this.npcs = [];

    /*
     * A COMPOSED place — the harbour prototype, the quay — is loaded by a branch
     * of its own rather than being forced into the village's map format. It is
     * built from MATERIALS, not tiles (see systems/terrain.ts), it carries its
     * own tile size, and its scenery is whole pictures rather than cells. None
     * of that is true of the village, and pretending otherwise would mean one
     * format doing two jobs badly.
     *
     * Which places exist is data: src/content/places.ts. Adding one does not
     * touch this file.
     */
    const composed = placeById(id);
    if (composed) {
      this.T = composed.tileSize;
      this.tileset = composed.tileset;
      this.actorSheet = composed.actor;
      this.inside = false;
      this.loadComposed(composed);
      this.spawnPlayer(tx, ty);
      this.frameCamera();
      this.weather.setWorld(this.map.width * this.T, this.map.height * this.T);
      this.weather.setEnabled(true);
      audio.setBed('outside');
      bus.emit('place', composed.name);
      return;
    }

    this.T = TILE_SIZE;
    this.tileset = 'tiles';
    this.actorSheet = 'actor-investigator';
    // The village and the interiors are tile maps, not composed worlds: their
    // scenery is cells, so there are no props to press E at.
    this.placeProps = [];
    this.propAt.clear();

    const inside = id !== 'village';
    this.inside = inside;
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
      // Buildings are stamped over the parsed object layer rather than drawn into
      // the character art, so a house is one line of data and every house can be a
      // different house.
      stampBuildings(this.map.objects, BUILDINGS, (n) => {
        const i = (TILE as Record<string, number>)[n];
        if (i === undefined) throw new Error(`unknown tile "${n}" — run \`npm run assets\``);
        return i;
      });
      for (let y = 0; y < this.map.height; y += 1) {
        for (let x = 0; x < this.map.width; x += 1) {
          this.map.passable[y][x] = this.map.ground[y][x].walk && this.map.objects[y][x].walk;
        }
      }
      bus.emit('place', 'Saltvik');
    }

    this.paintTiles();
    if (!inside) this.paintBuildingShadows();
    this.spawnNpcs(inside ? id : undefined);
    this.spawnPlayer(tx, ty);

    this.frameCamera();
    this.weather.setWorld(this.map.width * this.T, this.map.height * this.T);
    this.weather.setEnabled(!inside);
    audio.setBed(inside ? 'inside' : 'outside');
  }

  /**
   * Follow the player, or sit still and centre the room.
   *
   * An interior is 13 x 10 tiles and at any sensible zoom it is smaller than the
   * window. Camera bounds have to be DROPPED in that case, not just unfollowed:
   * Phaser clamps scroll into its bounds, and when the bounds are narrower than the
   * view the clamp pins the map against the left edge of the screen with black
   * beside it. No bounds, no clamp, and the room sits in the middle where it
   * belongs — the player cannot walk out of frame anyway.
   */
  private frameCamera() {
    const cam = this.cameras.main;
    const mapW = this.map.width * this.T;
    const mapH = this.map.height * this.T;
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;

    // Centre on each axis independently, by widening the camera's BOUNDS rather
    // than by moving the camera. Phaser clamps scroll into its bounds and follows
    // on both axes or neither, so a 512-pixel village in a 1280-pixel window used
    // to sit against the left edge with the sea cut off on the right. Bounds that
    // are the size of the view, centred on the map, make the clamp do the centring
    // for us and let the follow carry on working on the axis that still scrolls.
    const x = mapW < viewW ? -(viewW - mapW) / 2 : 0;
    const y = mapH < viewH ? -(viewH - mapH) / 2 : 0;
    cam.setBounds(x, y, Math.max(mapW, viewW), Math.max(mapH, viewH));

    if (this.view === 'overview') {
      cam.stopFollow();
      cam.centerOn(mapW / 2, mapH / 2);
    } else {
      cam.startFollow(this.player.sprite, true, 0.12, 0.12);
    }
  }

  /**
   * The shadow a building throws on the ground in front of it.
   *
   * Without it a house is a picture pasted onto the grass. One soft dark strip per
   * building, under the bottom course, is enough to sit it down — and it has to be
   * a drawn object rather than a tile, because it falls on whatever ground happens
   * to be there.
   */
  private paintBuildingShadows() {
    for (const b of BUILDINGS) {
      const bottom = (b.y + 3 + b.storeys) * this.T;
      const strip = this.add
        .rectangle(b.x * this.T + 1, bottom, b.w * this.T - 2, 3, 0x14233A, 0.3)
        .setOrigin(0, 0)
        .setDepth(9.5);
      this.objectLayer.add(strip);
      const soft = this.add
        .rectangle(b.x * this.T + 3, bottom + 3, b.w * this.T - 6, 2, 0x14233A, 0.16)
        .setOrigin(0, 0)
        .setDepth(9.5);
      this.objectLayer.add(soft);
    }
  }

  /**
   * Build and draw the harbour.
   *
   * Two passes over the terrain — bases, then every fringe over the top — and then
   * the props. The fringes have to be a second pass rather than being drawn with
   * each cell: a fringe belongs to the material spilling IN, so it must land on top
   * of a neighbour that may not have been drawn yet.
   */
  private loadComposed(scene: World) {
    const tile = (n: string) => {
      const i = (scene.tileIndex ?? {})[n];
      if (i === undefined) {
        throw new Error(`unknown tile "${n}" in ${scene.id} — run \`npm run assets\``);
      }
      return i;
    };
    const grid: TerrainGrid = buildTerrain(
      scene.terrain,
      scene.materials as Record<string, Parameters<typeof buildTerrain>[1][string]>,
      tile,
    );

    // Adapt to the shape the rest of the scene already understands. The object
    // layer is empty: in the harbour everything that stands up is a prop.
    const empty = () => ({ index: -1, walk: true, anchor: 0, night: -1 });
    this.map = {
      width: grid.width,
      height: grid.height,
      ground: grid.cells.map((row) => row.map((c) => ({
        index: c.base, walk: c.walk, anchor: 0, night: -1, animate: c.animate,
      }))),
      objects: grid.cells.map((row) => row.map(() => empty())),
      passable: grid.cells.map((row) => row.map((c) => c.walk)),
    };

    for (let y = 0; y < grid.height; y += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        const cell = grid.cells[y][x];
        const img = this.add.image(x * this.T, y * this.T, this.tileset, cell.base)
          .setOrigin(0);
        this.groundLayer.add(img);
        if (cell.animate) {
          this.animatedTiles.push({ img, family: cell.animate, first: cell.base });
        }
      }
    }
    // the fringes, over everything
    for (let y = 0; y < grid.height; y += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        for (const o of grid.cells[y][x].overlays) {
          const img = this.add.image(x * this.T, y * this.T, this.tileset, o).setOrigin(0);
          img.setDepth(1);
          this.groundLayer.add(img);
        }
      }
    }

    this.paintProps(scene.props);
    this.placeProps = scene.props;
    this.spawnWorldNpcs(scene.npcs ?? []);
  }

  /**
   * People placed by the editor, as opposed to the village's own cast.
   *
   * A person who names an existing villager becomes that villager — same name,
   * same approved lines — standing somewhere else. A person who names nobody is
   * scenery: they are drawn and they block their cell, and talking to them does
   * nothing, because the only alternative would be for the editor to be able to
   * put words in their mouth. See WorldNpc in src/content/world.ts and
   * AGENTS.md §4.
   */
  private spawnWorldNpcs(people: readonly WorldNpc[]) {
    for (const p of people) {
      const known = p.npc ? NPCS.find((n) => n.id === p.npc) : undefined;
      /*
       * A sprite name that no sheet answers to would draw Phaser's green
       * placeholder and then fail on the idle animation. A hand-written world
       * file is the likely source, and skipping the person with a word about it
       * beats a green square nobody can explain.
       */
      const sheet = `actor-${p.sprite}`;
      if (!this.textures.exists(sheet)) {
        console.warn(`${sheet} is not a loaded actor sheet; skipping the person at ${p.x},${p.y}`);
        continue;
      }
      /*
       * The WORLD says what they look like; npcs.ts says who they are and what
       * they say. Letting the identity carry the appearance was wrong: the
       * village's cast is drawn at 16 px and a 64 px map would stand a
       * thumbnail-sized Mother Bruun on a quay-scale dock.
       */
      const npc: Npc = known
        ? {
          ...known, sprite: p.sprite, x: p.x, y: p.y, roam: p.roam ?? known.roam, interior: undefined,
        }
        : {
          id: `anon-${p.x}-${p.y}`,
          name: '',
          sprite: p.sprite,
          x: p.x,
          y: p.y,
          roam: p.roam ?? 0,
          lines: [],
        };
      const sprite = this.add
        .sprite(
          p.x * this.T + this.T / 2,
          p.y * this.T + this.T / 2 - this.lift(),
          `actor-${npc.sprite}`,
          0,
        )
        .setDepth(10 + p.y + 0.5)
        .setOrigin(0.5, 0.7);
      const actor: Actor = {
        sprite, tx: p.x, ty: p.y, dir: p.facing ?? 'down', moving: false, npc,
        ...this.gait(),
      };
      this.playStand(actor);
      this.npcs.push(actor);
    }
  }

  /**
   * Props: whole pictures, placed on a tile and sorted by where they stand.
   *
   * The depth contract is the same one every tall thing in this game obeys —
   * (row + anchor), with the player at +0.5 — so a prop and a map cell can stand on
   * the same row and sort against each other correctly. A prop's collision comes
   * from the manifest rather than from the map, which is what lets the same house
   * be moved one tile left by editing one number.
   */
  private paintProps(props: readonly WorldProp[]) {
    this.propAt.clear();
    props.forEach((place, index) => {
      const a = propAsset(place.key);
      /*
       * `ox`/`oy` nudge the PICTURE by a fraction of a cell, and nothing else.
       * A lantern is a sixth of a 64 px cell wide, and three of them snapped to
       * three cell centres read as a chessboard rather than as gear somebody put
       * down. Collision and depth still belong to the cell — a decoration that
       * silently blocked a cell it did not look like it was on would be a much
       * worse problem than a lantern half a cell to the left.
       */
      const px = (place.x + 0.5 + (place.ox ?? 0)) * this.T;
      const py = (place.y + 1 + (place.oy ?? 0)) * this.T;
      /*
       * The instance's scale MULTIPLIES the manifest's. The manifest knows the
       * artwork — that this crate was drawn half again too big — and that
       * correction has to survive somebody making one crate smaller than the
       * rest.
       */
      const scale = (a.scale ?? 1) * (place.scale ?? 1);
      const img = this.add.image(px, py, a.key, place.frame ?? 0)
        .setOrigin(a.origin.x, a.origin.y);
      if (scale !== 1) img.setScale(scale);
      if (place.flip) img.setFlipX(true);
      if (a.ground) {
        // Walked on, not past: a pier belongs under the player at every row.
        img.setDepth(2 + (place.depth ?? 0));
        this.groundLayer.add(img);
      } else {
        img.setDepth(10 + place.y + a.depth + (place.depth ?? 0));
        this.objectLayer.add(img);
      }
      this.propSprites.push(img);

      for (const [cx, cy] of footprintOf(a, place)) {
        if (this.map.passable[cy]?.[cx] === undefined) continue;
        this.map.passable[cy][cx] = false;
      }

      /*
       * Which prop is on which cell, for `interact()`.
       *
       * Built from the FOOTPRINT and not just the origin cell, so pressing E at
       * the left-hand half of a wide door opens it. The origin cell is written
       * last so that where two props overlap, the one actually standing there
       * wins over the one merely reaching across.
       */
      if (place.interact && place.interact.kind !== 'none') {
        for (const [cx, cy] of footprintOf(a, place)) {
          const k = `${cx},${cy}`;
          if (!this.propAt.has(k)) this.propAt.set(k, index);
        }
        this.propAt.set(`${place.x},${place.y}`, index);
      }
    });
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
          const img = this.add.image(x * this.T, y * this.T, this.tileset, cell.index).setOrigin(0);
          if (container === this.objectLayer) {
            // Sort by where the object STANDS, not by where this tile is drawn.
            // A roof three rows above its wall still belongs to the wall's row, and
            // a tree's canopy belongs to its trunk's — that is what lets the player
            // pass behind tall things instead of being clipped by them.
            img.setDepth(10 + y + cell.anchor);
          }
          container.add(img);
          if (cell.animate) this.animatedTiles.push({ img, family: cell.animate });
          if (cell.night >= 0) this.nightTiles.push({ img, day: cell.index, night: cell.night });
          if (cell.glow) {
            // A warm pool under a street lamp, or spilling from a lit window.
            //
            // Drawn ABOVE the night tint, not below it. A lit window under the tint
            // is a grey window: the one thing that has to stay warm after dark was
            // the one thing being dimmed with everything else.
            const g = this.add.image(x * this.T + this.T / 2, y * this.T + this.T * 0.9, 'glow')
              .setDepth(41)
              .setScale(cell.glow)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setAlpha(0);
            this.glows.push(g);
          }
          if (cell.smoke) {
            const sm = this.add.image(x * this.T, y * this.T - this.T, this.tileset, 0).setOrigin(0)
              .setDepth(10 + y + cell.anchor + 1);
            this.objectLayer.add(sm);
            this.animatedTiles.push({ img: sm, family: 'smoke' });
          }
        }
      }
    }
  }

  /**
   * The nearest cell to (x, y) that can actually be stood on.
   *
   * An arrival cell is authored in an editor, where the map is usually half
   * built, and the cell behind a door is very often the door's own cell — which
   * the door's footprint blocks. Dropping the player inside a wall means they
   * cannot move and the game looks broken, so a short outward search is worth
   * the twenty lines. It gives up after a few rings and uses the cell asked
   * for: a world with nowhere to stand is a problem the editor should report,
   * not one this should paper over for ever.
   */
  private standableNear(x: number, y: number) {
    if (this.canStand(x, y)) return { x, y };
    for (let r = 1; r <= 4; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (this.canStand(x + dx, y + dy)) return { x: x + dx, y: y + dy };
        }
      }
    }
    return { x, y };
  }

  private spawnPlayer(at: number, ty0: number) {
    const { x: tx, y: ty } = this.standableNear(at, ty0);
    const sprite = this.add
      .sprite(tx * this.T + this.T / 2, ty * this.T + this.T / 2 - this.lift(), this.actorSheet, 0)
      .setDepth(10 + ty + 0.5)
      .setOrigin(0.5, 0.7);
    // Pace exactly 1: the player's walk is the one the controls were tuned to,
    // and a player who walks at a different speed than last time feels broken
    // rather than human. The breath still gets its own phase.
    this.player = {
      sprite, tx, ty, dir: 'down', moving: false, pace: 1, phase: Math.random(),
    };
    this.playStand(this.player);
  }

  private spawnNpcs(interior?: string) {
    for (const npc of NPCS) {
      if ((npc.interior ?? undefined) !== interior) continue;
      const sprite = this.add
        .sprite(npc.x * this.T + this.T / 2, npc.y * this.T + this.T / 2 - this.lift(), `actor-${npc.sprite}`, 0)
        .setDepth(10 + npc.y + 0.5)
        .setOrigin(0.5, 0.7);
      const actor: Actor = {
        sprite, tx: npc.x, ty: npc.y, dir: 'down', moving: false, npc, ...this.gait(),
      };
      this.playStand(actor);
      this.npcs.push(actor);
    }
  }

  /* ───────────────────────── animation ───────────────────────── */

  private sheetOf(a: Actor) {
    return a.npc ? `actor-${a.npc.sprite}` : this.actorSheet;
  }

  /**
   * Which columns of this actor's sheet walk and which stand.
   *
   * Read from the loaded texture's own frame count rather than from a table: a
   * sheet is four rows whatever it is, so its width in columns is its frame
   * count over four, and a sheet that gains poses needs no change here. Cached
   * on the actor because this is asked every frame while they breathe.
   */
  private framesOf(a: Actor): ActorFrames {
    if (!a.frames) {
      const names = this.textures.get(this.sheetOf(a)).getFrameNames().length;
      a.frames = actorFrames(Math.max(1, Math.round(names / 4)));
    }
    return a.frames;
  }

  /**
   * Standing still is not a still frame.
   *
   * The older sheets draw the breath: two standing poses a pixel apart, played
   * slowly, which is what the idle animation is. The newer cast draws one
   * standing pose, so the breath is added by `breathe` below instead. Either
   * way a village of people holding perfectly still reads as a diorama.
   */
  private playStand(a: Actor) {
    // Back to real time: the idle's rate is a drawn breath, not a stride, so a
    // slow walker should not also breathe slowly.
    a.sprite.anims.timeScale = 1;
    a.sprite.play(`${this.sheetOf(a)}-idle-${a.dir}`, true);
  }

  private playWalk(a: Actor) {
    a.sprite.play(`${this.sheetOf(a)}-walk-${a.dir}`, true);
    // The animation has one rate, derived from the stride; a slower walker's
    // legs have to slow down with the rest of them or they skate.
    a.sprite.anims.timeScale = 1 / a.pace;
  }

  /**
   * The one-pixel rise and fall of standing still, for the sheets that do not
   * draw it.
   *
   * `y` is recomputed from the cell every frame rather than nudged, so this
   * cannot drift and cannot fight a walk tween: the moment somebody is moving,
   * the tween owns `y` and this leaves them alone.
   */
  private breathe(time: number) {
    for (const a of [this.player, ...this.npcs]) {
      if (!a || a.moving || !this.framesOf(a).breathe) continue;
      a.sprite.y = a.ty * this.T + this.T / 2 - this.lift() + bob(time, a.phase);
    }
  }

  /* ───────────────────────── movement ───────────────────────── */

  /**
   * A villager's own gait: how fast they walk and where their breath is.
   *
   * The spread is deliberately narrow — give or take a fifth — because the
   * point is that nobody is in lockstep, not that one villager sprints. Rolled
   * once per person at spawn and never again.
   */
  private gait() {
    return { pace: 0.85 + Math.random() * 0.4, phase: Math.random() };
  }

  private canStand(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return false;
    if (!this.map.passable[y][x]) return false;
    return !this.npcs.some((n) => n.tx === x && n.ty === y);
  }

  /**
   * Turn, then walk.
   *
   * Nobody changes direction and sets off in the same instant; a character who
   * does reads as a cursor rather than a person. So the first press in a new
   * direction turns the shoulders and costs TURN_MS, and the step follows. The
   * three answers are told apart by the caller because they mean different
   * things to a click-to-move path: a turn must not cancel it, a block must.
   */
  private go(a: Actor, dir: DirName, onDone?: () => void): 'turned' | 'moved' | 'blocked' {
    if (a.moving || (a.turn ?? 0) > 0) return 'blocked';
    if (a.dir !== dir) {
      a.dir = dir;
      a.turn = TURN_MS;
      this.playStand(a);
      return 'turned';
    }
    return this.step(a, dir, onDone) ? 'moved' : 'blocked';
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
      x: nx * this.T + this.T / 2,
      y: ny * this.T + this.T / 2 - this.lift(),
      duration: WALK_MS * a.pace,
      onComplete: () => {
        a.moving = false;
        a.sprite.setDepth(10 + ny + 0.5);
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
    const tx = Math.floor(world.x / this.T);
    const ty = Math.floor(world.y / this.T);

    // Clicking a person walks you to them and starts the conversation; clicking a
    // door walks you to it and opens it. Clicking the ground just walks.
    const npc = this.npcs.find((n) => n.tx === tx && n.ty === ty);
    if (npc) {
      const near = this.adjacentTo(tx, ty);
      if (near) this.path = this.findPath({ x: this.player.tx, y: this.player.ty }, near);
      this.talkTo = npc;
      return;
    }
    this.talkTo = null;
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

  /**
   * What E would act on, as a thing rather than as an effect.
   *
   * `interact` does it and `prompt` names it, from this one lookup. They used to
   * be the same method, and then the prompt would have had to repeat the search
   * — a prompt that can disagree with the key is worse than no prompt at all.
   *
   * The order is the game's rule about what you mean: somebody in front of you,
   * then a placed object, then a door. Within the last two, in front of you
   * first and under your feet second, because facing a thing is how you say
   * which thing you mean, and standing on a portal pad beside a door should
   * still let you open the door.
   */
  private target(): Target | null {
    const { x, y } = this.facingTile();
    const here = [{ x, y }, { x: this.player.tx, y: this.player.ty }];

    const who = this.npcs.find((n) => n.tx === x && n.ty === y);
    // Somebody the editor placed without naming a villager has no approved lines,
    // and an empty dialogue box is worse than no dialogue box. They are scenery:
    // you can walk up to them and they stay quiet. See spawnWorldNpcs.
    if (who?.npc && who.npc.lines.length) return { kind: 'npc', who };

    for (const t of here) {
      const i = this.propAt.get(`${t.x},${t.y}`);
      const act = i === undefined ? undefined : this.placeProps[i]?.interact;
      if (act && act.kind !== 'none') return { kind: 'prop', act };
    }

    // A door under your feet or in front of you.
    //
    // Both layers have to be consulted. A village door is an OBJECT; a room's way
    // out is painted on the GROUND. This used to read `objects[y][x] ?? ground[y][x]`
    // — and an object cell always exists, even where it is empty, so the ground was
    // never reached and no building could be left once entered.
    for (const t of here) {
      for (const cell of [this.map.objects[t.y]?.[t.x], this.map.ground[t.y]?.[t.x]]) {
        if (!cell) continue;
        if (cell.exit) return { kind: 'exit' };
        if (cell.door && this.place === 'village') {
          const to = DOORS[`${t.x},${t.y}`];
          if (to) return { kind: 'door', to, at: { x: t.x, y: t.y } };
        }
      }
    }
    return null;
  }

  private interact() {
    if (this.blocked || this.player.moving) return;
    const t = this.target();
    if (!t) return;
    switch (t.kind) {
      case 'npc':
        // Turn to face whoever is being spoken to, which is free and is the
        // difference between a conversation and two people shouting past each other.
        t.who.dir = this.player.dir === 'up' ? 'down'
          : this.player.dir === 'down' ? 'up'
            : this.player.dir === 'left' ? 'right' : 'left';
        this.playStand(t.who);
        bus.emit('dialogue', t.who.npc);
        return;
      case 'prop':
        this.useProp(t.act);
        return;
      case 'exit':
        this.leaveInterior();
        return;
      case 'door':
        this.enterInterior(t.to, t.at);
        return;
      default:
    }
  }

  /**
   * Tell the interface what E would do, when that changes.
   *
   * A VERB AND NOTHING ELSE. "Read the label", never what the label says: the
   * prompt exists so that an interactive thing is not invisible, and the moment
   * it starts summarising what is behind it, every crate in the village becomes
   * a place for the case to leak out of — AGENTS.md §4. An object's own `label`
   * is allowed here because it is capped at a verb's length (LABEL_MAX) and the
   * editor offers no other free text.
   *
   * Only emitted on a change, so the bus is quiet while you stand still.
   */
  private prompt() {
    const t = this.blocked ? null : this.target();
    let verb = '';
    if (t?.kind === 'npc') verb = KIND_VERBS.talk;
    else if (t?.kind === 'exit') verb = 'Go back outside';
    else if (t?.kind === 'door') verb = KIND_VERBS.enter;
    else if (t?.kind === 'prop') verb = t.act.label?.trim() || KIND_VERBS[t.act.kind];
    if (verb === this.prompted) return;
    this.prompted = verb;
    bus.emit('prompt', verb);
  }

  /**
   * Do what a placed object says it does.
   *
   * Every branch but the two travel ones hands an IDENTIFIER to the interface
   * over the bus and stops. The scene does not know what a sample looks like,
   * what a note says or what an archive is for, and it must not learn: that is
   * all DOM text with a copy button, for the reason in AGENTS.md §3, and the
   * canvas has no business holding any of it.
   *
   * An id that names nothing is a warning and nothing else. A world may have
   * been saved when a sample existed and loaded after it was renamed, and a
   * half-built map should not be able to crash the game.
   */
  private useProp(act: Interaction) {
    switch (act.kind) {
      case 'enter':
      case 'travel':
        if (act.to) this.travelTo(act.to, act.effect ?? (act.kind === 'travel' ? 'flash' : 'fade'));
        else console.warn('a connection with no destination was used');
        return;
      case 'talk': {
        const npc = NPCS.find((n) => n.id === act.npc);
        if (npc?.lines.length) bus.emit('dialogue', npc);
        else console.warn(`talk names "${act.npc}", who has no approved lines`);
        return;
      }
      case 'examine':
        bus.emit('examine', act.note);
        return;
      case 'sample':
        bus.emit('collect', act.sample);
        return;
      case 'readout':
        bus.emit('readout', act.sample);
        return;
      case 'document':
        bus.emit('document', act.document);
        return;
      case 'archive':
        bus.emit('archive', act.archive);
        return;
      default:
    }
  }

  /**
   * Go somewhere else: a door, a stair, or three hundred years.
   *
   * ONE path for all of them. A building entrance and a temporal portal are the
   * same operation — leave here at this cell, arrive there at that cell — and
   * the only difference is what the screen does in between. Two mechanisms
   * would mean two sets of bugs about arrival positions, and the portal's would
   * be the one nobody tested.
   *
   * `returnTo` is cleared, because a world-to-world connection is explicit:
   * the way back is another connection the author placed, not a hidden memory
   * of where you came from. That memory belongs to the village's interiors,
   * which have no placed exits of their own.
   */
  travelTo(to: Destination, effect: 'fade' | 'flash' | 'dissolve' = 'fade') {
    if (this.travelling) return;
    const there = placeById(to.place);
    if (!there) {
      console.warn(`cannot travel to "${to.place}": no such place`);
      return;
    }
    this.travelling = true;
    const cam = this.cameras.main;
    // Cosmetic only. A doorway is a short dark fade; a portal is a white flash
    // and a longer one, because three hundred years should not pass the same
    // way as a door.
    const [out, back, r, g, b] = effect === 'flash' ? [220, 420, 255, 255, 255]
      : effect === 'dissolve' ? [520, 520, 20, 28, 40]
        : [160, 160, 0, 0, 0];
    cam.fadeOut(out, r, g, b);
    cam.once('camerafadeoutcomplete', () => {
      this.returnTo = null;
      this.loadPlace(to.place, to.x, to.y);
      if (to.facing) {
        this.player.dir = to.facing;
        this.playStand(this.player);
      }
      cam.fadeIn(back, r, g, b);
      this.travelling = false;
    });
  }

  private enterInterior(id: string, door: { x: number; y: number }) {
    this.returnTo = { x: door.x, y: door.y + 1 };
    const room = INTERIORS[id];
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.loadPlace(id, room.spawn.x, room.spawn.y);
      this.cameras.main.fadeIn(160, 0, 0, 0);
    });
  }

  private leaveInterior() {
    const back = this.returnTo ?? SPAWN;
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.loadPlace('village', back.x, back.y);
      this.cameras.main.fadeIn(160, 0, 0, 0);
    });
  }

  /* ───────────────────────── frame ───────────────────────── */

  update(time: number, delta: number) {
    this.clock.advance(delta);
    this.tickAnimatedTiles(time);
    this.tickLighting();
    this.weather.update(delta, this.cameras.main);
    for (const a of [this.player, ...this.npcs]) {
      if (a && (a.turn ?? 0) > 0) a.turn = Math.max(0, (a.turn ?? 0) - delta);
    }
    this.wanderNpcs(delta);
    this.breathe(time);
    // Before the early return below: the prompt has to be able to go away while
    // a panel is open or while the player is walking, not only while they are
    // free to press E.
    this.prompt();

    if (this.blocked || this.player.moving) return;

    const k = this.keys;
    let dir: DirName | null = null;
    if (k.LEFT.isDown || k.A.isDown) dir = 'left';
    else if (k.RIGHT.isDown || k.D.isDown) dir = 'right';
    else if (k.UP.isDown || k.W.isDown) dir = 'up';
    else if (k.DOWN.isDown || k.S.isDown) dir = 'down';

    if (dir) {
      this.path = [];               // the keyboard cancels a click you changed your mind about
      this.talkTo = null;
      if (this.go(this.player, dir) === 'blocked') this.playStand(this.player);
      return;
    }

    if (this.path.length) {
      const next = this.path[0];
      const d: DirName = next.x < this.player.tx ? 'left'
        : next.x > this.player.tx ? 'right'
          : next.y < this.player.ty ? 'up' : 'down';
      const went = this.go(this.player, d);
      if (went === 'moved') this.path.shift();
      // A turn is part of walking the path, not a failure of it: the step comes
      // on the next frame but one. Only an actual obstruction cancels.
      else if (went === 'blocked') this.path = [];
      return;
    }

    // Arrived from a click on somebody. They may have wandered off while the
    // player walked over; then the click was only a walk.
    if (this.talkTo) {
      const who = this.talkTo;
      this.talkTo = null;
      const dx = who.tx - this.player.tx;
      const dy = who.ty - this.player.ty;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        this.face(dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down');
        this.interact();
        return;
      }
    }

    this.playStand(this.player);
  }

  /**
   * Water, foliage, smoke and candle flames.
   *
   * Every animated family is a run of consecutive tile indices — make-tiles.mjs
   * guarantees it — so a frame is the family's first index plus n. Three speeds:
   * the sea and the shore breathe, leaves stir slower than that, and smoke and a
   * flame move quickly because still smoke reads as a dead house.
   */
  private tickAnimatedTiles(time: number) {
    const sea = Math.floor(time / 300) % 4;
    const leaf = Math.floor(time / 460) % 4;
    const fast = Math.floor(time / 150) % 4;
    for (const t of this.animatedTiles) {
      const fam = FAMILY[t.family] ?? HARBOUR_FAMILY[t.family];
      if (!fam) continue;
      const phase = fam.speed === 'fast' ? fast : fam.speed === 'leaf' ? leaf : sea;
      t.img.setFrame((t.first ?? fam.first) + (phase % fam.count));
    }
  }

  /**
   * Day and night as one flat tint over the whole scene, plus warm pools at the
   * windows. Flat, because a per-pixel light at 16×16 is a blur and the point of this
   * look is that nothing is blurred.
   */
  private tickLighting() {
    const outside = this.clock.darkness();
    // A room with two small windows is dim at noon and black at night. The floor is
    // never as bright as the street, which is what makes a doorway worth walking
    // through, and it gives the hearth and the candles something to be brighter than.
    const dark = this.inside ? Math.max(0.42, outside * 0.9) : outside;
    // A blue night rather than a black one, and a good deal lighter than it was.
    // The brief for this village is "atmospheric but readable": you should be able
    // to see where the path goes at midnight, and the colour should tell you it is
    // night without the brightness having to.
    this.nightLayer.setFillStyle(this.inside ? 0x1A1208 : 0x16294A, dark * 0.46);

    // Windows and lamps swap tile, rather than being tinted. A lit window is a
    // different piece of art from a dark one — warm frame, curtain, a figure's
    // shadow — and no amount of tinting gets you that.
    const night = this.clock.isNight();
    if (night !== this.wasNight) {
      this.wasNight = night;
      for (const t of this.nightTiles) t.img.setFrame(night ? t.night : t.day);
    }
    // The pools under the lamps come up with the dark, slightly ahead of the swap,
    // so dusk arrives gradually instead of switching.
    const lit = Math.max(0, (dark - 0.25) / 0.75);
    for (const g of this.glows) g.setAlpha(lit);


    audio.setDarkness(outside);
    bus.emit('clock', this.clock.toString());
  }

  /**
   * How a villager passes the time.
   *
   * One random step every few seconds is what this used to be, and it is the
   * motion of a chess piece: every move the same length, every move a new
   * direction, always a pause between. People walk in RUNS — two to four steps
   * the same way, briskly, then a stand of a few seconds — and sometimes they
   * do not walk at all but turn to look at something. That is the whole of the
   * rule here, and it is why `run` exists on the actor.
   *
   * Nobody leaves their `roam` box, and a villager with roam 0 stays put: that
   * contract is what lets a world place somebody beside a door and know they
   * will still be there. See src/content/npcs.ts.
   */
  private wanderNpcs(delta: number) {
    // Nobody wanders off while a panel is open — above all not the person the
    // player is in the middle of talking to.
    if (this.blocked) return;
    const dirs: DirName[] = ['up', 'down', 'left', 'right'];
    for (const a of this.npcs) {
      if (!a.npc || a.npc.roam === 0 || a.moving || (a.turn ?? 0) > 0) continue;
      a.wait = (a.wait ?? 1200 + Math.random() * 3000) - delta;
      if (a.wait > 0) continue;

      const home = a.npc;
      const within = (d: DirName) => {
        const dx = d === 'left' ? -1 : d === 'right' ? 1 : 0;
        const dy = d === 'up' ? -1 : d === 'down' ? 1 : 0;
        // canStand knows about walls and other villagers but not the player,
        // who used to be walked into and stood on.
        if (a.tx + dx === this.player.tx && a.ty + dy === this.player.ty) return false;
        return Math.abs(a.tx + dx - home.x) <= home.roam
          && Math.abs(a.ty + dy - home.y) <= home.roam;
      };

      // Mid-run: carry straight on, with no pause, which is what makes it read
      // as going somewhere rather than as a series of twitches.
      if ((a.run ?? 0) > 0 && within(a.dir)) {
        a.run = (a.run ?? 0) - 1;
        if (this.step(a, a.dir, () => this.playStand(a))) continue;
      }

      a.run = 0;
      a.wait = 1400 + Math.random() * 3600;
      const open = dirs.filter(within);
      if (!open.length) continue;
      const d = open[Math.floor(Math.random() * open.length)];
      // One time in four, just look: a glance costs nothing, keeps somebody in
      // the spot the world put them, and is most of what people actually do.
      if (Math.random() < 0.25) {
        this.go(a, d);
        continue;
      }
      a.run = 1 + Math.floor(Math.random() * 3);   // this step, plus one to three more
      this.go(a, d, () => this.playStand(a));
    }
  }
}
