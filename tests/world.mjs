/*
 * The world format, tested without a browser.
 *
 *   npm run test:world
 *
 * These are the rules the editor and the game both depend on being true. The
 * browser suites exercise the tool; this one pins the data, because the data is
 * what survives when the tool is rewritten.
 *
 * Node imports the TypeScript directly, stripping the types — which works
 * because tsconfig sets `erasableSyntaxOnly`, so src/content/ contains nothing
 * that has to be compiled rather than deleted.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  WORLD_FORMAT, asWorld, cloneWorld, emptyWorld, resizeWorld,
  validateWorld, worldFromJson, worldToJson,
} from '../src/content/world.ts';
import { PLACES, QUAY_PLACE, HARBOUR_PLACE } from '../src/content/places.ts';
import { ALL_ASSETS, isUsable } from '../src/content/assets.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let ok = 0;
let fail = 0;
const check = (label, cond, extra) => {
  if (cond) { ok += 1; console.log(`pass  ${label}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra === undefined ? '' : ` -> ${extra}`}`); }
};

/* ── the places that ship are valid worlds ── */

for (const [id, w] of Object.entries(PLACES)) {
  check(`"${id}" is a valid world`, validateWorld(w).length === 0, validateWorld(w));
  check(`"${id}" declares the size its terrain actually is`,
    w.terrain.length === w.height && w.terrain.every((r) => r.length === w.width));
  check(`"${id}" only places assets the manifest knows about`,
    w.props.every((p) => ALL_ASSETS.some((a) => a.key === p.key)),
    w.props.filter((p) => !ALL_ASSETS.some((a) => a.key === p.key)).map((p) => p.key));
  check(`"${id}" only places assets that are actually usable`,
    w.props.every((p) => ALL_ASSETS.some((a) => a.key === p.key && isUsable(a))));
  check(`"${id}" spawns somewhere inside itself`,
    w.spawn.x >= 0 && w.spawn.y >= 0 && w.spawn.x < w.width && w.spawn.y < w.height);
}

check('the quay is still 20 x 11 at 64 px',
  QUAY_PLACE.width === 20 && QUAY_PLACE.height === 11 && QUAY_PLACE.tileSize === 64);
check('the rejected prototype is still 24 x 18 at 32 px',
  HARBOUR_PLACE.width === 24 && HARBOUR_PLACE.height === 18 && HARBOUR_PLACE.tileSize === 32);

/* ── the format is plain JSON ── */

const trip = worldFromJson(worldToJson(QUAY_PLACE));
check('a world survives a JSON round trip', 'world' in trip);
check('and comes back identical',
  JSON.stringify(trip.world) === JSON.stringify(QUAY_PLACE));
check('cloneWorld is a deep copy, not a shared reference',
  (() => {
    const c = cloneWorld(QUAY_PLACE);
    c.props[0].x = 999;
    c.terrain[0] = 'x'.repeat(QUAY_PLACE.width);
    return QUAY_PLACE.props[0].x !== 999 && QUAY_PLACE.terrain[0] !== c.terrain[0];
  })());

/* ── validation catches the things that would crash the scene ── */

const base = () => cloneWorld(QUAY_PLACE);
const broken = (fn) => { const w = base(); fn(w); return validateWorld(w); };

check('a short terrain row is caught',
  broken((w) => { w.terrain[2] = w.terrain[2].slice(0, -1); }).length > 0);
check('a height that disagrees with the rows is caught',
  broken((w) => { w.height += 1; }).length > 0);
check('a legend character with no material is caught',
  broken((w) => { w.terrain[0] = 'Z'.repeat(w.width); }).length > 0);
check('a prop off the edge of the map is caught',
  broken((w) => { w.props[0].x = w.width + 5; }).length > 0);
check('a prop on half a cell is caught',
  broken((w) => { w.props[0].x = 3.5; }).length > 0);
check('a spawn outside the map is caught',
  broken((w) => { w.spawn = { x: -1, y: 0 }; }).length > 0);
check('a wrong format version is caught',
  broken((w) => { w.format = WORLD_FORMAT + 1; }).length > 0);
check('a sub-cell nudge is NOT an error — that is the point of it',
  broken((w) => { w.props[0].ox = -0.25; w.props[0].oy = 0.5; }).length === 0);
check('validation reports every problem, not just the first',
  broken((w) => { w.id = ''; w.spawn = { x: -1, y: -1 }; }).length >= 2);
check('garbage is refused rather than throwing',
  'errors' in worldFromJson('not json at all'));

/* ── new and resized maps ── */

