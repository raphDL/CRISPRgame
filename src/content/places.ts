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
import { DEMO_PLACES } from './demo.ts';
import { asWorld, validateWorld, type World } from './world.ts';
import { validateProject, startWorld, type Project } from './project.ts';

export type { World, WorldProp, Placement } from './world.ts';
export type { Project } from './project.ts';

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

/**
 * Every place that ships, by id. `?place=<id>` opens one.
 *
 * The three demonstration maps are in here as ordinary places, which is what
 * makes the portal and the door between them work when the editor is not
 * involved: `placeById` is how a connection is resolved, and it looks here.
 */
export const PLACES: Record<string, World> = {
  harbour: HARBOUR_PLACE,
  quay: QUAY_PLACE,
  ...DEMO_PLACES,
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

/**
 * Where the editor leaves a whole PROJECT — several worlds with doors between
 * them — so that play-testing a connection can actually follow it.
 *
 * Separate from PLAYTEST_KEY rather than replacing it: a single world is still
 * a complete thing to test, the old key is what `tests/editor.py` and anyone
 * with a stale tab already use, and reading both costs one line.
 */
export const PROJECT_KEY = 'saltwater.project';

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

/**
 * Read the editor's staged project, if there is one and it is sound.
 *
 * Same contract as `playtestWorld`: bad input returns null and the game carries
 * on, because a half-built project must not be able to break the page. It is
 * read fresh each time rather than cached, so a reload in the game tab picks up
 * what the editor last staged without any channel between them.
 */
export function playtestProject(): Project | null {
  try {
    const raw = localStorage.getItem(PROJECT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    const errors = validateProject(data);
    if (errors.length) {
      console.warn('staged project rejected:', errors);
      return null;
    }
    return data as Project;
  } catch (e) {
    console.warn('staged project could not be read:', e);
    return null;
  }
}

/**
 * The world behind `?place=<id>`, including the editor's drafts.
 *
 * Order matters. A staged PROJECT is consulted before the places that ship, so
 * that a project containing a world called "quay" tests its own quay and not
 * the one in the repository — otherwise a door would lead somewhere the author
 * cannot see or edit, which is the most confusing failure this whole feature
 * could have. The shipped places are the fallback, so a project that does not
 * mention `harbour` can still link to it.
 */
export function placeById(id: string): World | null {
  if (id === PLAYTEST_ID) {
    const project = playtestProject();
    if (project) return startWorld(project);
    return playtestWorld();
  }
  const project = playtestProject();
  if (project) {
    const w = project.worlds.find((x) => x.id === id);
    if (w) return w;
  }
  return PLACES[id] ?? null;
}
