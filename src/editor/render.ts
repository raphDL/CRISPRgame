/*
 * Drawing a world onto a 2D canvas.
 *
 * The ground goes through `buildTerrain` — the game's own terrain system, not a
 * copy of it — so fringes, variant selection and material priority are
 * literally the same code that runs in Phaser. An editor that approximated the
 * terrain would show you a coastline that changed shape when you pressed play,
 * which is the one thing a level editor must never do.
 *
 * Props are drawn in the same depth order the game uses: (row + depth), with
 * everything that is `ground` underneath. See `WorldScene.paintProps`.
 */

import { buildTerrain, type TerrainGrid } from '../game/systems/terrain';
import type { World } from '../content/world';
import {
  FACINGS, npcBox, propAnchor, propBox, propCells,
  type ActorEntry, type Atlas, type PropEntry,
} from './atlas';

/** What is selected: a prop or a person, by index into its own list. */
export interface Sel { k: 'p' | 'n'; i: number }

export interface Camera {
  /** World pixel at the top-left of the viewport. */
  x: number;
  y: number;
  zoom: number;
}

export interface Overlays {
  grid: boolean;
  collision: boolean;
  selected: Sel[];
  /** A prop being dragged or about to be placed, drawn as a ghost. */
  ghost?: {
    key: string; x: number; y: number; ox?: number; oy?: number; frame?: number;
  };
  /** Cells the pointer brush is over. */
  brush?: Array<[number, number]>;
}

