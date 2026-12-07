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
  ALL_ASSETS, isUsable, type Asset, type PropAsset, type SheetAsset,
} from '../content/assets';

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

export interface Atlas {
  props: Map<string, PropEntry>;
  sheets: Map<string, SheetEntry>;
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
  ['Buildings', /house|cottage|barn|shed|loft|church|smithy|tavern|fishhouse/],
  ['Docks & water', /dock|pier|jetty|slip|bollard|quay-?deck/],
  ['Boats', /boat|smack|dinghy|skiff/],
  ['Market & gear', /stall|market|rack|net|crate|barrel|basket|pot|rope|fish/],
  ['Nature', /tree|bush|shrub|rock|stone|grass|flower|reed|hedge/],
  ['Fixtures', /lamp|lantern|sign|post|well|fence|gate|bench|cart|wheel/],
  ['Other', /./],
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

  for (const a of usable as Asset[]) {
    const img = images.get(a.file);
    if (!img) continue;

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

  const order = CATEGORIES.map(([n]) => n);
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

  return { props, sheets, categories, problems };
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
  p: { x: number; y: number; ox?: number; oy?: number },
  tileSize: number,
): PropBox {
  const s = e.asset.scale ?? 1;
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

/** The cells a prop blocks, from the manifest's footprint. */
export function propCells(e: PropEntry, p: { x: number; y: number }): Array<[number, number]> {
  return e.asset.collision.map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number]);
}
