/*
 * The editor's picture of the asset manifest.
 *
 * It reads exactly what the game reads — `ALL_ASSETS` and the approval gate in
 * src/content/assets.ts — and turns it into canvases it can draw. There is no
 * editor-side list of assets to keep in step: register artwork in the manifest
 * and it appears in the library, with its real size, origin, collision,
 * scale and depth. That is the whole requirement, and it is met by not having a
 * second list rather than by syncing two.
 *
 * It loads with plain Image elements rather than through Phaser, because the
 * editor is not a game: it has no scene, no loop and no physics, and starting a
 * WebGL context to draw thumbnails would be a lot of machinery for a palette.
 */

import {
  ALL_ASSETS, footprintOf, isUsable, type Asset, type PropAsset, type SheetAsset,
} from '../content/assets';
import { ACTOR_SHEETS } from '../content/tile-index';
import { NPCS } from '../content/npcs';

export interface PropEntry {
  asset: PropAsset;
  /** The prop's pixels, already cut out of its pack sheet if it came from one. */
  image: CanvasImageSource;
  /** Width and height of ONE frame, in pixels, before `scale`. */
  frameWidth: number;
  frameHeight: number;
  frames: number;
  category: string;
}

export interface SheetEntry {
  asset: SheetAsset;
  image: CanvasImageSource;
  columns: number;
  /** How many frames the sheet actually holds. */
  count: number;
}

/**
 * A character sheet, for placing people.
 *
 * Four rows of six — down, left, right, up — the same contract BootScene
 * builds animations from. The editor only ever draws frame 0 of a row.
 */
export interface ActorEntry {
  /** The sheet name, WITHOUT the `actor-` prefix. This is what a world stores. */
  name: string;
  image: CanvasImageSource;
  frameWidth: number;
  frameHeight: number;
}

export interface Atlas {
  props: Map<string, PropEntry>;
  sheets: Map<string, SheetEntry>;
  actors: Map<string, ActorEntry>;
  /** Villagers that already exist, for attaching an identity to a placement. */
  villagers: Array<{ id: string; name: string; sprite: string }>;
  /** Categories in display order, each with its props. */
  categories: Array<{ name: string; props: PropEntry[] }>;
  /** Assets the manifest describes but which would not load. */
  problems: string[];
}

/* ───────────────────────── categories ─────────────────────────
 *
 * Derived from the key, not declared per asset, so that artwork added to the
 * manifest tomorrow lands in a sensible group without anybody editing a table
 * here. A word that matches nothing falls into "Other", which is visible and
 * fixable rather than silently missing.
 *
 * First match wins, so the order of this list is the rule.
 */
const CATEGORIES: Array<[string, RegExp]> = [
  // The two auto-sliced packs carry a prefix, so they are matched first and by
  // prefix. Without this a laboratory bench lands under "Fixtures" with the
  // village furniture, because the word "bench" is in both.
  ['Interior — structure', /^i-(wall|post|door|window|floor|rug|fireplace|stove)/],
  ['Interior — furniture', /^i-(bed|nightstand|table|wardrobe|dresser|bookcase|cabinet|clock|chair|stool|bench|washstand|chest|shelf)/],
  ['Interior — household', /^i-/],
  ['Laboratory — structure', /^l-(wall|pillar|door|window|vent|floor|panel|pad|grille|hatch|monitor|fan)/],
  ['Laboratory — furniture', /^l-(cabinet|lockers|drawers|shelf|sink|bench|fume|freezer|fridge|desk|trolley|table|stool|chair)/],
  ['Laboratory — instruments', /^l-(sequencer|thermocycler|centrifuge|microscope|safety|incubator|liquid|robot|growth|workstation|screen|console|sampler|reader|rack|light|lamp)/],
  ['Laboratory — bench and stores', /^l-/],
  ['Buildings', /house|cottage|barn|shed|loft|church|smithy|tavern|fishhouse/],
  ['Docks & water', /dock|pier|jetty|slip|bollard|quay-?deck/],
  ['Boats', /boat|smack|dinghy|skiff/],
  ['Market & gear', /stall|market|rack|net|crate|barrel|basket|pot|rope|fish/],
  ['Nature', /tree|bush|shrub|rock|stone|grass|flower|reed|hedge/],
  ['Fixtures', /lamp|lantern|sign|post|well|fence|gate|bench|cart|wheel/],
  ['Other', /./],
];

