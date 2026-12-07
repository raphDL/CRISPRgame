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
import { propBox, type Atlas, type PropEntry } from './atlas';

export interface Camera {
  /** World pixel at the top-left of the viewport. */
  x: number;
  y: number;
  zoom: number;
}

export interface Overlays {
  grid: boolean;
  collision: boolean;
  /** Index into world.props, or -1. */
  selected: number[];
  /** A prop being dragged or about to be placed, drawn as a ghost. */
  ghost?: { key: string; x: number; y: number; ox?: number; oy?: number; frame?: number };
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

export function draw(
  ctx: CanvasRenderingContext2D,
  world: World,
  atlas: Atlas,
  cam: Camera,
  ov: Overlays,
  grid: TerrainGrid | null,
) {
  const T = world.tileSize;
  const { width: vw, height: vh } = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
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

  /* ── props, in the game's depth order ── */
  const order = world.props
    .map((p, i) => ({ p, i, e: atlas.props.get(p.key) }))
    .filter((o) => o.e)
    .sort((a, b) => {
      const ag = a.e!.asset.ground ? 0 : 1;
      const bg = b.e!.asset.ground ? 0 : 1;
      if (ag !== bg) return ag - bg;
      return (a.p.y + a.e!.asset.depth) - (b.p.y + b.e!.asset.depth);
    });

  for (const { p, e } of order) {
    drawProp(ctx, e!, p, T, 1);
  }

  /* ── overlays ── */
  if (ov.collision) {
    ctx.fillStyle = COLLISION_FILL;
    for (const { p, e } of order) {
      for (const [dx, dy] of e!.asset.collision) {
        ctx.fillRect((p.x + dx) * T, (p.y + dy) * T, T, T);
      }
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
    const e = atlas.props.get(ov.ghost.key);
    if (e) drawProp(ctx, e, ov.ghost, T, 0.55);
  }

  for (const i of ov.selected) {
    const p = world.props[i];
    const e = p && atlas.props.get(p.key);
    if (!e) continue;
    const b = propBox(e, p, T);
    ctx.strokeStyle = SELECT;
    ctx.lineWidth = 2 / cam.zoom;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    // the cell it belongs to, which is not always under the picture
    ctx.strokeStyle = 'rgba(88,200,255,0.55)';
    ctx.strokeRect(p.x * T, p.y * T, T, T);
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

function drawProp(
  ctx: CanvasRenderingContext2D,
  e: PropEntry,
  p: { x: number; y: number; ox?: number; oy?: number; frame?: number; flip?: boolean },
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
export function pickProp(world: World, atlas: Atlas, wx: number, wy: number): number {
  const T = world.tileSize;
  const order = world.props
    .map((p, i) => ({ p, i, e: atlas.props.get(p.key) }))
    .filter((o) => o.e)
    .sort((a, b) => (a.p.y + a.e!.asset.depth) - (b.p.y + b.e!.asset.depth));
  for (let k = order.length - 1; k >= 0; k -= 1) {
    const { p, i, e } = order[k];
    const b = propBox(e!, p, T);
    if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) return i;
  }
  return -1;
}
