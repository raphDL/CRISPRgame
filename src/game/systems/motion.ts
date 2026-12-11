/*
 * How a person moves, in one place.
 *
 * Two files need these numbers and they have to agree: BootScene builds the
 * walk animations, WorldScene moves the feet. When the animation runs at a
 * rate the steps do not share, the legs cycle at one speed while the body
 * travels at another and the character SKATES — the single thing that makes a
 * top-down game look cheap, and the reason this module exists rather than a
 * constant in each file.
 *
 * Nothing here knows how big a tile is. A step is a step whether the cell is
 * 16 px or 64; the cadence is in time, not in pixels, which is why the same
 * numbers work for the village and the quay.
 */

/** One step, one cell. */
export const WALK_MS = 170;

/**
 * How many steps one full walk cycle covers.
 *
 * Two: a stride is a left foot and a right foot, and an artist's six-frame
 * cycle draws both. Getting this wrong by a factor of two is exactly what
 * skating looks like, in one direction or the other.
 */
export const STRIDE_STEPS = 2;

/**
 * How long turning on the spot takes before the first step.
 *
 * Nobody pivots and accelerates in the same instant. Short enough that it
 * never feels like lag — a tenth of a second — and long enough that pressing
 * "up" while walking left turns the shoulders before the body goes.
 */
export const TURN_MS = 90;

/** How long one breath takes, standing still. See `bob`. */
export const BREATH_MS = 1500;

export interface ActorFrames {
  /** Column indices of the walk cycle, in order. */
  walk: number[];
  /** Column indices of standing still. */
  idle: number[];
  /**
   * Whether standing still needs a breath from the engine.
   *
   * The older sheets draw TWO standing poses, a pixel apart, and the idle
   * animation plays them slowly. The newer ones draw one. A character who is
   * one frame is a statue, and a village of statues reads as a diorama, so a
   * one-pose idle gets its breath from `bob` instead — the same one-pixel rise
   * and fall, done in code because drawing a second pose is not this agent's
   * job (AGENTS.md §2).
   */
  breathe: boolean;
}

/**
 * Which columns of an actor sheet are the walk and which are standing.
 *
 * Read from the sheet's own width, in columns, so a sheet is self-describing
 * and adding one is a manifest entry rather than an engine change:
 *
 *   7+ columns   0 is standing, the rest are the walk cycle. The supplied
 *                village cast, redrawn on 7 December 2026 with a real cycle.
 *   6 columns    0-3 walk, 4-5 the breathing idle pair. The original contract:
 *                the first supplied cast (three poses, ping-ponged) and the
 *                generated 16 px village sheets.
 *   5 columns    the 7+ rule with a four-pose cycle: 0 standing, 1-4 walk.
 *                The Imperial Russia family and villagers (11 December 2026),
 *                whose sheets draw four poses a facing and no standing pose;
 *                tools/slice-imperial.mjs copies one into column 0.
 *
 * Anything narrower is treated as all-walk, which is wrong but visible, rather
 * than throwing in a scene that is already loading.
 */
export function actorFrames(columns: number): ActorFrames {
  if (columns >= 7 || columns === 5) {
    return {
      walk: Array.from({ length: columns - 1 }, (_, i) => i + 1),
      idle: [0],
      breathe: true,
    };
  }
  if (columns === 6) return { walk: [0, 1, 2, 3], idle: [4, 5], breathe: false };
  const all = Array.from({ length: Math.max(1, columns) }, (_, i) => i);
  return { walk: all, idle: [all[0]], breathe: all.length < 2 };
}

/**
 * Frames per second for a walk cycle of `count` frames.
 *
 * Derived, never chosen: one cycle must take exactly as long as a stride
 * takes, or the feet slide. A six-frame cycle over two 170 ms steps is 17.6
 * frames a second; the old four-frame one is 11.8, which is half again faster
 * than the 8 it used to run at — it was skating and nobody had noticed.
 */
export function walkFrameRate(count: number): number {
  return count / ((STRIDE_STEPS * WALK_MS) / 1000);
}

/**
 * The one-pixel rise and fall of standing still.
 *
 * A square wave rather than a sine: the artwork is pixel art, the old idle was
 * two drawn poses a pixel apart, and a smooth interpolation between whole
 * pixels is a shimmer. `phase` is per-character so that six villagers in a
 * square do not breathe in unison, which reads as machinery.
 */
export function bob(time: number, phase: number): number {
  return ((time / BREATH_MS + phase) % 1) < 0.5 ? 0 : 1;
}