const fresh = emptyWorld({
  id: 'test', name: 'Test', tileset: QUAY_PLACE.tileset, actor: QUAY_PLACE.actor,
  materials: QUAY_PLACE.materials, fill: 'g', tileIndex: QUAY_PLACE.tileIndex,
});
check('a new map defaults to 24 x 24', fresh.width === 24 && fresh.height === 24);
check('a new map is square', fresh.width === fresh.height);
check('a new map is valid', validateWorld(fresh).length === 0);
check('a new map keeps its logical size independent of its cell pixels',
  (() => {
    const big = emptyWorld({ ...fresh, size: 24, tileSize: 16, fill: 'g', materials: fresh.materials });
    return big.width === fresh.width && big.tileSize !== fresh.tileSize;
  })());

const grown = resizeWorld(fresh, 30, 30, 'g');
check('growing a map keeps it valid', validateWorld(grown).length === 0);
check('growing a map fills the new ground', grown.terrain[29] === 'g'.repeat(30));

const shrunk = resizeWorld(QUAY_PLACE, 6, 6, 'g');
check('shrinking a map keeps it valid', validateWorld(shrunk).length === 0);
check('shrinking drops the objects that fell outside rather than piling them on the edge',
  shrunk.props.every((p) => p.x < 6 && p.y < 6));
check('and pulls the spawn back inside', shrunk.spawn.x < 6 && shrunk.spawn.y < 6);

/* ── people ──
 *
 * What is asserted here is the shape of a person and the fact that the format
 * has nowhere to put a line of dialogue. The second one is the point: if a
 * future change adds a `lines` or `says` field to WorldNpc, the last check
 * below fails and somebody has to read AGENTS.md §4 before carrying on.
 */

const peopled = () => {
  const w = base();
  w.npcs = [{ sprite: 'quay', x: 4, y: 5, facing: 'left' }];
  return w;
};
const brokenPerson = (fn) => { const w = peopled(); fn(w); return validateWorld(w); };

check('a world with people in it is valid', validateWorld(peopled()).length === 0);
check('a person with no sprite is caught',
  brokenPerson((w) => { w.npcs[0].sprite = ''; }).length > 0);
check('a person on half a cell is caught — people walk the grid',
  brokenPerson((w) => { w.npcs[0].x = 4.5; }).length > 0);
check('a person off the edge of the map is caught',
  brokenPerson((w) => { w.npcs[0].y = w.height + 2; }).length > 0);
check('a facing that is not a direction is caught',
  brokenPerson((w) => { w.npcs[0].facing = 'sideways'; }).length > 0);
check('npcs that are not an array at all are caught',
  brokenPerson((w) => { w.npcs = 'bruun'; }).length > 0);
check('people survive a JSON round trip',
  (() => {
    const t = worldFromJson(worldToJson(peopled()));
    return 'world' in t && JSON.stringify(t.world.npcs) === JSON.stringify(peopled().npcs);
  })());
check('shrinking a map drops the people who fell outside',
  (() => {
    const w = peopled();
    w.npcs.push({ sprite: 'quay', x: 18, y: 9 });
    return resizeWorld(w, 6, 6, 'g').npcs.length === 1;
  })());
check('a person can name an existing villager and borrow their approved lines',
  (() => {
    const w = peopled();
    w.npcs[0].npc = 'bruun';
    return validateWorld(w).length === 0;
  })());
check('the format has NOWHERE to write a line of dialogue — AGENTS.md §4',
  (() => {
    const src = readFileSync(join(root, 'src/content/world.ts'), 'utf8');
    const iface = src.slice(src.indexOf('interface WorldNpc'));
    const body = iface.slice(0, iface.indexOf('\n}'));
    return !/\b(lines|says|dialogue|text|speech)\s*\??:/.test(body);
  })());

check('asWorld derives the size when a hand-written file does not give one',
  (() => {
    const w = asWorld({
      id: 'x', name: 'x', tileset: 't', actor: 'a', tileSize: 32,
      terrain: ['ggg', 'ggg'], materials: { g: { tile: 'g', priority: 0, walk: true } },
      props: [], spawn: { x: 0, y: 0 },
    });
    return w.width === 3 && w.height === 2 && w.format === WORLD_FORMAT;
  })());

/* ── the editor must not reach students ── */

const config = readFileSync(join(root, 'vite.config.ts'), 'utf8');
check('the build names its HTML inputs explicitly',
  /rollupOptions/.test(config) && /input:/.test(config),
  'without this, Vite publishes every .html at the root, editor included');

const { default: viteConfig } = await import('../vite.config.ts');
const resolved = typeof viteConfig === 'function' ? viteConfig({ mode: 'production' }) : viteConfig;
const input = resolved?.build?.rollupOptions?.input ?? {};
const entries = Object.values(input).map(String);
check('the student build emits index.html', entries.some((f) => f.endsWith('index.html')));
check('and does NOT emit the editor',
  !entries.some((f) => f.endsWith('editor.html')),
  entries);

console.log(`\n${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
