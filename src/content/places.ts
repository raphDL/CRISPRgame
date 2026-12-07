/*
 * The places that exist, by id.
 *
 * A place is a World (see world.ts): its grid, its materials, its props, its
 * cell size, which sheets it draws from and where the player starts. It is
 * data. `WorldScene.loadComposed` takes one and knows nothing else about it,
 * which is why the editor can hand it one it has never seen.
 *
 * Adding a place is a file in src/content/ and one line in PLACES. It is not an
 * engine change. That is the rule in AGENTS.md §6 and this is what keeping it
 * looks like.
 */

import { HARBOUR } from './harbour.ts';
import { HARBOUR as HARBOUR_TILE_INDEX } from './harbour-index.ts';
import { QUAY } from './quay-scene.ts';
import { asWorld, validateWorld, type World } from './world.ts';

export type { World, WorldProp, Placement } from './world.ts';

/**
 * The 32 px prototype, whose art direction was rejected on 7 December 2026. It
 * is kept because a benchmark you have thrown away cannot be compared against.
 */
export const HARBOUR_PLACE: World = asWorld({
  ...HARBOUR,
  terrain: [...HARBOUR.terrain],
  props: [...HARBOUR.props],
  materials: HARBOUR.materials,
  spawn: { ...HARBOUR.spawn },
  tileIndex: HARBOUR_TILE_INDEX as unknown as Record<string, number>,
});

/** The quay, built on the instructor's artwork at 64 px. */
export const QUAY_PLACE: World = asWorld(QUAY);

/** Every place that ships, by id. `?place=<id>` opens one. */
export const PLACES: Record<string, World> = {
  harbour: HARBOUR_PLACE,
  quay: QUAY_PLACE,
};

/* ───────────────────────── the editor's hand-off ───────────────────────── */

/**
 * Where the editor leaves a world for the game to play-test.
 *
 * LocalStorage rather than a query parameter or a file: a world is tens of
 * kilobytes of JSON, which does not fit in a URL, and the project has no
 * backend to post it to. The editor writes here, opens `?place=draft`, and the
 * game reads it once on load. Nothing is transmitted anywhere — see
 * AGENTS.md §2.
 */
export const PLAYTEST_KEY = 'saltwater.playtest';

/** The id that means "whatever the editor last asked to be played". */
export const PLAYTEST_ID = 'draft';

/**
 * Read the editor's hand-off, if there is one and it is sound.
 *
 * A bad draft returns null rather than throwing, and the game falls back to the
 * village. The editor is a local tool and its output is trusted no further than
 * any other file on disk: it is validated on the way in, because a half-written
 * world would otherwise crash the scene with something unhelpful about
 * undefined rows.
 */
export function playtestWorld(): World | null {
  try {
    const raw = localStorage.getItem(PLAYTEST_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    const errors = validateWorld(data);
    if (errors.length) {
      console.warn('playtest world rejected:', errors);
      return null;
    }
    return data as World;
  } catch (e) {
    console.warn('playtest world could not be read:', e);
    return null;
  }
}

/** The world behind `?place=<id>`, including the editor's draft. */
export function placeById(id: string): World | null {
  if (id === PLAYTEST_ID) return playtestWorld();
  return PLACES[id] ?? null;
}