/*
 * Display order, which is NOT the matching order above.
 *
 * Matching has to try the prefixed packs first, because "bench" appears in the
 * harbour's keyword list and in both of the prefixed packs. Display wants the
 * opposite: the outdoor pack is what most maps are built from, so it goes at
 * the top and the two indoor packs follow. A category not named here keeps its
 * place in the matching order, so adding a pack cannot make it invisible.
 */
const ORDER = [
  'Buildings', 'Docks & water', 'Boats', 'Market & gear', 'Nature', 'Fixtures',
  'Interior — structure', 'Interior — furniture', 'Interior — household',
  'Laboratory — structure', 'Laboratory — furniture', 'Laboratory — instruments',
  'Laboratory — bench and stores',
  'Other',
];

function categoryOf(key: string): string {
  const k = key.toLowerCase();
  for (const [name, re] of CATEGORIES) if (re.test(k)) return name;
  return 'Other';
}

/* ───────────────────────── loading ───────────────────────── */

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

/** Cut a rectangle out of a loaded image into a canvas of its own. */
function cut(src: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

/**
 * Load every usable asset.
 *
 * Shared pack sheets are fetched once and the props cut out of them, the same
 * way BootScene does it, so a pack of fifty objects in one atlas is one request
 * here too.
 */
export async function loadAtlas(base = './'): Promise<Atlas> {
  const usable = ALL_ASSETS.filter(isUsable);
  const files = [...new Set(usable.map((a) => a.file))];
  const problems: string[] = [];

  const images = new Map<string, HTMLImageElement>();
  await Promise.all(files.map(async (f) => {
    try {
      images.set(f, await load(base + f));
    } catch (e) {
      problems.push((e as Error).message);
    }
  }));

  const props = new Map<string, PropEntry>();
  const sheets = new Map<string, SheetEntry>();
  const actors = new Map<string, ActorEntry>();

  /*
   * The village's seven character sheets are not in the manifest — they are
   * generated, all the same shape, and listed in tile-index.ts, which is where
   * BootScene reads them from too. Loading them here as well means the editor
   * can place a villager as readily as a barrel, without inventing a second
   * place for them to be declared.
   */
  await Promise.all(ACTOR_SHEETS.map(async (name: string) => {
    try {
      actors.set(name, {
        name,
        image: await load(`${base}assets/actor-${name}.png`),
        frameWidth: 16,
        frameHeight: 24,
      });
    } catch (e) {
      problems.push((e as Error).message);
    }
  }));

  for (const a of usable as Asset[]) {
    const img = images.get(a.file);
    if (!img) continue;

    if (a.kind === 'sheet' && a.key.startsWith('actor-')) {
      actors.set(a.key.slice('actor-'.length), {
        name: a.key.slice('actor-'.length),
        image: img,
        frameWidth: a.frame.width,
        frameHeight: a.frame.height,
      });
      continue;
    }

    if (a.kind === 'sheet') {
      const sp = a.spacing ?? 0;
      const m = a.margin ?? 0;
      const rows = Math.max(1, Math.floor((img.naturalHeight - m * 2 + sp) / (a.frame.height + sp)));
      sheets.set(a.key, {
        asset: a, image: img, columns: a.columns, count: a.columns * rows,
      });
      continue;
    }

    const frames = a.animation?.frames ?? 1;
    const fw = a.animation?.frameWidth ?? a.size.width;
    const fh = a.size.height;
    const image = a.region
      ? cut(img, a.region.x, a.region.y, fw * frames, fh)
      : img;
    props.set(a.key, {
      asset: a, image, frameWidth: fw, frameHeight: fh, frames, category: categoryOf(a.key),
    });
  }

  const listed = CATEGORIES.map(([n]) => n);
  const rank = (n: string) => {
    const i = ORDER.indexOf(n);
    return i < 0 ? ORDER.length + listed.indexOf(n) : i;
  };
  const order = [...new Set([...listed])].sort((a, b) => rank(a) - rank(b));
  const grouped = new Map<string, PropEntry[]>();
  for (const p of props.values()) {
    const list = grouped.get(p.category) ?? [];
    list.push(p);
    grouped.set(p.category, list);
  }
  const categories = order
    .filter((n) => grouped.has(n))
    .map((name) => ({
      name,
      props: grouped.get(name)!.sort((a, b) => a.asset.key.localeCompare(b.asset.key)),
    }));

  const villagers = NPCS.map((n) => ({ id: n.id, name: n.name, sprite: n.sprite }));
  return { props, sheets, actors, villagers, categories, problems };
}

/** Row order on every actor sheet, and the order a world stores `facing` in. */
export const FACINGS = ['down', 'left', 'right', 'up'] as const;

/**
 * Where a person's picture lands, in world pixels.
 *
 * Mirrors `WorldScene.spawnWorldNpcs`: the cell centre, lifted a quarter of a
 * cell so they stand in it rather than on its bottom edge, with origin
 * (0.5, 0.7). The lift and the origin are the game's, not the editor's — an
 * editor that drew people a few pixels from where the game puts them would be
 * wrong in exactly the way nobody notices until a villager is half inside a
 * wall.
 */
export function npcBox(
  e: ActorEntry,
  p: { x: number; y: number },
  tileSize: number,
): PropBox {
  const cx = p.x * tileSize + tileSize / 2;
  const cy = p.y * tileSize + tileSize / 2 - Math.round(tileSize / 4);
  return {
    x: cx - e.frameWidth * 0.5,
    y: cy - e.frameHeight * 0.7,
    w: e.frameWidth,
    h: e.frameHeight,
  };
}

/* ───────────────────────── geometry ─────────────────────────
 *
 * One place that knows how a prop sits on the map, used by the renderer, the
 * hit test and the selection outline. Three copies of this arithmetic drifting
 * apart is how an editor ends up drawing a thing somewhere you cannot click it.
 */

export interface PropBox {
  x: number; y: number; w: number; h: number;
}

/**
 * Where a prop's picture lands, in world pixels.
 *
 * Mirrors `WorldScene.paintProps` exactly: the origin cell, plus the sub-cell
 * nudge, with the manifest's origin fractions and `scale` applied. If this and
 * the game ever disagree the editor is lying, so they are written to look the
 * same deliberately.
 */
export function propBox(
  e: PropEntry,
  p: { x: number; y: number; ox?: number; oy?: number; scale?: number },
  tileSize: number,
): PropBox {
  // The manifest's scale and the instance's, multiplied — the same product
  // WorldScene.paintProps uses. An instance can only ever make a thing smaller
  // (validateWorld caps it at 1), because magnifying pixel art past 1:1 is the
  // mistake STYLE_GUIDE §12 exists to prevent.
  const s = (e.asset.scale ?? 1) * (p.scale ?? 1);
  const w = e.frameWidth * s;
  const h = e.frameHeight * s;
  const cx = (p.x + 0.5 + (p.ox ?? 0)) * tileSize;
  const cy = (p.y + 1 + (p.oy ?? 0)) * tileSize;
  return {
    x: cx - w * e.asset.origin.x,
    y: cy - h * e.asset.origin.y,
    w,
    h,
  };
}

/**
 * The cells a prop blocks.
 *
 * Through `footprintOf`, which is the game's own function — so a prop shrunk to
 * half size blocks the same cells in the editor's overlay as it does under the
 * player's feet. Working it out here instead is how an editor comes to show a
 * footprint that is not the one the game uses.
 */
export function propCells(
  e: PropEntry,
  p: { x: number; y: number; scale?: number },
): Array<[number, number]> {
  return footprintOf(e.asset, p);
}

/**
 * Where a prop's ANCHOR is, in world pixels: the point the manifest's origin
 * names, which is what the cell, the depth sort and the footprint all hang off.
 *
 * Worth drawing, because it is not the middle of the picture and it is not the
 * middle of the cell. A bollard's anchor is the bottom of its post; a jetty's
 * is the bottom centre of a piece that extends over water. Showing it is the
 * difference between nudging a prop by feel and knowing what you are moving.
 */
export function propAnchor(
  p: { x: number; y: number; ox?: number; oy?: number },
  tileSize: number,
): [number, number] {
  return [(p.x + 0.5 + (p.ox ?? 0)) * tileSize, (p.y + 1 + (p.oy ?? 0)) * tileSize];
}
