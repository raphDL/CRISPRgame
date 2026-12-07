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

import { ALL_ASSETS, PACKS, isUsable, packOf, assetFiles } from '../src/content/assets.ts';
import { REQUIRED } from '../src/content/quay.ts';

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

/* ── the scene the artwork is for ── */

check('the quay has a shopping list', REQUIRED.length >= 15);
check('and every entry says what it is for',
  REQUIRED.every((r) => r.what && r.tiles && r.key.startsWith('quay-')));

console.log(`\n${ok} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
