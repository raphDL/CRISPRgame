/*
 * The asset manifest's rules, tested directly.
 *
 *   npm run test:manifest
 *
 * These are the rules that decide whether artwork reaches a student's browser, so
 * they are worth asserting rather than trusting. The browser suite cannot check
 * them: it can only see what did load, and the whole point of the gate is what
 * does NOT.
 *
 * Node imports the TypeScript directly, stripping the types — which works because
 * tsconfig sets `erasableSyntaxOnly`, so src/content/ contains nothing that has to
 * be compiled rather than deleted.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_ASSETS, PACKS, isUsable, packOf, assetFiles } from '../src/content/assets.ts';
import { REQUIRED } from '../src/content/quay.ts';
import {
  actorFrames, walkFrameRate, WALK_MS, STRIDE_STEPS,
} from '../src/game/systems/motion.ts';
import { decodePng } from '../tools/png.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let ok = 0;
let fail = 0;
const check = (label, cond, extra) => {
  if (cond) { ok += 1; console.log(`pass  ${label}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra === undefined ? '' : ` -> ${extra}`}`); }
};

/* ── the licence gate ── */

check('third-party art with no pack is not usable',
  isUsable({ source: 'third-party', pack: undefined }) === false);

check('third-party art naming a pack that does not exist is not usable',
  isUsable({ source: 'third-party', pack: 'no-such-pack' }) === false);

check('generated art is always usable',
  isUsable({ source: 'generated' }) === true);

check('authored art is always usable',
  isUsable({ source: 'authored' }) === true);

/* An unapproved pack must gate its assets. Build the case rather than waiting for
 * one to exist, because the rule has to hold on the day the first pack arrives. */
PACKS.push({
  id: '__test', title: 't', author: 't', licence: 'x',
  licenceFile: 'x', tileSize: 32, approved: false,
});
check('an unapproved pack gates its assets',
  isUsable({ source: 'third-party', pack: '__test' }) === false);
PACKS[PACKS.length - 1].approved = true;
check('and approving it lets them through',
  isUsable({ source: 'third-party', pack: '__test' }) === true);
check('packOf finds a declared pack', packOf('__test')?.id === '__test');
check('packOf returns null for an undeclared one', packOf('nope') === null);
PACKS.pop();

/* ── the manifest's own consistency ── */

check('every asset key is unique',
  new Set(ALL_ASSETS.map((a) => a.key)).size === ALL_ASSETS.length);

check('no asset path starts with a slash',
  ALL_ASSETS.every((a) => !a.file.startsWith('/')),
  ALL_ASSETS.filter((a) => a.file.startsWith('/')).map((a) => a.key));

check('every third-party asset names a pack',
  ALL_ASSETS.filter((a) => a.source === 'third-party').every((a) => !!a.pack));

check('every declared pack records a licence file',
  PACKS.every((p) => !!p.licence && !!p.licenceFile));

check('shared sheets are fetched once',
  assetFiles().length === new Set(assetFiles()).size);

check('props are anchored at the foot unless they are ground',
  ALL_ASSETS.filter((a) => a.kind === 'prop' && !a.ground)
    .every((a) => a.origin.y === 1));

/* ── the supplied packs ──
 *
 * Three packs, 165 of whose entries are generated from the files on disk. The
 * failure these guard against is a slicing tool being re-run with a changed
 * name table while the manifest keeps the old names: `assets:check` would catch
 * a missing FILE, but not a pack whose licence went away or an actor sheet that
 * came out the wrong shape.
 */

check('every pack\'s licence file is actually in the repository',
  PACKS.every((p) => existsSync(join(root, p.licenceFile))),
  PACKS.filter((p) => !existsSync(join(root, p.licenceFile))).map((p) => p.id));