/** Terrain for a world, with the error surfaced rather than thrown at the UI. */
export function terrainOf(world: World): { grid: TerrainGrid } | { error: string } {
  const index = world.tileIndex ?? {};
  try {
    return {
      grid: buildTerrain(world.terrain, world.materials, (n) => {
        const i = index[n];
        if (i === undefined) throw new Error(`the tileset has no tile called "${n}"`);
        return i;
      }),
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** World pixels -> screen pixels. */
export function toScreen(cam: Camera, wx: number, wy: number): [number, number] {
  return [(wx - cam.x) * cam.zoom, (wy - cam.y) * cam.zoom];
}

/** Screen pixels -> world pixels. */
export function toWorld(cam: Camera, sx: number, sy: number): [number, number] {
  return [sx / cam.zoom + cam.x, sy / cam.zoom + cam.y];
}

/** The camera that fits a whole world into a viewport, with a little margin. */
export function fitCamera(world: World, vw: number, vh: number): Camera {
  const w = world.width * world.tileSize;
  const h = world.height * world.tileSize;
  /*
   * Fractional zoom, unlike the game, which only ever zooms by whole numbers so
   * that nearest-neighbour stays crisp. Here it is the right trade: being able
   * to see the whole of a 32 x 32 map at once matters more than the ground
   * being pixel-exact while you are looking at its shape.
   */
  const zoom = Math.min(vw / (w + 64), vh / (h + 64));
  return { x: (w - vw / zoom) / 2, y: (h - vh / zoom) / 2, zoom };
}

const COLLISION_FILL = 'rgba(224, 72, 72, 0.32)';
const SELECT = '#58C8FF';
/** The selected prop's own footprint, outlined rather than filled. */
const FOOTPRINT = 'rgba(224, 72, 72, 0.85)';
/** Its anchor: the point the origin, the cell and the depth sort all refer to. */
const ORIGIN = '#FFD166';

/**
 * Where a prop sorts, including its own render-order nudge.
 *
 * `depth` on an instance is in ROWS, added to the manifest's: +1 puts a crate
 * in front of the thing on the row below it, -1 behind. Rows rather than an
 * absolute number so that a nudge means the same thing wherever the prop is
 * standing, and so that the file stays readable.
 */
function sortOf(p: { y: number; depth?: number }, e: PropEntry): number {
  return p.y + e.asset.depth + (p.depth ?? 0);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  world: World,
  atlas: Atlas,
  cam: Camera,
  ov: Overlays,
  grid: TerrainGrid | null,
  /**
   * Device pixels per CSS pixel.
   *
   * The canvas's backing store is this much bigger than the box it is shown
   * in, so that the artwork is sharp on a retina screen. EVERYTHING ELSE here
   * works in CSS pixels, including the camera and every pointer coordinate, so
   * this is applied once as the base transform and never thought about again.
   *
   * Resetting the transform to the identity instead — which is what this did
   * at first — draws the world at 1:1 into a backing store twice the size, so
   * on a 2x display the map appears at half size in the top-left corner while
   * the mouse still maps to where it ought to have been. That is not a
   * rounding error, it is the whole picture in the wrong place.
   */
  dpr = 1,
) {
  const T = world.tileSize;
  const vw = ctx.canvas.width / dpr;
  const vh = ctx.canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.fillStyle = '#10151C';
  ctx.fillRect(0, 0, vw, vh);

  ctx.save();
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  // Nearest-neighbour: the artwork is pixel art and smoothing it is the one
  // thing that makes it look like a photograph of a game rather than a game.
  ctx.imageSmoothingEnabled = false;

  /* ── the ground ── */
  const sheet = atlas.sheets.get(world.tileset);
  const visible = {
    x0: Math.max(0, Math.floor(cam.x / T) - 1),
    y0: Math.max(0, Math.floor(cam.y / T) - 1),
    x1: Math.min(world.width, Math.ceil((cam.x + vw / cam.zoom) / T) + 1),
    y1: Math.min(world.height, Math.ceil((cam.y + vh / cam.zoom) / T) + 1),
  };

  if (sheet && grid) {
    const fw = sheet.asset.frame.width;
    const fh = sheet.asset.frame.height;
    const sp = sheet.asset.spacing ?? 0;
    const m = sheet.asset.margin ?? 0;
    const blit = (frame: number, x: number, y: number) => {
      if (frame < 0) return;
      const sx = m + (frame % sheet.columns) * (fw + sp);
      const sy = m + Math.floor(frame / sheet.columns) * (fh + sp);
      ctx.drawImage(sheet.image, sx, sy, fw, fh, x * T, y * T, T, T);
    };
    for (let y = visible.y0; y < visible.y1; y += 1) {
      for (let x = visible.x0; x < visible.x1; x += 1) {
        blit(grid.cells[y][x].base, x, y);
      }
    }
    // Fringes in a second pass, for the same reason the game does it: a fringe
    // belongs to the material spilling IN, so it has to land on top of a
    // neighbour that may not have been drawn yet.
    for (let y = visible.y0; y < visible.y1; y += 1) {
      for (let x = visible.x0; x < visible.x1; x += 1) {
        for (const o of grid.cells[y][x].overlays) blit(o, x, y);
      }
    }
  } else {
    ctx.fillStyle = '#1C2430';
    ctx.fillRect(0, 0, world.width * T, world.height * T);
  }

  /* ── props and people, together, in the game's depth order ──
   *
   * People sort at (row + 0.5), the same half-step the player gets, so a
   * villager standing on the row a house occupies is drawn in front of its
   * wall and behind the house on the row below. Sorting the two lists
   * separately would put every person either in front of or behind every prop.
   */
  const order = world.props
    .map((p, i) => ({ p, i, e: atlas.props.get(p.key) }))
    .filter((o) => o.e)
    .sort((a, b) => {
      const ag = a.e!.asset.ground ? 0 : 1;
      const bg = b.e!.asset.ground ? 0 : 1;
      if (ag !== bg) return ag - bg;
      return sortOf(a.p, a.e!) - sortOf(b.p, b.e!);
    });

  const people = (world.npcs ?? [])
    .map((n, i) => ({ n, i, e: atlas.actors.get(n.sprite) }))
    .filter((o) => o.e);

  type Drawable = { sort: number; go: () => void };
  const queue: Drawable[] = [
    ...order.map(({ p, e }) => ({
      sort: e!.asset.ground ? -1e6 + (p.depth ?? 0) : sortOf(p, e!),
      go: () => drawProp(ctx, e!, p, T, 1),
    })),
    ...people.map(({ n, e }) => ({
      sort: n.y + 0.5,
      go: () => drawNpc(ctx, e!, n, T, 1),
    })),
  ];
  queue.sort((a, b) => a.sort - b.sort);
  for (const d of queue) d.go();

  /* ── overlays ── */
  if (ov.collision) {
    ctx.fillStyle = COLLISION_FILL;
    for (const { p, e } of order) {
      for (const [cx, cy] of propCells(e!, p)) ctx.fillRect(cx * T, cy * T, T, T);
    }
    // Terrain that blocks, hatched the same colour but fainter.
    if (grid) {
      ctx.fillStyle = 'rgba(224, 72, 72, 0.16)';
      for (let y = visible.y0; y < visible.y1; y += 1) {
        for (let x = visible.x0; x < visible.x1; x += 1) {
          if (!grid.cells[y][x].walk) ctx.fillRect(x * T, y * T, T, T);
        }
      }
    }
  }

  if (ov.grid) {
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1 / cam.zoom;
    ctx.beginPath();
    for (let x = visible.x0; x <= visible.x1; x += 1) {
      ctx.moveTo(x * T, visible.y0 * T);
      ctx.lineTo(x * T, visible.y1 * T);
    }
    for (let y = visible.y0; y <= visible.y1; y += 1) {
      ctx.moveTo(visible.x0 * T, y * T);
      ctx.lineTo(visible.x1 * T, y * T);
    }
    ctx.stroke();
  }

  // The map's own edge, always, so you can see where the world stops even when
  // the grid is off and the terrain runs to the border.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2 / cam.zoom;
  ctx.strokeRect(0, 0, world.width * T, world.height * T);

  if (ov.brush) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (const [x, y] of ov.brush) ctx.fillRect(x * T, y * T, T, T);
  }

  if (ov.ghost) {
    const pe = atlas.props.get(ov.ghost.key);
    if (pe) {
      drawProp(ctx, pe, ov.ghost, T, 0.55);
      // The cells it would block, before you commit to it. Placing a thing and
      // then discovering it walled off a doorway is the editor's oldest trap.
      ctx.strokeStyle = FOOTPRINT;
      ctx.lineWidth = 1.5 / cam.zoom;
      for (const [cx, cy] of propCells(pe, ov.ghost)) {
        ctx.strokeRect(cx * T + 1, cy * T + 1, T - 2, T - 2);
      }
    }
    else {
      const ae = atlas.actors.get(ov.ghost.key);
      if (ae) drawNpc(ctx, ae, ov.ghost, T, 0.55);
    }
  }

  for (const sel of ov.selected) {
    const thing = sel.k === 'p' ? world.props[sel.i] : (world.npcs ?? [])[sel.i];
    if (!thing) continue;
    const b = sel.k === 'p'
      ? (() => {
        const e = atlas.props.get((thing as { key: string }).key);
        return e ? propBox(e, thing, T) : null;
      })()
      : (() => {
        const e = atlas.actors.get((thing as { sprite: string }).sprite);
        return e ? npcBox(e, thing, T) : null;
      })();
    if (!b) continue;
    ctx.strokeStyle = SELECT;
    ctx.lineWidth = 2 / cam.zoom;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    // the cell it belongs to, which is not always under the picture
    ctx.strokeStyle = 'rgba(88,200,255,0.55)';
    ctx.strokeRect(thing.x * T, thing.y * T, T, T);

    /*
     * For the selected prop, always: the cells it blocks and the point it hangs
     * off. The Collision checkbox shows every footprint at once, which is how
     * you read a map; this shows one, which is how you place a thing. Showing
     * them only on the selection is what keeps the picture legible.
     */
    if (sel.k === 'p') {
      const e = atlas.props.get((thing as { key: string }).key);
      if (e) {
        ctx.strokeStyle = FOOTPRINT;
        ctx.lineWidth = 1.5 / cam.zoom;
        for (const [cx, cy] of propCells(e, thing)) {
          ctx.strokeRect(cx * T + 1, cy * T + 1, T - 2, T - 2);
        }
        const [ax, ay] = propAnchor(thing, T);
        const r = Math.max(3, T * 0.12);
        ctx.strokeStyle = ORIGIN;
        ctx.lineWidth = 2 / cam.zoom;
        ctx.beginPath();
        ctx.moveTo(ax - r, ay);
        ctx.lineTo(ax + r, ay);
        ctx.moveTo(ax, ay - r);
        ctx.lineTo(ax, ay + r);
        ctx.stroke();
      }
    }
  }

  /* ── the spawn ── */
  const sx = world.spawn.x * T;
  const sy = world.spawn.y * T;
  ctx.strokeStyle = '#8CE99A';
  ctx.lineWidth = 2 / cam.zoom;
  ctx.strokeRect(sx + 2, sy + 2, T - 4, T - 4);
  ctx.beginPath();
  ctx.moveTo(sx + T * 0.3, sy + T * 0.5);
  ctx.lineTo(sx + T * 0.7, sy + T * 0.5);
  ctx.moveTo(sx + T * 0.5, sy + T * 0.3);
  ctx.lineTo(sx + T * 0.5, sy + T * 0.7);
  ctx.stroke();

  ctx.restore();
}

function drawNpc(
  ctx: CanvasRenderingContext2D,
  e: ActorEntry,
  p: { x: number; y: number; facing?: string },
  T: number,
  alpha: number,
) {
  const b = npcBox(e, p, T);
  const row = Math.max(0, FACINGS.indexOf((p.facing ?? 'down') as typeof FACINGS[number]));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    e.image,
    (row * 6) % 6 * e.frameWidth, row * e.frameHeight, e.frameWidth, e.frameHeight,
    b.x, b.y, b.w, b.h,
  );
  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  e: PropEntry,
  p: {
    x: number; y: number; ox?: number; oy?: number;
    frame?: number; flip?: boolean; scale?: number;
  },
  T: number,
  alpha: number,
) {
  const b = propBox(e, p, T);
  const frame = p.frame ?? 0;
  const sx = frame * e.frameWidth;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (p.flip) {
    ctx.translate(b.x + b.w, b.y);
    ctx.scale(-1, 1);
    ctx.drawImage(e.image, sx, 0, e.frameWidth, e.frameHeight, 0, 0, b.w, b.h);
  } else {
    ctx.drawImage(e.image, sx, 0, e.frameWidth, e.frameHeight, b.x, b.y, b.w, b.h);
  }
  ctx.restore();
}

/**
 * Which prop is under a world point, topmost first.
 *
 * Tests the drawn rectangle rather than the cell, because that is what the eye
 * is aiming at: you click the roof of a house, not the cell its door is on.
 * Reverse draw order so the thing in front is the thing you get.
 */
export function pickAt(world: World, atlas: Atlas, wx: number, wy: number): Sel | null {
  const T = world.tileSize;
  const hits: Array<{ sort: number; sel: Sel; b: ReturnType<typeof propBox> }> = [];
  world.props.forEach((p, i) => {
    const e = atlas.props.get(p.key);
    if (e) hits.push({ sort: sortOf(p, e), sel: { k: 'p', i }, b: propBox(e, p, T) });
  });
  (world.npcs ?? []).forEach((n, i) => {
    const e = atlas.actors.get(n.sprite);
    if (e) hits.push({ sort: n.y + 0.5, sel: { k: 'n', i }, b: npcBox(e, n, T) });
  });
  hits.sort((a, b) => a.sort - b.sort);
  for (let k = hits.length - 1; k >= 0; k -= 1) {
    const { b, sel } = hits[k];
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) return sel;
  }
  return null;
}
