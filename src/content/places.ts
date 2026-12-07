/*
 * Composed places: scenes drawn by hand out of materials and whole pictures,
 * rather than out of the village's character-art maps.
 *
 * There are two of them now — the rejected 32 px prototype and the quay built on
 * the instructor's artwork — and the only reason this file exists is that the
 * second one must not mean a second copy of the loader. A place is data: its
 * grid, its materials, its props, its tile size, which sheets it draws from and
 * where the player starts. `WorldScene.loadComposed` takes one of these and
 * knows nothing else about it.
 *
 * Adding a third place is a file in src/content/ and one line in PLACES. It is
 * not an engine change. That is the rule in AGENTS.md §6 and this is what it
 * looks like when it is kept.
 */

import type { Material } from '../game/systems/terrain';
import { HARBOUR } from './harbour';
import { HARBOUR as HARBOUR_TILE_INDEX } from './harbour-index';
import { QUAY } from './quay-scene';

/** Which prop stands where. `x`, `y` is the tile its ORIGIN sits on. */
export interface Placement {
  key: string;
  x: number;
  y: number;
  /** Which frame, for props that are a strip of variants. */
  frame?: number;
  /** Flip horizontally. Cheap variety, and the only mirroring in a scene. */
  flip?: boolean;
}

export interface ComposedPlace {
  id: string;
  /** Shown in the interface. */
  name: string;
  /** The sheet the terrain is drawn from. */
  tileset: string;
  /** The player's sheet here. Four rows of six; see BootScene. */
  actor: string;
  tileSize: number;
  terrain: readonly string[];
  materials: Record<string, Material>;
  props: readonly Placement[];
  spawn: { x: number; y: number };
  /**
   * Tile names to frame numbers, for materials that name their tiles. A place
   * whose materials give numeric `frames` instead — which is what artwork from
   * outside this project does, since it has no names in our tileset — does not
   * need one.
   */
  tileIndex?: Record<string, number>;
}

export const HARBOUR_PLACE: ComposedPlace = {
  ...HARBOUR,
  materials: HARBOUR.materials,
  tileIndex: HARBOUR_TILE_INDEX as unknown as Record<string, number>,
};

export const QUAY_PLACE: ComposedPlace = QUAY;

/** Every composed place, by id. `?place=<id>` opens one. */
export const PLACES: Record<string, ComposedPlace> = {
  harbour: HARBOUR_PLACE,
  quay: QUAY_PLACE,
};