check('and names the sheet it was cut from',
  PACKS.every((p) => /docs\/references\//.test(readFileSync(join(root, p.licenceFile), 'utf8'))));

check('every PNG in a pack directory is declared in the manifest',
  (() => {
    const declared = new Set(ALL_ASSETS.map((a) => a.file));
    const missing = [];
    for (const p of PACKS) {
      const dir = join(root, 'public/assets/third-party', p.id);
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
        const rel = `assets/third-party/${p.id}/${f}`;
        if (!declared.has(rel)) missing.push(rel);
      }
    }
    return missing.length === 0 || missing;
  })() === true);

const actors = ALL_ASSETS.filter((a) => a.kind === 'sheet' && a.key.startsWith('actor-'));
const cast = actors.filter((a) => a.key === 'actor-quay' || a.key.startsWith('actor-folk-'));
check('all ten supplied characters are in the manifest', cast.length === 10, cast.length);
/*
 * Three layouts, and no fourth without a decision. Six columns is the original
 * contract (four walk frames, two breathing idle poses); seven is the cast
 * redrawn on 7 December 2026 (one standing pose, a six-frame cycle); five is
 * the same shape with a four-frame cycle, for the Imperial Russia sheets of
 * 11 December 2026. Anything else would fall into actorFrames' all-walk
 * fallback, which is visible but wrong — see src/game/systems/motion.ts.
 */
const LAYOUTS = [5, 6, 7];
check('every actor sheet is a 4-row sheet of 5, 6 or 7 columns',
  actors.every((a) => LAYOUTS.includes(a.columns)),
  actors.filter((a) => !LAYOUTS.includes(a.columns)).map((a) => a.key));

/*
 * What `columns` claims has to be what the PNG is. BootScene slices the sheet
 * by that number and indexes rows at `row * columns`, so a manifest that is one
 * column out does not fail to load: it silently animates the wrong poses, and a
 * character walks sideways while facing you.
 */
check('and the file is exactly that many columns by four rows',
  (() => {
    const wrong = [];
    for (const a of actors) {
      const png = decodePng(readFileSync(join(root, 'public', a.file)));
      if (png.width !== a.columns * a.frame.width || png.height !== 4 * a.frame.height) {
        wrong.push(`${a.key} is ${png.width}x${png.height}, `
          + `not ${a.columns * a.frame.width}x${4 * a.frame.height}`);
      }
    }
    return wrong.length === 0 || wrong;
  })() === true);

check('every column of every actor sheet is used, once, as walk or as idle',
  actors.every((a) => {
    const { walk, idle } = actorFrames(a.columns);
    const used = [...walk, ...idle].sort((x, y) => x - y);
    return used.length === a.columns
      && used.every((c, i) => c === i);
  }),
  actors.map((a) => `${a.key}:${a.columns}`));

check('the seven-column cast stands on column 0 and walks on the other six',
  (() => {
    const f = actorFrames(7);
    return f.idle.length === 1 && f.idle[0] === 0 && f.walk.length === 6 && f.breathe;
  })());

check('the five-column cast stands on column 0 and walks on the other four',
  (() => {
    const f = actorFrames(5);
    return f.idle.join() === '0' && f.walk.join() === '1,2,3,4' && f.breathe;
  })());

check('the six-column cast walks on 0-3 and breathes on its two drawn poses',
  (() => {
    const f = actorFrames(6);
    return f.walk.join() === '0,1,2,3' && f.idle.join() === '4,5' && !f.breathe;
  })());

// The one number that must be derived rather than chosen: a walk cycle lasts
// exactly as long as the steps it covers, or the feet slide along the ground.
check('a walk cycle takes exactly one stride, whatever its frame count',
  [4, 6, 8].every((n) => Math.abs(n / walkFrameRate(n) - (STRIDE_STEPS * WALK_MS) / 1000) < 1e-9),
  [4, 6, 8].map((n) => walkFrameRate(n).toFixed(2)));
// The village's own actors are 16 px and the harbour prototype's are 32: three
// scales is fine, nine people on ONE sheet coming out at two sizes is a bad cut.
check('the supplied cast is all one size, so they can stand next to each other',
  new Set(cast.map((a) => `${a.frame.width}x${a.frame.height}`)).size === 1,
  [...new Set(cast.map((a) => `${a.frame.width}x${a.frame.height}`))]);

/* ── the scene the artwork is for ── */

check('the quay has a shopping list', REQUIRED.length >= 15);
check('and every entry says what it is for',
  REQUIRED.every((r) => r.what && r.tiles && r.key.startsWith('quay-')));

console.log(`\n${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
